import { beforeEach, describe, expect, it } from 'bun:test';
import { clearDatabase } from '@ClearDatabase';
import { prisma } from '@Prisma/PrismaClient';
import { commandsRepository } from '@Domains/notifications/infra/commands-repository/repository';
import { registerCommentLikedNotification } from '@Domains/notifications/handlers/commentLiked';
import { createInMemoryEventBus } from '@SharedKernel/events/EventBus';
import { JwtTokenService } from '@GenericSubdomains/authentication/infra/jwt-token-service/jwt-token-service';
import { API_INSTANCE } from '@GenericSubdomains/utils/testing/integration';

let ownerId: number;
let otherId: number;

beforeEach(async () => {
	await clearDatabase();
	const users = await Promise.all(
		['owner', 'other'].map((name) =>
			prisma.user.create({
				data: {
					email: `${name}@example.test`,
					nickname: name,
					name,
					bio: '',
					passwordHash: 'test',
				},
			}),
		),
	);
	ownerId = users[0]!.id;
	otherId = users[1]!.id;
});

describe('INTEGRATION - Notification ownership', () => {
	it('rejects cross-user notification mutations through HTTP', async () => {
		const notification = await prisma.notification.create({
			data: { userId: ownerId, type: 'POEM_LIKED' },
		});
		const sessionId = crypto.randomUUID();
		await prisma.session.create({
			data: {
				id: sessionId,
				userId: otherId,
				refreshTokenHash: 'test',
				expiresAt: new Date(Date.now() + 60_000),
			},
		});
		const token = JwtTokenService.generateToken(
			{
				clientId: otherId,
				email: 'other@example.test',
				role: 'author',
				tokenType: 'access',
				sessionId,
			},
			60,
		);
		for (const [method, suffix] of [
			['PATCH', '/read'],
			['DELETE', ''],
		] as const) {
			const response = await API_INSTANCE.handle(
				new Request(
					`http://test/api/v1/notifications/${notification.id}${suffix}`,
					{
						method,
						headers: {
							Cookie: `token=${token}; csrf_token=test-csrf`,
							Origin: 'http://localhost:5173',
							'x-csrf-token': 'test-csrf',
						},
					},
				),
			);
			expect(response.status).toBe(404);
		}
		expect(
			await prisma.notification.findUnique({ where: { id: notification.id } }),
		).toMatchObject({ userId: ownerId, readAt: null });
	});
	it('notifies the comment author and ignores self-likes', async () => {
		const bus = createInMemoryEventBus();
		registerCommentLikedNotification(bus);
		await bus.publish('COMMENT_LIKED', {
			userId: ownerId,
			likerId: otherId,
			likerNickname: 'other',
			commentId: 42,
		});
		await bus.publish('COMMENT_LIKED', {
			userId: ownerId,
			likerId: ownerId,
			likerNickname: 'owner',
			commentId: 42,
		});
		const rows = await prisma.notification.findMany({
			where: { userId: ownerId },
		});
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({
			type: 'COMMENT_LIKED',
			actorId: otherId,
			entityId: 42,
		});
	});
	it('prevents another user from reading or deleting a notification', async () => {
		const notification = await prisma.notification.create({
			data: { userId: ownerId, type: 'POEM_LIKED' },
		});
		const read = await commandsRepository.markNotificationAsRead(
			notification.id,
			otherId,
		);
		const deleted = await commandsRepository.deleteNotification(
			notification.id,
			otherId,
		);
		expect(read).toMatchObject({ ok: false, code: 'NOT_FOUND' });
		expect(deleted).toMatchObject({ ok: false, code: 'NOT_FOUND' });
		expect(
			await prisma.notification.findUnique({ where: { id: notification.id } }),
		).toMatchObject({ userId: ownerId, readAt: null });
		expect(
			await commandsRepository.markNotificationAsRead(notification.id, ownerId),
		).toMatchObject({ ok: true });
		expect(
			await commandsRepository.deleteNotification(notification.id, ownerId),
		).toMatchObject({ ok: true });
	});

	it('serializes concurrent notification aggregation', async () => {
		const results = await Promise.all(
			Array.from({ length: 8 }, () =>
				commandsRepository.insertNotification({
					userId: ownerId,
					type: 'POEM_LIKED',
					entityType: 'POEM',
					entityId: 42,
					aggregateWindowMinutes: 60,
				}),
			),
		);
		expect(results.every((result) => result.ok)).toBe(true);
		const rows = await prisma.notification.findMany({
			where: { userId: ownerId },
		});
		expect(rows).toHaveLength(1);
		expect(rows[0]?.aggregatedCount).toBe(8);
	});

	it('marks an aggregated notification unread when new activity arrives', async () => {
		const params = {
			userId: ownerId,
			type: 'POEM_LIKED' as const,
			entityType: 'POEM' as const,
			entityId: 42,
			aggregateWindowMinutes: 60,
		};
		const first = await commandsRepository.insertNotification(params);
		expect(first.ok).toBe(true);
		if (!first.ok) throw new Error('Notification creation failed');
		expect(
			(await commandsRepository.markNotificationAsRead(first.data.id, ownerId))
				.ok,
		).toBe(true);
		const next = await commandsRepository.insertNotification(params);
		expect(next).toMatchObject({
			ok: true,
			data: { id: first.data.id, aggregatedCount: 2, readAt: null },
		});
	});
});
