import { Elysia } from 'elysia';

export function createHealthRouter(checkDatabase: () => Promise<unknown>) {
	return new Elysia({ prefix: '/health' })
		.get('/live', () => ({ status: 'alive' }))
		.get('/ready', async ({ set }) => {
			try {
				await checkDatabase();
				return { status: 'ready' };
			} catch {
				set.status = 503;
				return { status: 'unavailable' };
			}
		});
}
