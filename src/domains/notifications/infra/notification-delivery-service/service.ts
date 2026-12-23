import { randomUUID } from 'node:crypto';
import { prisma } from '@Prisma/PrismaClient';
import { log } from '@GenericSubdomains/utils/logging/logger';
import type { CreateNotificationParams } from '../../ports/commands';
import { insertNotificationInTransaction } from '../commands-repository/repository';

type NotificationJob = { id: string; payload: CreateNotificationParams };

export async function processNotificationJob(id?: string): Promise<boolean> {
	let claimedId: string | undefined;
	try {
		return await prisma.$transaction(async (tx) => {
			const [job] = await tx.$queryRaw<NotificationJob[]>`
				SELECT "id", "payload" FROM "NotificationJob"
				WHERE "availableAt" <= CURRENT_TIMESTAMP
					AND (${id ?? null}::uuid IS NULL OR "id" = ${id ?? null}::uuid)
				ORDER BY "availableAt", "id"
				FOR UPDATE SKIP LOCKED LIMIT 1
			`;
			if (!job) return false;
			claimedId = job.id;
			const user = await tx.user.findUnique({
				where: { id: job.payload.userId },
				select: { status: true },
			});
			if (user && (user.status === 'active' || user.status === 'suspended')) {
				await insertNotificationInTransaction(tx, job.payload);
			}
			// Deletion and notification creation commit together, including aggregation.
			await tx.$executeRaw`DELETE FROM "NotificationJob" WHERE "id" = ${job.id}::uuid`;
			return true;
		});
	} catch (error) {
		if (!claimedId) throw error;
		await prisma.$executeRaw`
			UPDATE "NotificationJob" SET
				"attempts" = "attempts" + 1,
				"availableAt" = CURRENT_TIMESTAMP + LEAST(300, power(2, LEAST("attempts", 9))) * INTERVAL '1 second'
			WHERE "id" = ${claimedId}::uuid
		`;
		log.error(
			{ jobId: claimedId },
			'Notification delivery failed; retry scheduled',
		);
		return true;
	}
}

export async function enqueueNotification(
	params: CreateNotificationParams,
): Promise<void> {
	const id = randomUUID();
	await prisma.$executeRaw`
		INSERT INTO "NotificationJob" ("id", "payload") VALUES (${id}::uuid, ${JSON.stringify(params)}::jsonb)
	`;
	// Deliver immediately when possible. The persisted job remains available for retry.
	await processNotificationJob(id);
}

export function startNotificationDelivery(): void {
	let running = false;
	const drain = async () => {
		if (running) return;
		running = true;
		try {
			for (let i = 0; i < 20; i++) {
				if (!(await processNotificationJob())) break;
			}
		} catch {
			log.error('Failed to process notification jobs');
		} finally {
			running = false;
		}
	};
	void drain();
	setInterval(() => void drain(), 5_000).unref();
}
