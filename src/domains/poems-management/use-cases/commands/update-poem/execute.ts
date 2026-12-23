import type { SlugService } from '../../../ports/externalServices';
import type {
	UpdatePoemParams,
	CommandsRepository,
} from '../../../ports/commands';
import type { QueriesRepository } from '../../../ports/queries';
import type {
	PoemModerationStatus,
	UpdatePoemResult,
} from '../../../ports/models';
import { canUpdatePoem, validatePoemText } from '../../policies/Policies';
import type { UsersPublicContract } from '@Domains/users-management/public/Index';
import { ConflictError, UnknownError } from '@DomainError';
interface Dependencies {
	commandsRepository: CommandsRepository;
	queriesRepository: QueriesRepository;
	usersContract: UsersPublicContract;
	slugService: SlugService;
}

export function updatePoemFactory(deps: Dependencies) {
	const { commandsRepository, queriesRepository, slugService, usersContract } =
		deps;

	return async function updatePoem(
		params: UpdatePoemParams,
	): Promise<UpdatePoemResult> {
		const { data, meta, poemId } = params;

		const authorCtx = {
			id: meta.requesterId,
			status: meta.requesterStatus,
			role: meta.requesterRole,
		};
		const existingPoem = await canUpdatePoem({
			ctx: {
				author: authorCtx,
			},
			usersContract,
			toUserIds: data.toUserIds ?? [],
			mentionedUserIds: data.mentionedUserIds,
			poemId,
			queriesRepository,
		});

		if (
			new Date(data.expectedUpdatedAt).getTime() !==
			new Date(existingPoem.updatedAt).getTime()
		)
			throw new ConflictError('This poem changed. Reload it before saving.');

		validatePoemText(data);
		const slug = slugService.generateSlug(data.title);
		const canAutoApprove =
			meta.requesterRole === 'admin' || meta.requesterRole === 'moderator';
		const moderationStatus: PoemModerationStatus =
			data.status === 'draft'
				? 'approved'
				: existingPoem.moderationStatus === 'rejected'
					? canAutoApprove
						? 'approved'
						: 'pending'
					: data.status === 'published'
						? canAutoApprove
							? 'approved'
							: 'pending'
						: 'approved';
		const poem = {
			...data,
			moderationStatus,
			slug,
			authorId: meta.requesterId,
		};

		const result = await commandsRepository.updatePoem(poemId, poem);

		if (result.ok === true) return result.data;

		if (result.ok === false && result.code === 'NOT_FOUND')
			throw new ConflictError('This poem changed. Reload it before saving.');

		if (result.ok === false && result.code === 'CONFLICT')
			throw new ConflictError(
				'Another poem with the same title already exists',
			);

		throw new UnknownError('Failed to save poem');
	};
}
