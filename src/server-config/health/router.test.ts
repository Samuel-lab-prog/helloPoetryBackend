import { describe, expect, it } from 'bun:test';
import { createHealthRouter } from './router';

describe('UNIT - Health endpoints', () => {
	it('reports liveness and readiness without exposing database errors', async () => {
		const router = createHealthRouter(() =>
			Promise.reject(new Error('private details')),
		);
		const live = await router.handle(
			new Request('http://localhost/health/live'),
		);
		expect(live.status).toBe(200);
		const ready = await router.handle(
			new Request('http://localhost/health/ready'),
		);
		expect(ready.status).toBe(503);
		expect(await ready.json()).toEqual({ status: 'unavailable' });
	});

	it('reports readiness when the database responds', async () => {
		const router = createHealthRouter(() => Promise.resolve(1));
		const ready = await router.handle(
			new Request('http://localhost/health/ready'),
		);
		expect(ready.status).toBe(200);
		expect(await ready.json()).toEqual({ status: 'ready' });
	});
});
