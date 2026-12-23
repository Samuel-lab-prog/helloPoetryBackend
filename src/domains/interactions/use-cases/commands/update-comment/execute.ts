import { UnknownError } from '@DomainError';
import type {
	CommandsRepository,
	PatchCommentParams,
} from '../../../ports/commands';
import type { QueriesRepository } from '../../../ports/queries';
import { validator } from '@SharedKernel/validators/Global';
import { validateCommentContent } from '@SharedKernel/policies/CommentContent';
import type { UsersPublicContract } from '@Domains/users-management/public/Index';

interface UpdateCommentDependencies {
	commandsRepository: CommandsRepository;
	queriesRepository: QueriesRepository;
	usersContract: UsersPublicContract;
}

export function updateCommentFactory({
	commandsRepository,
	queriesRepository,
	usersContract,
}: UpdateCommentDependencies) {
	return async function updateComment(
		params: PatchCommentParams,
	): Promise<void> {
		const { userId, commentId, content } = params;
		const v = validator();

		const userInfo = await usersContract.selectUserBasicInfo(userId);
		v.user(userInfo).withStatus(['active']);

		const rawComment = await queriesRepository.selectCommentById({ commentId });

		const comment = v
			.comment(rawComment)
			.withStatus(['visible'], 'Comment is not editable');

		if (userInfo.role === 'author') v.sameOwner(userId, comment.author.id);

		const trimmedContent = validateCommentContent(content);

		const result = await commandsRepository.updateComment({
			commentId,
			content: trimmedContent,
		});
		if (!result.ok) throw new UnknownError('Failed to save interaction');
	};
}
