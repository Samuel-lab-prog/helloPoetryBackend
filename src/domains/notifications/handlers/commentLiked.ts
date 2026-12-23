import { log } from '@GenericSubdomains/utils/logging/logger';
import type { EventBus } from '@SharedKernel/events/EventBus';
import { notificationsCommandsServices } from '../Composition';

export function registerCommentLikedNotification(eventBus: EventBus) {
	return eventBus.subscribe('COMMENT_LIKED', async (payload) => {
		if (payload.userId === payload.likerId) return;
		try {
			await notificationsCommandsServices.createNotification({
				userId: payload.userId,
				type: 'COMMENT_LIKED',
				actorId: payload.likerId,
				entityId: payload.commentId,
				entityType: 'COMMENT',
				data: {
					title: 'Your comment was liked',
					body: `${payload.likerNickname} liked your comment`,
					likerNickname: payload.likerNickname,
					actorAvatarUrl: payload.actorAvatarUrl ?? null,
				},
				aggregateWindowMinutes: 60,
			});
		} catch (error) {
			log.error(
				{ error: error instanceof Error ? error.message : String(error) },
				'Failed to create comment-like notification',
			);
		}
	});
}
