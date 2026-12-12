import type { UserRole } from '@SharedKernel/Enums';
import type { AuthClient, LoginResponse } from './models';

export type LoginClientParams = {
	email: string;
	password: string;
};
export interface AuthControllerServices {
	login: (params: LoginClientParams) => Promise<LoginResponse>;
	refreshSession: (refreshToken: string) => Promise<LoginResponse>;
	logoutSession?: (
		accessToken?: string,
		refreshToken?: string,
	) => Promise<void>;
}

export interface authPluginServices {
	authenticate: (token: string) => Promise<AuthClient>;
}

export type TokenPayload = {
	clientId: number;
	role: UserRole;
	email: string;
	tokenType: 'access' | 'refresh';
	sessionId: string;
};

export interface TokenService {
	generateToken(payload: TokenPayload, expiresIn: number): string;
	verifyToken(token: string): TokenPayload | null;
}

export type NewSession = {
	id: string;
	userId: number;
	refreshTokenHash: string;
	expiresAt: Date;
};

export interface SessionRepository {
	create(session: NewSession): Promise<void>;
	rotate(input: {
		sessionId: string;
		userId: number;
		currentRefreshTokenHash: string;
		nextRefreshTokenHash: string;
		now: Date;
		expiresAt: Date;
	}): Promise<boolean>;
	isActive(sessionId: string, userId: number, now: Date): Promise<boolean>;
	revoke(sessionId: string, userId: number, now: Date): Promise<void>;
	deleteRetainedBefore(cutoff: Date): Promise<void>;
}
