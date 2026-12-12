import { prisma } from '@Prisma/PrismaClient';
import type { SessionRepository } from '../../ports/externalServices';

export const sessionRepository: SessionRepository = {
	async create(session) {
		await prisma.session.create({ data: session });
	},
	async rotate(input) {
		const result = await prisma.session.updateMany({
			where: {
				id: input.sessionId,
				userId: input.userId,
				refreshTokenHash: input.currentRefreshTokenHash,
				revokedAt: null,
				expiresAt: { gt: input.now },
			},
			data: {
				refreshTokenHash: input.nextRefreshTokenHash,
				lastUsedAt: input.now,
				expiresAt: input.expiresAt,
			},
		});
		return result.count === 1;
	},
	async isActive(sessionId, userId, now) {
		return (
			(await prisma.session.count({
				where: {
					id: sessionId,
					userId,
					revokedAt: null,
					expiresAt: { gt: now },
				},
			})) === 1
		);
	},
	async revoke(sessionId, userId, now) {
		await prisma.session.updateMany({
			where: { id: sessionId, userId, revokedAt: null },
			data: { revokedAt: now },
		});
	},
	async deleteRetainedBefore(cutoff) {
		await prisma.session.deleteMany({
			where: {
				OR: [{ expiresAt: { lt: cutoff } }, { revokedAt: { lt: cutoff } }],
			},
		});
	},
};
