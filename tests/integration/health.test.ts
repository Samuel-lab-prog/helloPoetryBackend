import { describe, expect, it } from 'bun:test';
import { testServer } from '../../src/Index';

describe('INTEGRATION - Health routes', () => {
	it('serves liveness and database readiness under the API prefix', async () => {
		for (const [path, status] of [
			['live', 'alive'],
			['ready', 'ready'],
		]) {
			const response = await testServer.handle(
				new Request(`http://localhost/api/v1/health/${path}`),
			);
			expect(response.status).toBe(200);
			expect(await response.json()).toEqual({ status });
		}
	});
});
