import type {
	TokenService,
	TokenPayload,
	LoginClientParams,
	SessionRepository,
} from '../../../ports/externalServices';
import type { LoginResponse } from '../../../ports/models';
import type { UsersPublicContract } from '@Domains/users-management/public/Index';
import type { HashServices } from '@SharedKernel/ports/HashServices';
import { UnauthorizedError } from '@DomainError';
import { createLoginLockoutStore } from './lockout';
import {
	hashRefreshToken,
	refreshSessionExpiry,
} from '../refresh/session-token';
import {
	ACCESS_TOKEN_EXPIRATION_TIME,
	REFRESH_TOKEN_EXPIRATION_TIME,
} from 'server-config/config';

interface LoginClientDependencies {
	tokenService: TokenService;
	hashService: HashServices;
	usersContract: UsersPublicContract;
	sessionRepository: SessionRepository;
}

const LOCKOUT_THRESHOLD = Number(process.env.AUTH_LOCKOUT_THRESHOLD ?? 5);
const LOCKOUT_WINDOW_MS = Number(
	process.env.AUTH_LOCKOUT_WINDOW_MS ?? 15 * 60 * 1000,
);
const LOCKOUT_DURATION_MS = Number(
	process.env.AUTH_LOCKOUT_DURATION_MS ?? 15 * 60 * 1000,
);
const lockoutState = createLoginLockoutStore({
	threshold: LOCKOUT_THRESHOLD,
	windowMs: LOCKOUT_WINDOW_MS,
	durationMs: LOCKOUT_DURATION_MS,
	maxEntries: 10_000,
});
function normalizeKey(email: string) {
	return email.trim().toLowerCase();
}

type LoginClient = NonNullable<
	Awaited<ReturnType<UsersPublicContract['selectAuthUserByEmail']>>
>;

async function findLoginClient(
	usersContract: UsersPublicContract,
	lockoutKey: string,
): Promise<LoginClient> {
	const client = await usersContract.selectAuthUserByEmail(lockoutKey);

	if (client?.status === 'banned') {
		lockoutState.recordFailure(lockoutKey);
		throw new UnauthorizedError('Client is banned');
	}

	const lockoutEntry = lockoutState.get(lockoutKey);
	if (lockoutEntry?.lockedUntil && lockoutEntry.lockedUntil > Date.now()) {
		throw new UnauthorizedError('Too many login attempts. Try again later.');
	}

	if (!client) {
		lockoutState.recordFailure(lockoutKey);
		throw new UnauthorizedError('Invalid credentials');
	}
	return client;
}

async function verifyLoginPassword(
	client: LoginClient,
	lockoutKey: string,
	password: string,
	hashService: HashServices,
): Promise<void> {
	const isPasswordValid = await hashService.compare(
		password,
		client.passwordHash,
	);

	if (isPasswordValid) return;
	lockoutState.recordFailure(lockoutKey);
	throw new UnauthorizedError('Invalid credentials');
}

async function createLoginResponse(
	client: LoginClient,
	tokenService: TokenService,
	sessionRepository: SessionRepository,
): Promise<LoginResponse> {
	const sessionId = crypto.randomUUID();
	const tokenDetails: Omit<TokenPayload, 'tokenType'> = {
		clientId: client.id,
		role: client.role,
		email: client.email,
		sessionId,
	};
	const accessTokenPayload: TokenPayload = {
		...tokenDetails,
		tokenType: 'access',
	};
	const refreshTokenPayload: TokenPayload = {
		...tokenDetails,
		tokenType: 'refresh',
	};
	const accessToken = await tokenService.generateToken(
		accessTokenPayload,
		ACCESS_TOKEN_EXPIRATION_TIME,
	);
	const refreshToken = await tokenService.generateToken(
		refreshTokenPayload,
		REFRESH_TOKEN_EXPIRATION_TIME,
	);
	await sessionRepository.deleteRetainedBefore(
		new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
	);
	await sessionRepository.create({
		id: sessionId,
		userId: client.id,
		refreshTokenHash: hashRefreshToken(refreshToken),
		expiresAt: refreshSessionExpiry(),
	});
	return {
		accessToken,
		refreshToken,
		client: { id: client.id, role: client.role, status: client.status },
	};
}

async function executeLogin(
	dependencies: LoginClientDependencies,
	params: LoginClientParams,
): Promise<LoginResponse> {
	const lockoutKey = normalizeKey(params.email);
	const client = await findLoginClient(dependencies.usersContract, lockoutKey);
	await verifyLoginPassword(
		client,
		lockoutKey,
		params.password,
		dependencies.hashService,
	);
	lockoutState.clear(lockoutKey);
	return createLoginResponse(
		client,
		dependencies.tokenService,
		dependencies.sessionRepository,
	);
}

export function loginClientFactory(dependencies: LoginClientDependencies) {
	return function loginClient(params: LoginClientParams) {
		return executeLogin(dependencies, params);
	};
}
