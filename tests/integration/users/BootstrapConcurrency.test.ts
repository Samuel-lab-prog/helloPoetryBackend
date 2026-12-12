import { clearDatabase } from '@ClearDatabase';
import { FakeHashService } from '@SharedKernel/infra/Bcrypt';
import { prisma } from '@Prisma/PrismaClient';
import { beforeEach, describe, expect, it } from 'bun:test';
import { ConflictError } from '@DomainError';
import { adminBootstrapRepository } from '@Domains/users-management/infra/commands-repository/repository';
import { bootstrapAdminFactory } from '@Domains/users-management/use-cases/commands/bootstrap-admin/execute';

describe('INTEGRATION - Administrative bootstrap concurrency', () => {
	beforeEach(() => clearDatabase());

	it('allows only one concurrent bootstrap to create the first administrator', async () => {
		const bootstrap = bootstrapAdminFactory({
			hashServices: FakeHashService,
			adminBootstrapRepository,
		});
		const params = {
			email: 'bootstrap-admin@example.test',
			password: 'test-only-password',
			name: 'Bootstrap Admin',
			nickname: 'bootstrap-admin',
			bio: 'Disposable integration fixture',
		};

		const results = await Promise.allSettled([
			bootstrap(params),
			bootstrap(params),
		]);
		const fulfilled = results.filter((result) => result.status === 'fulfilled');
		if (fulfilled.length !== 1) {
			const failures = results.map((result) =>
				result.status === 'rejected'
					? {
							name:
								result.reason instanceof Error ? result.reason.name : 'Unknown',
							message:
								result.reason instanceof Error
									? result.reason.message
									: 'Unknown',
						}
					: { status: result.status },
			);
			throw new Error(
				`Unexpected bootstrap outcomes: ${JSON.stringify(failures)}`,
			);
		}
		const rejected = results.find((result) => result.status === 'rejected');
		expect(rejected?.status === 'rejected' && rejected.reason).toBeInstanceOf(
			ConflictError,
		);
		expect(
			await prisma.user.count({ where: { role: 'admin', deletedAt: null } }),
		).toBe(1);
	});
});
