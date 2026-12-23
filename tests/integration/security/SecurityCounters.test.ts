import { beforeEach, describe, expect, it } from 'bun:test';
import { clearDatabase } from '@ClearDatabase';
import {
	createPostgresLoginLockout,
	postgresRateCounter,
	pruneSecurityCounters,
} from '@Prisma/SecurityCounterRepository';

describe('INTEGRATION - Shared security counters', () => {
	beforeEach(async () => {
		await clearDatabase();
	});

	it('increments atomically across concurrent callers and refunds only the matching window', async () => {
		const windows = await Promise.all(
			Array.from({ length: 12 }, () =>
				postgresRateCounter.increment('global:client', 60_000),
			),
		);
		expect(windows.map((window) => window.count).sort((a, b) => a - b)).toEqual(
			Array.from({ length: 12 }, (_, index) => index + 1),
		);
		const expiresAt = windows[0]!.expiresAt;
		await postgresRateCounter.refund('global:client', expiresAt - 1);
		await postgresRateCounter.refund('global:client', expiresAt);
		expect(
			(await postgresRateCounter.increment('global:client', 60_000)).count,
		).toBe(12);
	});

	it('shares login lockouts between instances and clears them', async () => {
		const options = { threshold: 2, windowMs: 60_000, durationMs: 60_000 };
		const first = createPostgresLoginLockout(options);
		const second = createPostgresLoginLockout(options);
		await Promise.all([
			first.recordFailure('user@example.test'),
			second.recordFailure('user@example.test'),
		]);
		expect((await first.get('user@example.test'))?.lockedUntil).toBeGreaterThan(
			Date.now(),
		);
		await second.clear('user@example.test');
		expect(await first.get('user@example.test')).toBeUndefined();
		await pruneSecurityCounters();
	});
});
