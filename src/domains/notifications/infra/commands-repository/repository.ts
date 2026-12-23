import type { Prisma } from '@PrismaGenerated/client';
import { prisma } from '@Prisma/PrismaClient';
import { withPrismaResult } from '@Prisma/PrismaErrorHandler';
import type { CommandResult } from '@SharedKernel/Types';

import type {
	CommandsRepository,
	CreateNotificationParams,
} from '../../ports/commands';
import type {
	NotificationCreateResult,
	NotificationUpdateResult,
	NotificationDeleteResult,
} from '@Domains/notifications/ports/models';
import type { NotificationCreateInput } from '@PrismaGenerated/models';

function toPrismaCreateInput(
	params: CreateNotificationParams,
): NotificationCreateInput {
	return {
		user: { connect: { id: params.userId } },
		type: params.type,
		data: params.data ? params.data : undefined,
		actorId: params.actorId ?? undefined,
		entityId: params.entityId ?? undefined,
		entityType: params.entityType ?? null,
		aggregatedCount: params.aggregatedCount ?? 1,
	};
}

export async function insertNotificationInTransaction(
	tx: Prisma.TransactionClient,
	params: CreateNotificationParams,
): Promise<NotificationCreateResult> {
	let notification;
	if (params.aggregateWindowMinutes && params.entityId && params.entityType) {
		const key = JSON.stringify([
			params.userId,
			params.type,
			params.entityType,
			params.entityId,
		]);
		await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))::text`;
		// 1. First, try to find an existing notification to aggregate with base criteria
		const existing = await tx.notification.findFirst({
			where: {
				userId: params.userId,
				type: params.type,
				entityId: params.entityId,
				entityType: params.entityType,
				createdAt: {
					gte: new Date(Date.now() - params.aggregateWindowMinutes * 60 * 1000),
				},
			},
		});
		// 2. If found, update it by incrementing the aggregatedCount and updating the timestamp
		if (existing) {
			notification = await tx.notification.update({
				where: { id: existing.id },
				data: {
					aggregatedCount: { increment: 1 },
					readAt: null,
					updatedAt: new Date(),
				},
			});
		}
	}
	// 3. If no existing notification to aggregate with, create a new one
	if (!notification) {
		notification = await tx.notification.create({
			data: toPrismaCreateInput(params),
		});
	}

	return {
		id: notification.id,
		userId: notification.userId,
		type: notification.type,
		actorId: notification.actorId,
		entityId: notification.entityId,
		entityType: notification.entityType,
		aggregatedCount: notification.aggregatedCount,
		data: notification.data,
		createdAt: notification.createdAt,
		updatedAt: notification.updatedAt,
		readAt: notification.readAt,
	};
}

async function insertNotification(
	params: CreateNotificationParams,
): Promise<CommandResult<NotificationCreateResult>> {
	return await withPrismaResult(() =>
		prisma.$transaction((tx) => insertNotificationInTransaction(tx, params)),
	);
}

async function markNotificationAsRead(
	notificationId: number,
	userId: number,
): Promise<CommandResult<NotificationUpdateResult>> {
	return await withPrismaResult(() => {
		return prisma.notification.update({
			where: { id: notificationId, userId },
			data: { readAt: new Date() },
		});
	});
}

async function deleteNotification(
	notificationId: number,
	userId: number,
): Promise<CommandResult<NotificationDeleteResult>> {
	return await withPrismaResult(() => {
		return prisma.notification.delete({
			where: { id: notificationId, userId },
		});
	});
}

async function deleteAllNotifications(params: {
	userId: number;
}): Promise<CommandResult<void>> {
	const { userId } = params;
	return await withPrismaResult(async () => {
		await prisma.notification.deleteMany({
			where: { userId },
		});
	});
}

async function markAllAsRead(params: {
	userId: number;
}): Promise<CommandResult<void>> {
	const { userId } = params;
	return await withPrismaResult(async () => {
		await prisma.notification.updateMany({
			where: { userId, readAt: null },
			data: { readAt: new Date() },
		});
	});
}

export const commandsRepository: CommandsRepository = {
	insertNotification,
	markNotificationAsRead,
	deleteNotification,
	deleteAllNotifications,
	markAllAsRead,
};
