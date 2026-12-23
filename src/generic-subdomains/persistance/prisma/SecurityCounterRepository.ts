import { createHash } from 'node:crypto';
import type {
	LoginLockoutOptions,
	RateWindow,
	SharedLoginLockout,
	SharedRateCounter,
} from '@SharedKernel/ports/SecurityCounters';
import { prisma } from './PrismaClient';

function counterKey(namespace: string, value: string): string {
	return namespace + ':' + createHash('sha256').update(value).digest('hex');
}

// PostgreSQL owns the clock and serializes updates to each counter across replicas.
export const postgresRateCounter: SharedRateCounter = {
	async increment(key, durationMs): Promise<RateWindow> {
		const [row] = await prisma.$queryRaw<{ count: number; expiresAt: Date }[]>`
			INSERT INTO "SecurityCounter" ("key", "count", "expiresAt")
			VALUES (${counterKey('rate', key)}, 1, date_trunc('milliseconds', CURRENT_TIMESTAMP) + ${durationMs}::double precision * INTERVAL '1 millisecond')
			ON CONFLICT ("key") DO UPDATE SET
				"count" = CASE WHEN "SecurityCounter"."expiresAt" <= CURRENT_TIMESTAMP THEN 1 ELSE "SecurityCounter"."count" + 1 END,
				"expiresAt" = CASE WHEN "SecurityCounter"."expiresAt" <= CURRENT_TIMESTAMP THEN EXCLUDED."expiresAt" ELSE "SecurityCounter"."expiresAt" END
			RETURNING "count", "expiresAt"
		`;
		if (!row) throw new Error('Failed to increment security counter');
		return { count: row.count, expiresAt: row.expiresAt.getTime() };
	},
	async refund(key, expiresAt): Promise<void> {
		await prisma.$executeRaw`
			UPDATE "SecurityCounter" SET "count" = GREATEST(0, "count" - 1)
			WHERE "key" = ${counterKey('rate', key)} AND "expiresAt" = ${new Date(expiresAt)}
		`;
	},
};

export function createPostgresLoginLockout(
	options: LoginLockoutOptions,
): SharedLoginLockout {
	return {
		async get(key) {
			const [row] = await prisma.$queryRaw<{ lockedUntil: Date | null }[]>`
				SELECT "lockedUntil" FROM "SecurityCounter"
				WHERE "key" = ${counterKey('login', key)}
					AND ("expiresAt" > CURRENT_TIMESTAMP OR "lockedUntil" > CURRENT_TIMESTAMP)
			`;
			return row ? { lockedUntil: row.lockedUntil?.getTime() } : undefined;
		},
		async recordFailure(key) {
			await prisma.$executeRaw`
				INSERT INTO "SecurityCounter" ("key", "count", "expiresAt", "lockedUntil")
				VALUES (
					${counterKey('login', key)}, 1,
					CURRENT_TIMESTAMP + ${options.windowMs}::double precision * INTERVAL '1 millisecond',
					CASE WHEN ${options.threshold}::int <= 1
						THEN CURRENT_TIMESTAMP + ${options.durationMs}::double precision * INTERVAL '1 millisecond' END
				)
				ON CONFLICT ("key") DO UPDATE SET
					"count" = CASE
						WHEN "SecurityCounter"."lockedUntil" > CURRENT_TIMESTAMP THEN "SecurityCounter"."count"
						WHEN "SecurityCounter"."lockedUntil" IS NOT NULL OR "SecurityCounter"."expiresAt" <= CURRENT_TIMESTAMP THEN 1
						ELSE "SecurityCounter"."count" + 1 END,
					"expiresAt" = CASE
						WHEN "SecurityCounter"."lockedUntil" > CURRENT_TIMESTAMP THEN "SecurityCounter"."expiresAt"
						WHEN "SecurityCounter"."lockedUntil" IS NOT NULL OR "SecurityCounter"."expiresAt" <= CURRENT_TIMESTAMP THEN EXCLUDED."expiresAt"
						ELSE "SecurityCounter"."expiresAt" END,
					"lockedUntil" = CASE
						WHEN "SecurityCounter"."lockedUntil" > CURRENT_TIMESTAMP THEN "SecurityCounter"."lockedUntil"
						WHEN (CASE WHEN "SecurityCounter"."lockedUntil" IS NOT NULL OR "SecurityCounter"."expiresAt" <= CURRENT_TIMESTAMP THEN 1 ELSE "SecurityCounter"."count" + 1 END) >= ${options.threshold}::int
						THEN CURRENT_TIMESTAMP + ${options.durationMs}::double precision * INTERVAL '1 millisecond'
						ELSE NULL END
			`;
		},
		async clear(key) {
			await prisma.$executeRaw`DELETE FROM "SecurityCounter" WHERE "key" = ${counterKey('login', key)}`;
		},
	};
}

export async function pruneSecurityCounters(): Promise<void> {
	await prisma.$executeRaw`
		DELETE FROM "SecurityCounter"
		WHERE "expiresAt" < CURRENT_TIMESTAMP
			AND ("lockedUntil" IS NULL OR "lockedUntil" < CURRENT_TIMESTAMP)
	`;
}
