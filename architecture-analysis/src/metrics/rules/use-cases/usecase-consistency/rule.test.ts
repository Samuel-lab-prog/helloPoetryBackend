import { describe, expect, it } from 'bun:test';
import { analyzeUseCaseSource, hasBehaviorTest } from './rule';

const file = 'src/domains/example/use-cases/commands/create/execute.ts';

function rules(source: string): string[] {
	return analyzeUseCaseSource(file, source).map((finding) => finding.rule);
}

describe('ARCHITECTURE-RULE - Use-case consistency', () => {
	it('rejects discarded interaction command results', () => {
		const path =
			'src/domains/interactions/use-cases/commands/like-poem/execute.ts';
		const findings = analyzeUseCaseSource(
			path,
			`
			export function likePoemFactory() {
				return async () => { await commandsRepository.createPoemLike({}); };
			}
		`,
		);
		expect(findings.map((finding) => finding.rule)).toContain(
			'require-interaction-command-result',
		);
	});
	it('accepts named factories returning functions and private helpers', () => {
		expect(
			rules(`
			interface Dependencies { save(): void }
			function helper() {}
			export function createFactory(deps: Dependencies) {
				return async function create() { deps.save(); };
			}
			export const otherFactory = (deps: Dependencies) => () => deps.save();
		`),
		).toEqual([]);
	});

	it('requires a factory and rejects additional exports and re-exports', () => {
		expect(rules('const value = 1;')).toEqual(['require-usecase-factory']);
		expect(
			rules('export interface Dependencies {} export { x } from "./x";'),
		).toEqual([
			'no-unexpected-usecase-exports',
			'no-unexpected-usecase-exports',
			'require-usecase-factory',
		]);
		expect(
			rules('export default function createFactory() { return () => 1; }'),
		).toContain('require-usecase-factory');
	});

	it('requires a callable return value', () => {
		expect(rules('export function createFactory() { return 42; }')).toContain(
			'validate-usecase-return-shape',
		);
	});

	it('reports concrete infrastructure and generic errors', () => {
		expect(
			rules(`
			import { PrismaClient } from '@prisma/client';
			import { repo } from '../../../infra/repository';
			export function createFactory() {
				return () => { throw new Error('failed'); };
			}
		`),
		).toEqual([
			'no-direct-infrastructure-in-usecases',
			'no-direct-infrastructure-in-usecases',
			'no-generic-errors-in-usecases',
		]);
	});

	it('checks dynamic imports and leaves domain errors alone', () => {
		expect(
			rules(`
			export const createFactory = () => async () => {
				await import('elysia');
				throw new ConflictError('conflict');
			};
		`),
		).toEqual(['no-direct-infrastructure-in-usecases']);
	});

	it('requires a suite, test and assertion in behavior tests', () => {
		expect(
			hasBehaviorTest(
				'describe("x", () => { it("y", () => { expect(1).toBe(1); }); });',
			),
		).toBe(true);
		expect(
			hasBehaviorTest('describe("x", () => { it("y", () => {}); });'),
		).toBe(false);
		expect(
			hasBehaviorTest(
				'describe("x", () => { it.skip("y", () => expect(1).toBe(1)); });',
			),
		).toBe(false);
		expect(
			hasBehaviorTest(
				'expect(1).toBe(1); describe("x", () => { it("y", () => {}); });',
			),
		).toBe(false);
		expect(hasBehaviorTest('')).toBe(false);
	});
});
