import { jsonRequest } from '@GenericSubdomains/utils/testing/utils';

export function integrationRequest(
	url: string,
	options: Parameters<typeof jsonRequest>[1] = {},
) {
	const headers = new Headers(options.headers);
	const cookie = headers.get('cookie') ?? '';
	const csrf =
		cookie.match(/(?:^|[,; ]+)csrf_token=([^;, ]+)/)?.[1] ?? 'integration-csrf';
	const authCookies = ['token', 'refreshToken'].flatMap((name) => {
		const value = cookie.match(
			new RegExp(`(?:^|[,; ]+)${name}=([^;, ]+)`),
		)?.[1];
		return value ? [`${name}=${value}`] : [];
	});
	headers.set('cookie', [...authCookies, `csrf_token=${csrf}`].join('; '));
	headers.set('x-csrf-token', csrf);
	const origin = (
		process.env.CSRF_ORIGIN_ALLOWLIST ||
		process.env.CORS_ORIGIN ||
		process.env.FRONTEND_URL ||
		'http://localhost:5173'
	)
		.split(',')[0]!
		.trim();
	headers.set('origin', origin);
	return jsonRequest(url, { ...options, headers });
}
