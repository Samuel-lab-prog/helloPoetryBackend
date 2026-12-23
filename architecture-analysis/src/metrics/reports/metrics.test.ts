import { describe, expect, test } from 'bun:test';
import type { ClocResult, DepcruiseResult } from '../Types';
import { calculateFanIn, calculateFanOut } from './dependency-metrics';
import { calculateDomainIsolation } from './domain-isolation';
import {
	calculateDomainAggregates,
	calculateDomainStatistics,
} from './domain-statistics';
import { calculateDomainCodeStats } from './overall-view';

function cruise(
	modules: Array<{ source: string; dependencies: Array<{ resolved: string }> }>,
): DepcruiseResult {
	return { modules } as unknown as DepcruiseResult;
}

function cloc(files: Record<string, number>): ClocResult {
	const entries = Object.fromEntries(
		Object.entries(files).map(([path, code]) => [
			path,
			{ code, comment: 0, blank: 0, language: 'TypeScript' },
		]),
	);
	return entries as unknown as ClocResult;
}

describe('Architecture report metrics', () => {
	test('counts incoming and outgoing dependencies while excluding barrels', () => {
		const data = cruise([
			{
				source: 'src/domains/a/service.ts',
				dependencies: [
					{ resolved: 'src/domains/b/service.ts' },
					{ resolved: 'src/domains/b/Index.ts' },
				],
			},
			{
				source: 'src/domains/b/service.ts',
				dependencies: [{ resolved: 'src/domains/a/service.ts' }],
			},
		]);
		expect(calculateFanOut(data)).toEqual([
			{ module: 'src/domains/a/service.ts', dependencies: 1 },
			{ module: 'src/domains/b/service.ts', dependencies: 1 },
		]);
		expect(calculateFanIn(data).get('src/domains/b/service.ts')).toBe(1);
		expect(calculateFanIn(data).has('src/domains/b/Index.ts')).toBe(false);
	});

	test('calculates isolation using domain dependencies only', () => {
		const data = cruise([
			{
				source: 'src/domains/a/service.ts',
				dependencies: [
					{ resolved: 'src/domains/a/model.ts' },
					{ resolved: 'src/domains/b/public/Index.ts' },
					{ resolved: 'src/generic-subdomains/utils/helper.ts' },
				],
			},
			{ source: 'src/domains/b/service.ts', dependencies: [] },
		]);
		expect(calculateDomainIsolation(data)).toEqual([
			{ domain: 'a', internalDeps: 1, externalDeps: 1, externalPercent: 0.5 },
			{ domain: 'b', internalDeps: 0, externalDeps: 0, externalPercent: 0 },
		]);
	});

	test('aggregates code lines and distinguishes test lines from coverage', () => {
		const data = cloc({
			'src/domains/a/service.ts': 30,
			'src/domains/a/service.test.ts': 20,
			'src/domains/b/service.ts': 50,
		});
		const aggregates = calculateDomainAggregates(data);
		expect(aggregates.get('a')).toEqual({ loc: 50, files: 2 });
		expect(calculateDomainStatistics(aggregates, 100)).toEqual([
			{ domain: 'a', loc: 50, files: 2, percent: 0.5, zScore: 0 },
			{ domain: 'b', loc: 50, files: 1, percent: 0.5, zScore: 0 },
		]);
		expect(calculateDomainCodeStats(data)[0]).toMatchObject({
			domain: 'a',
			totalLOC: 50,
			testLOC: 20,
			testPercent: 40,
		});
	});
});
