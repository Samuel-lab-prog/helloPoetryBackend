import type { Prisma } from '@PrismaGenerated/client';
import { prisma } from '@Prisma/PrismaClient';
import { withPrismaResult } from '@Prisma/PrismaErrorHandler';
import type { CommandsRepository } from '../../ports/commands';
import type {
	FriendRequestRecord,
	FriendRequestRejectionRecord,
	FriendshipRecord,
	BlockedUserRecord,
	UnblockUserRecord,
	CancelFriendRequestRecord,
	RemovedFriendRecord,
} from '../../ports/models';
import type { CommandResult } from '@SharedKernel/Types';

export const commandsRepository: CommandsRepository = {
	createFriendRequest,
	acceptFriendRequest,
	rejectFriendRequest,
	blockUser,
	deleteFriend,
	deleteFriendRequestIfExists,
	cancelFriendRequest,
	unblockUser,
};

function normalizePair(id1: number, id2: number): [number, number] {
	return id1 < id2 ? [id1, id2] : [id2, id1];
}

async function lockUserPair(
	tx: Prisma.TransactionClient,
	first: number,
	second: number,
) {
	const [low, high] = normalizePair(first, second);
	await tx.$queryRaw`SELECT pg_advisory_xact_lock(${low}::int, ${high}::int)::text`;
}

async function withUnblockedPair<T>(
	first: number,
	second: number,
	action: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<CommandResult<T>> {
	const result = await withPrismaResult(() =>
		prisma.$transaction(async (tx) => {
			await lockUserPair(tx, first, second);
			const blocked = await tx.blockedUser.findFirst({
				where: {
					OR: [
						{ blockerId: first, blockedId: second },
						{ blockerId: second, blockedId: first },
					],
				},
				select: { id: true },
			});
			return blocked ? null : action(tx);
		}),
	);
	if (!result.ok) return result;
	if (result.data === null) return { ok: false, data: null, code: 'CONFLICT' };
	return { ok: true, data: result.data };
}

export function createFriendRequest(
	requesterId: number,
	addresseeId: number,
): Promise<CommandResult<FriendRequestRecord>> {
	return withUnblockedPair(requesterId, addresseeId, async (tx) => {
		const rs = await tx.friendshipRequest.create({
			data: { requesterId, addresseeId },
		});

		return {
			id: rs.id,
			requesterId: rs.requesterId,
			addresseeId: rs.addresseeId,
			createdAt: rs.createdAt,
		};
	});
}

export function acceptFriendRequest(
	requesterId: number,
	addresseeId: number,
): Promise<CommandResult<FriendshipRecord>> {
	return withUnblockedPair(requesterId, addresseeId, async (tx) => {
		const [userAId, userBId] = normalizePair(requesterId, addresseeId);

		await tx.friendshipRequest.delete({
			where: { requesterId_addresseeId: { requesterId, addresseeId } },
		});

		const friendship = await tx.friendship.create({
			data: { userAId, userBId },
		});

		return {
			id: friendship.id,
			userAId: friendship.userAId,
			userBId: friendship.userBId,
			createdAt: friendship.createdAt,
		};
	});
}

export function rejectFriendRequest(
	requesterId: number,
	addresseeId: number,
): Promise<CommandResult<FriendRequestRejectionRecord>> {
	return withPrismaResult(async () => {
		await prisma.friendshipRequest.delete({
			where: { requesterId_addresseeId: { requesterId, addresseeId } },
		});

		return {
			rejecterId: requesterId,
			rejectedId: addresseeId,
		};
	});
}

export function deleteFriend(
	removedById: number,
	removedId: number,
): Promise<CommandResult<RemovedFriendRecord>> {
	return withPrismaResult(async () => {
		await prisma.friendship.deleteMany({
			where: {
				OR: [
					{ userAId: removedById, userBId: removedId },
					{ userAId: removedId, userBId: removedById },
				],
			},
		});

		return {
			removedById,
			removedId,
		};
	});
}

export function deleteFriendRequestIfExists(
	requesterId: number,
	addresseeId: number,
): Promise<CommandResult<void>> {
	return withPrismaResult(async () => {
		await prisma.friendshipRequest.deleteMany({
			where: { requesterId, addresseeId },
		});
	});
}

export function cancelFriendRequest(
	requesterId: number,
	addresseeId: number,
): Promise<CommandResult<CancelFriendRequestRecord>> {
	return withPrismaResult(async () => {
		await prisma.friendshipRequest.delete({
			where: { requesterId_addresseeId: { requesterId, addresseeId } },
		});

		return {
			cancellerId: requesterId,
			cancelledId: addresseeId,
		};
	});
}

export function blockUser(
	requesterId: number,
	addresseeId: number,
): Promise<CommandResult<BlockedUserRecord>> {
	return withPrismaResult(() =>
		prisma.$transaction(async (tx) => {
			await lockUserPair(tx, requesterId, addresseeId);
			await tx.friendshipRequest.deleteMany({
				where: {
					OR: [
						{ requesterId, addresseeId },
						{ requesterId: addresseeId, addresseeId: requesterId },
					],
				},
			});

			await tx.friendship.deleteMany({
				where: {
					OR: [
						{ userAId: requesterId, userBId: addresseeId },
						{ userAId: addresseeId, userBId: requesterId },
					],
				},
			});

			const blocked = await tx.blockedUser.create({
				data: { blockerId: requesterId, blockedId: addresseeId },
			});

			return {
				blockedById: blocked.blockerId,
				blockedUserId: blocked.blockedId,
				id: blocked.id,
				createdAt: blocked.createdAt,
			};
		}),
	);
}

export function unblockUser(
	requesterId: number,
	addresseeId: number,
): Promise<CommandResult<UnblockUserRecord>> {
	return withPrismaResult(async () => {
		await prisma.blockedUser.delete({
			where: {
				blockerId_blockedId: { blockerId: requesterId, blockedId: addresseeId },
			},
		});

		return {
			unblockerId: requesterId,
			unblockedId: addresseeId,
		};
	});
}
