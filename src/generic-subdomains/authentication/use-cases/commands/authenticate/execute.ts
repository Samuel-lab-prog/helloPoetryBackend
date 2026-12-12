import type {
	SessionRepository,
	TokenService,
} from '../../../ports/externalServices';
import { UnprocessableEntityError, UnauthorizedError } from '@DomainError';
import type { AuthClient } from '../../../ports/models';
import type { UsersPublicContract } from '@Domains/users-management/public/Index';

export interface AuthenticateClientDependencies {
	tokenService: TokenService;
	usersContract: UsersPublicContract;
	sessionRepository: SessionRepository;
}

export function authenticateClientFactory(
	dependencies: AuthenticateClientDependencies,
) {
	const { tokenService, usersContract, sessionRepository } = dependencies;
	return async function authenticateClient(token: string): Promise<AuthClient> {
		const payload = await tokenService.verifyToken(token);
		if (
			!payload ||
			!payload.email ||
			payload.tokenType !== 'access' ||
			!payload.sessionId
		)
			throw new UnprocessableEntityError('Invalid token');

		const client = await usersContract.selectAuthUserByEmail(payload.email);
		if (!client) throw new UnauthorizedError('Client not found');

		if (client.status === 'banned') {
			await sessionRepository.revoke(payload.sessionId, client.id, new Date());
			throw new UnauthorizedError('Client is banned');
		}
		if (
			client.id !== payload.clientId ||
			!(await sessionRepository.isActive(
				payload.sessionId,
				client.id,
				new Date(),
			))
		)
			throw new UnauthorizedError('Session is invalid');

		return {
			id: client.id,
			role: client.role,
			status: client.status,
		};
	};
}
