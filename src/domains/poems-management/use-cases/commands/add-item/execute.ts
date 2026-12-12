import type { CommandsRepository, UserMetaData } from '../../../ports/commands';
import {
	ConflictError,
	NotFoundError,
	ForbiddenError,
	UnknownError,
} from '@DomainError';
import { validator } from 'GlobalValidator';
import { canViewPoem } from '../../policies/Policies';
import type { QueriesRepository } from '../../../ports/queries';

interface Dependencies {
	commandsRepository: CommandsRepository;
	queriesRepository: QueriesRepository;
}

export function addCollectionItemFactory(deps: Dependencies) {
	const { commandsRepository, queriesRepository } = deps;

	return async function addCollectionItem(params: {
		collectionId: number;
		poemId: number;
		meta: UserMetaData;
	}): Promise<void> {
		const { requesterId, requesterRole, requesterStatus } = params.meta;
		const v = validator();

		v.user({
			id: requesterId,
			role: requesterRole,
			status: requesterStatus,
			exists: true,
		}).withStatus(['active', 'suspended']);

		const poem = await queriesRepository.selectPoemById(params.poemId);
		if (!poem) throw new NotFoundError('Poem not found');
		if (
			!canViewPoem({
				viewer: {
					id: requesterId,
					role: requesterRole,
					status: requesterStatus,
				},
				author: { ...poem.author, directAccess: false },
				poem,
			})
		)
			throw new ForbiddenError('Poem is not available to this user');

		const result = await commandsRepository.addItemToCollection({
			collectionId: params.collectionId,
			poemId: params.poemId,
			userId: requesterId,
		});

		if (result.ok) return;

		if (result.code === 'CONFLICT')
			throw new ConflictError('Poem already in collection');
		if (result.code === 'NOT_FOUND')
			throw new NotFoundError('Collection or poem not found');
		if (result.code === 'FORBIDDEN')
			throw new ForbiddenError('Cannot add item to this collection');

		throw new UnknownError('Failed to add item to collection');
	};
}
