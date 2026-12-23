import { describe, expect, it } from 'bun:test';
import { analyzeLayerSource } from './rule';

const root = 'src/domains/example';
function rules(path: string, source: string): string[] {
	return analyzeLayerSource(`${root}/${path}`, source).map(
		(finding) => finding.rule,
	);
}

describe('ARCHITECTURE-RULE - Layer consistency', () => {
	it('keeps ports independent of concrete frameworks while allowing schemas elsewhere', () => {
		expect(
			rules(
				'ports/models.ts',
				"import type { X } from '@PrismaGenerated/models';",
			),
		).toEqual(['no-framework-dependencies-in-ports']);
		expect(
			rules('ports/commands.ts', "export type { X } from 'elysia';"),
		).toEqual(['no-framework-dependencies-in-ports']);
		expect(
			rules('ports/models.ts', "import { Schema } from './schemas/Index';"),
		).toEqual([]);
	});

	it('rejects infrastructure and use-case assembly in adapters', () => {
		expect(
			rules(
				'adapters/Router.ts',
				`
			import { prisma } from '@Prisma/PrismaClient';
			import { fooFactory } from '../use-cases/commands/foo/execute';
			import { Elysia } from 'elysia';
		`,
			),
		).toEqual([
			'no-infrastructure-in-adapters',
			'no-usecase-assembly-in-adapters',
		]);
	});

	it('checks composition dependencies and rejects direct database clients', () => {
		expect(
			rules(
				'Composition.ts',
				`
			import { prisma } from '@Prisma/PrismaClient';
			const service = fooFactory();
			const valid = barFactory({ repository });
			const router = createRouter(service);
		`,
			),
		).toEqual([
			'no-database-client-in-composition',
			'require-composition-dependencies',
		]);
	});

	it('requires typed repository exports and permits command writes', () => {
		expect(
			rules(
				'infra/commands-repository/repository.ts',
				`
			export const commandsRepository = { save };
		`,
			),
		).toEqual(['require-typed-repository-contract']);
		expect(
			rules(
				'infra/commands-repository/repository.ts',
				`
			export const commandsRepository: CommandsRepository = { save };
			prisma.user.create({});
		`,
			),
		).toEqual([]);
		expect(
			rules(
				'infra/queries-repository/repository.ts',
				`
			export const queriesRepository = { read } satisfies QueriesRepository;
		`,
			),
		).toEqual([]);
		expect(
			rules(
				'infra/queries-repository/repository.ts',
				`
			export const queriesRepository: CommandsRepository = {};
		`,
			),
		).toEqual(['require-typed-repository-contract']);
	});

	it('detects mutations through imported clients and transaction callbacks', () => {
		expect(
			rules(
				'infra/queries-repository/repository.ts',
				`
			import { prisma as db } from '@Prisma/PrismaClient';
			db.user.findMany();
			db.user.update({});
			db.$transaction(async tx => { await tx.user.deleteMany({}); });
			cache.delete();
		`,
			),
		).toEqual([
			'no-writes-in-query-repositories',
			'no-writes-in-query-repositories',
		]);
	});

	it('detects tagged raw mutations on the Prisma client', () => {
		expect(
			rules(
				'infra/queries-repository/repository.ts',
				"import { prisma } from '@Prisma/PrismaClient'; prisma.$executeRaw" +
					'`DELETE FROM users`',
			),
		).toEqual(['no-writes-in-query-repositories']);
	});
});
