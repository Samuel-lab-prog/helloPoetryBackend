import type {
	CommandsRepository,
	LikeCommentParams,
} from '../../../ports/commands';
import type { QueriesRepository } from '../../../ports/queries';
import { ConflictError, UnknownError } from '@DomainError';
import { validator } from '@SharedKernel/validators/Global';
import type { UsersPublicContract } from '@Domains/users-management/public/Index';
import type { PoemsPublicContract } from '@Domains/poems-management/public/Index';
import type { FriendsPublicContract } from '@Domains/friends-management/public/Index';
import { type EventBus } from '@SharedKernel/events/EventBus';

interface LikeCommentDependencies {
	commandsRepository: CommandsRepository;
	queriesRepository: QueriesRepository;
	usersContract: UsersPublicContract;
	poemsContract: PoemsPublicContract;
	friendsContract: FriendsPublicContract;
	eventBus: EventBus;
}

export function likeCommentFactory({
	commandsRepository,
	queriesRepository,
	usersContract,
	poemsContract,
	friendsContract,
	eventBus,
}: LikeCommentDependencies) {
	return async function likeComment(params: LikeCommentParams): Promise<void> {
		const { userId, commentId } = params;
		const v = validator();

		const userInfo = await usersContract.selectUserBasicInfo(userId);
		v.user(userInfo).withStatus(['active']);

		const rawComment = await queriesRepository.selectCommentById({ commentId });
		const comment = v
			.comment(rawComment)
			.withStatus(['visible'], 'Comment is not available');
		v.comment(comment).withAuthorStatus(
			['active', 'suspended'],
			'Comment is not available',
		);
		const poem = await poemsContract.selectPoemBasicInfo(comment.poemId);
		v.poem(poem)
			.withAuthorStatus(['active', 'suspended'])
			.withModerationStatus(['approved'])
			.withStatus(['published'])
			.withVisibility(['public', 'friends', 'unlisted']);
		const relation = await friendsContract.selectUsersRelation(
			userId,
			poem.authorId,
		);
		v.relation(relation).withNoBlocking();
		if (poem.visibility === 'friends' && userId !== poem.authorId)
			v.relation(relation).withFriendship();

		const alreadyLiked = await queriesRepository.selectCommentLike({
			userId,
			commentId,
		});
		if (alreadyLiked) throw new ConflictError('Comment already liked');

		const result = await commandsRepository.createCommentLike({
			commentId,
			userId,
		});

		if (!result.ok) throw new UnknownError('Failed to save interaction');

		await eventBus.publish('COMMENT_LIKED', {
			userId: comment.author.id,
			likerId: userId,
			likerNickname: userInfo.nickname,
			actorAvatarUrl: userInfo.avatarUrl ?? null,
			commentId,
		});
	};
}
