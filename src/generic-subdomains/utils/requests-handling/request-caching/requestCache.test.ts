import { describe, expect, it } from 'bun:test';
import Elysia from 'elysia';
import { RequestCachePlugin } from './requestCachePlugin';
import { withRequestCache } from './requestCache';

describe('UNIT - Request cache isolation', () => {
	it('keeps cached values separate across overlapping requests', async () => {
		let release: () => void = () => {};
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		let started: () => void = () => {};
		const firstStarted = new Promise<void>((resolve) => {
			started = resolve;
		});
		const app = new Elysia()
			.use(RequestCachePlugin)
			.get('/:value', async ({ params }) => {
				const value = await withRequestCache('same-key', () =>
					Promise.resolve(params.value),
				);
				if (params.value === 'first') {
					started();
					await gate;
				}
				return withRequestCache('same-key', () =>
					Promise.resolve(value + '-uncached'),
				);
			});
		const first = app.handle(new Request('http://localhost/first'));
		await firstStarted;
		const second = await app.handle(new Request('http://localhost/second'));
		release();
		expect(await second.text()).toBe('second');
		expect(await (await first).text()).toBe('first');
	});
});
