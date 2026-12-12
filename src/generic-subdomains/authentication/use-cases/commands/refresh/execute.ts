import type { UsersPublicContract } from '@Domains/users-management/public/Index';
import { UnauthorizedError } from '@DomainError';
import {
	ACCESS_TOKEN_EXPIRATION_TIME,
	REFRESH_TOKEN_EXPIRATION_TIME,
} from 'server-config/config';
import type {
	TokenPayload,
	TokenService,
	SessionRepository,
} from '../../../ports/externalServices';
import type { LoginResponse } from '../../../ports/models';
import { hashRefreshToken, refreshSessionExpiry } from './session-token';

export interface RefreshSessionDependencies {
	tokenService: TokenService;
	usersContract: UsersPublicContract;
	sessionRepository: SessionRepository;
}

export function refreshSessionFactory(
	dependencies: RefreshSessionDependencies,
) {
	const { tokenService, usersContract, sessionRepository } = dependencies;

	return async function refreshSession(
		refreshToken: string,
	): Promise<LoginResponse> {
		const payload = tokenService.verifyToken(refreshToken);

		if (!payload || payload.tokenType !== 'refresh' || !payload.sessionId)
			throw new UnauthorizedError('Invalid refresh token');

		const client = await usersContract.selectAuthUserByEmail(payload.email);
		if (!client) throw new UnauthorizedError('Client not found');

		if (client.status === 'banned') {
			await sessionRepository.revoke(payload.sessionId, client.id, new Date());
			throw new UnauthorizedError('Client is banned');
		}
		if (client.id !== payload.clientId)
			throw new UnauthorizedError('Invalid refresh token');

		const accessTokenPayload: TokenPayload = {
			clientId: client.id,
			role: client.role,
			email: client.email,
			tokenType: 'access',
			sessionId: payload.sessionId,
		};

		const refreshTokenPayload: TokenPayload = {
			clientId: client.id,
			role: client.role,
			email: client.email,
			tokenType: 'refresh',
			sessionId: payload.sessionId,
		};

		const nextAccessToken = tokenService.generateToken(
			accessTokenPayload,
			ACCESS_TOKEN_EXPIRATION_TIME,
		);
		const nextRefreshToken = tokenService.generateToken(
			refreshTokenPayload,
			REFRESH_TOKEN_EXPIRATION_TIME,
		);
		const now = new Date();
		const rotated = await sessionRepository.rotate({
			sessionId: payload.sessionId,
			userId: client.id,
			currentRefreshTokenHash: hashRefreshToken(refreshToken),
			nextRefreshTokenHash: hashRefreshToken(nextRefreshToken),
			now,
			expiresAt: refreshSessionExpiry(now),
		});
		if (!rotated) throw new UnauthorizedError('Invalid refresh token');

		return {
			accessToken: nextAccessToken,
			refreshToken: nextRefreshToken,
			client: {
				id: client.id,
				role: client.role,
				status: client.status,
			},
		};
	};
}

interface LogoutSessionDependencies {
	tokenService: TokenService;
	sessionRepository: SessionRepository;
}

export function logoutSessionFactory(dependencies: LogoutSessionDependencies) {
	return async function logoutSession(
		accessToken?: string,
		refreshToken?: string,
	) {
		for (const [token, expectedType] of [
			[accessToken, 'access'],
			[refreshToken, 'refresh'],
		] as const) {
			if (!token) continue;
			const payload = dependencies.tokenService.verifyToken(token);
			if (!payload || payload.tokenType !== expectedType || !payload.sessionId)
				continue;
			await dependencies.sessionRepository.revoke(
				payload.sessionId,
				payload.clientId,
				new Date(),
			);
		}
	};
}
