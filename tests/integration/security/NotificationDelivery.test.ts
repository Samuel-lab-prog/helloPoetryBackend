import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'bun:test';
import { clearDatabase } from '@ClearDatabase';
import { prisma } from '@Prisma/PrismaClient';
import { processNotificationJob } from '@Domains/notifications/infra/notification-delivery-service/service';

describe('INTEGRATION - Notification delivery queue', () => {
	beforeEach(async () => {
		await clearDatabase();
	});

	it('commits a notification once when workers compete for the same job', async () => {
		const user = await prisma.user.create({
			data: {
				email: 'delivery@example.test',
				nickname: 'delivery',
				name: 'Delivery',
				bio: '',
				passwordHash: 'test',
			},
		});
		const id = randomUUID();
		const payload = JSON.stringify({
			userId: user.id,
			type: 'POEM_APPROVED',
			entityId: 123,
			entityType: 'POEM',
			aggregateWindowMinutes: 60,
		});
		await prisma.$executeRaw`
			INSERT INTO "NotificationJob" ("id", "payload") VALUES (${id}::uuid, ${payload}::jsonb)
		`;
		const results = await Promise.all([
			processNotificationJob(id),
			processNotificationJob(id),
		]);
		expect(results.filter(Boolean)).toHaveLength(1);
		expect(
			await prisma.notification.count({ where: { userId: user.id } }),
		).toBe(1);
		const jobs = await prisma.$queryRaw<
			{ count: bigint }[]
		>`SELECT count(*) FROM "NotificationJob"`;
		expect(jobs[0]?.count).toBe(0n);
	});
});
