import { integrationRequest as jsonRequest } from '../request';
import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'bun:test';
import { API_INSTANCE } from '@GenericSubdomains/utils/testing/integration';
import { API_PREFIX, isAppError } from '@GenericSubdomains/utils/testing/utils';
import { clearDatabase } from '@ClearDatabase';
import { prisma } from '@Prisma/PrismaClient';
import { usersData } from '../data/Users';
import { createUser } from '../endpoints/Users';
import { loginUser } from '../endpoints/Auth';

function cookieValue(setCookie: string, name: string) {
	const match = setCookie.match(new RegExp(`(?:^|[,; ]+)${name}=([^;, ]*)`));
	if (!match?.[1]) throw new Error(`Missing ${name} cookie`);
	return match[1];
}

function cookieHeader(setCookie: string) {
	return ['token', 'refreshToken', 'csrf_token']
		.map((name) => `${name}=${cookieValue(setCookie, name)}`)
		.join('; ');
}

describe('INTEGRATION - Authentication Sessions', () => {
	beforeEach(async () => {
		await clearDatabase();
		const user = usersData[0];
		if (!user) throw new Error('Missing integration user fixture');
		const created = await createUser(user);
		if (isAppError(created))
			throw new Error('Could not create session test user');
	});

	it('creates independent device sessions and stores only refresh token hashes', async () => {
		const user = usersData[0];
		if (!user) throw new Error('Missing integration user fixture');
		const first = await loginUser(user.email, user.password);
		const second = await loginUser(user.email, user.password);
		if ('statusCode' in first || 'statusCode' in second)
			throw new Error('Integration login failed');

		const sessions = await prisma.session.findMany({
			where: { userId: first.id },
		});
		expect(sessions).toHaveLength(2);
		const firstRefresh = cookieValue(first.cookie, 'refreshToken');
		const secondRefresh = cookieValue(second.cookie, 'refreshToken');
		expect(new Set(sessions.map((session) => session.id)).size).toBe(2);
		expect(sessions.map((session) => session.refreshTokenHash)).toContain(
			createHash('sha256').update(firstRefresh).digest('hex'),
		);
		expect(sessions.map((session) => session.refreshTokenHash)).toContain(
			createHash('sha256').update(secondRefresh).digest('hex'),
		);
		expect(sessions.map((session) => session.refreshTokenHash)).not.toContain(
			firstRefresh,
		);
	});

	it('rotates refresh tokens once, rejects replay, and revokes access immediately on logout', async () => {
		const user = usersData[0];
		if (!user) throw new Error('Missing integration user fixture');
		const login = await loginUser(user.email, user.password);
		if ('statusCode' in login) throw new Error('Integration login failed');
		const oldRefresh = cookieValue(login.cookie, 'refreshToken');
		const csrf = cookieValue(login.cookie, 'csrf_token');
		const cookie = cookieHeader(login.cookie);
		const refresh = () =>
			API_INSTANCE.handle(
				jsonRequest(`${API_PREFIX}/auth/refresh`, {
					method: 'POST',
					headers: {
						Cookie: cookie,
						Origin: 'http://127.0.0.1:4174',
						'x-csrf-token': csrf,
					},
				}),
			);

		const rotated = await refresh();
		expect(rotated.status).toBe(200);
		const rotatedCookies = rotated.headers.get('set-cookie') ?? '';
		expect(cookieValue(rotatedCookies, 'refreshToken')).not.toBe(oldRefresh);
		expect((await refresh()).status).toBe(401);

		const logout = await API_INSTANCE.handle(
			jsonRequest(`${API_PREFIX}/auth/logout`, {
				method: 'POST',
				headers: {
					Cookie: cookie,
					Origin: 'http://127.0.0.1:4174',
					'x-csrf-token': csrf,
				},
			}),
		);
		expect(logout.status).toBe(200);
		const session = await prisma.session.findFirst({
			where: { userId: login.id },
		});
		expect(session?.revokedAt).toBeInstanceOf(Date);
		const protectedResponse = await API_INSTANCE.handle(
			new Request(`${API_PREFIX}/poems/me`, {
				headers: { Cookie: `token=${cookieValue(login.cookie, 'token')}` },
			}),
		);
		expect(protectedResponse.status).toBe(401);
	});

	it('serializes concurrent refreshes and keeps other device sessions active', async () => {
		const user = usersData[0];
		if (!user) throw new Error('Missing integration user fixture');
		const first = await loginUser(user.email, user.password);
		const second = await loginUser(user.email, user.password);
		if ('statusCode' in first || 'statusCode' in second)
			throw new Error('Integration login failed');
		const csrf = cookieValue(first.cookie, 'csrf_token');
		const oldRefresh = cookieValue(first.cookie, 'refreshToken');
		const oldCookie = cookieHeader(first.cookie);
		const requestRefresh = () =>
			API_INSTANCE.handle(
				jsonRequest(`${API_PREFIX}/auth/refresh`, {
					method: 'POST',
					headers: {
						Cookie: oldCookie,
						Origin: 'http://127.0.0.1:4174',
						'x-csrf-token': csrf,
					},
				}),
			);

		const results = await Promise.all([requestRefresh(), requestRefresh()]);
		expect(results.map((result) => result.status).sort()).toEqual([200, 401]);
		const winningResponse = results.find((result) => result.status === 200);
		if (!winningResponse)
			throw new Error('No refresh request won the rotation');
		const winningRefresh = cookieValue(
			winningResponse.headers.get('set-cookie') ?? '',
			'refreshToken',
		);
		const firstSession = await prisma.session.findFirst({
			where: {
				userId: first.id,
				refreshTokenHash: createHash('sha256')
					.update(winningRefresh)
					.digest('hex'),
			},
		});
		expect(firstSession).not.toBeNull();
		expect(firstSession?.refreshTokenHash).not.toBe(oldRefresh);

		const sessions = await prisma.session.findMany({
			where: { userId: first.id },
		});
		expect(sessions).toHaveLength(2);
		expect(sessions.every((session) => session.revokedAt === null)).toBe(true);
		expect(sessions.some((session) => session.id !== firstSession?.id)).toBe(
			true,
		);
	});
});
