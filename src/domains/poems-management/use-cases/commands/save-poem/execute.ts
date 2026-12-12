import type { CommandsRepository } from '../../../ports/commands';
import type { UsersPublicContract } from '@Domains/users-management/public/Index';
import {
	ConflictError,
	ForbiddenError,
	NotFoundError,
	UnknownError,
} from '@DomainError';
import { validator } from 'GlobalValidator';
import type { QueriesRepository } from '@Domains/poems-management/ports/queries';
import { canViewPoem } from '../../policies/Policies';

interface Dependencies {
	commandsRepository: CommandsRepository;
	queriesRepository: QueriesRepository;
	usersContract: UsersPublicContract;
}

export function savePoemFactory(deps: Dependencies) {
	const { commandsRepository, queriesRepository, usersContract } = deps;
	return async function savePoem(params: {
		poemId: number;
		userId: number;
	}): Promise<void> {
		const { poemId, userId } = params;
		const v = validator();

		const userInfo = await usersContract.selectUserBasicInfo(userId);
		v.user(userInfo).withStatus(['active', 'suspended']);

		const poemInfo = await queriesRepository.selectPoemById(poemId);

		if (!poemInfo) throw new NotFoundError('Poem not found');
		if (poemInfo.author.id === userId)
			throw new ConflictError('Cannot save your own poem');
		if (
			!canViewPoem({
				viewer: {
					id: userId,
					status: userInfo.status,
					role: userInfo.role,
				},
				author: { ...poemInfo.author, directAccess: false },
				poem: poemInfo,
			})
		)
			throw new ForbiddenError('Poem is not available to this user');

		const result = await commandsRepository.savePoem({ poemId, userId });
		if (result.ok === true) return result.data;

		if (result.code === 'CONFLICT')
			throw new ConflictError('Poem already saved');

		throw new UnknownError('Failed to save poem');
	};
}
