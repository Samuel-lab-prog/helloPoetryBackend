import { ForbiddenError, UnknownError } from '@DomainError';
import { describe, expect, it, spyOn } from 'bun:test';
import { makeInteractionsScenario } from './Helper';

describe('USE-CASE - Interaction command failures', () => {
	it('publishes likes to the comment author', async () => {
		const scenario = makeInteractionsScenario()
			.withUser({ id: 1 })
			.withFoundComment({
				author: {
					id: 99,
					nickname: 'author',
					status: 'active',
					avatarUrl: null,
				},
			})
			.withPoem({ visibility: 'public' })
			.withUsersRelation()
			.withCommentLikeCreated();
		const publish = spyOn(scenario.mocks.eventBus, 'publish');
		await scenario.executeLikeComment();
		expect(publish).toHaveBeenCalledWith(
			'COMMENT_LIKED',
			expect.objectContaining({
				userId: 99,
				likerId: 1,
			}),
		);
	});
	it('denies comment likes on private or friends-only poems without access', async () => {
		for (const visibility of ['private', 'friends'] as const) {
			const scenario = makeInteractionsScenario()
				.withUser({ id: 1 })
				.withFoundComment()
				.withPoem({ visibility, authorId: 99 })
				.withUsersRelation({ areFriends: false, areBlocked: false });
			await expect(scenario.executeLikeComment()).rejects.toBeInstanceOf(
				ForbiddenError,
			);
			expect(
				scenario.mocks.commandsRepository.createCommentLike,
			).not.toHaveBeenCalled();
		}
	});
	it('rejects failed writes and does not publish events', async () => {
		for (const operation of [
			'createPoemLike',
			'deletePoemLike',
			'createCommentLike',
			'deleteCommentLike',
			'deletePoemComment',
			'updateComment',
		] as const) {
			const scenario = makeInteractionsScenario()
				.withUser({ role: 'admin' })
				.withPoem({ visibility: 'public' })
				.withUsersRelation({ areFriends: false, areBlocked: false })
				.withPoemLikeExists(operation === 'deletePoemLike')
				.withFoundComment();
			if (operation === 'deleteCommentLike') scenario.withFoundCommentLike();
			const publish = spyOn(scenario.mocks.eventBus, 'publish');
			scenario.mocks.commandsRepository[operation].mockResolvedValue({
				ok: false,
				data: null,
				code: 'UNKNOWN',
			});
			const actions = {
				createPoemLike: () => scenario.executeLikePoem(),
				deletePoemLike: () => scenario.executeRemoveLike(),
				createCommentLike: () => scenario.executeLikeComment(),
				deleteCommentLike: () => scenario.executeUnlikeComment(),
				deletePoemComment: () => scenario.executeDeleteComment(),
				updateComment: () => scenario.executeUpdateComment(),
			};
			await expect(actions[operation]()).rejects.toBeInstanceOf(UnknownError);
			expect(publish).not.toHaveBeenCalled();
		}
	});
});
