import type { Server } from 'bun';
import { AppError } from '@AppError';
import {
	TRUSTED_PROXY_IPS,
	RATE_LIMIT_MAX,
	RATE_LIMIT_DURATION_MS,
	RATE_LIMIT_HEADERS,
	RATE_LIMIT_CONTEXT_SIZE,
	RATE_LIMIT_ERROR_JSON,
	RATE_LIMIT_SKIP_PATHS,
	AUTH_RATE_LIMIT_MAX,
	AUTH_RATE_LIMIT_DURATION_MS,
	TRUST_PROXY,
} from './variables';
import { resolveClientIp } from '../utils/clientIp';

const NODE_ENV = process.env.NODE_ENV ?? 'development';

export type RateLimitSettings = {
	max: number;
	duration: number;
	headers: boolean;
	contextSize: number;
	countFailedRequest: boolean;
	generator: (request: Request, server: Server<null> | null) => string;
	errorResponse: Response | string;
	skip: (request: Request, clientKey?: string) => boolean;
};

/** Builds a rate-limit key using client IP (proxy-aware). */
function getRateLimitKey(
	request: Request,
	server: Server<null> | null,
): string {
	return resolveClientIp({
		request,
		directIp: server?.requestIP(request)?.address,
		trustProxy: TRUST_PROXY,
		trustedProxyIps: TRUSTED_PROXY_IPS,
	});
}

/** Builds the rate-limit exceeded response. */
function buildRateLimitErrorResponse(): Response | string {
	if (!RATE_LIMIT_ERROR_JSON) return 'rate-limit reached';
	return new Response(
		JSON.stringify({
			message: 'rate-limit reached',
			statusCode: 429,
			code: 'RATE_LIMIT_EXCEEDED',
			name: 'AppError',
		} satisfies AppError),
		{
			status: 429,
			headers: new Headers({ 'Content-Type': 'application/json' }),
		},
	);
}

/** Returns true when a request should skip rate limiting. */
function skipRateLimit(request: Request): boolean {
	if (NODE_ENV === 'test') return true;
	if (request.method === 'OPTIONS') return true;

	const pathname = new URL(request.url).pathname;
	return RATE_LIMIT_SKIP_PATHS.some((path) => pathname.startsWith(path));
}

/** Returns true unless the request targets an authentication operation. */
const AUTH_RATE_LIMITED_ROUTES = new Set([
	'POST /api/v1/auth/login',
	'POST /api/v1/auth/refresh',
	'POST /api/v1/auth/logout',
	'POST /api/v1/users',
]);

function skipAuthRateLimit(request: Request): boolean {
	if (skipRateLimit(request)) return true;

	const pathname = new URL(request.url).pathname.replace(/\/+$/, '');
	const route = `${request.method.toUpperCase()} ${pathname}`;
	return !AUTH_RATE_LIMITED_ROUTES.has(route);
}

/** Global rate limit settings. */
export const RATE_LIMIT_SETTINGS = {
	max: RATE_LIMIT_MAX,
	duration: RATE_LIMIT_DURATION_MS,
	headers: RATE_LIMIT_HEADERS,
	contextSize: RATE_LIMIT_CONTEXT_SIZE,
	countFailedRequest: false,
	generator: getRateLimitKey,
	errorResponse: buildRateLimitErrorResponse(),
	skip: (request: Request) => skipRateLimit(request),
} satisfies RateLimitSettings;

/** Auth-specific rate limit settings. */
export const AUTH_RATE_LIMIT_SETTINGS = {
	max: AUTH_RATE_LIMIT_MAX,
	duration: AUTH_RATE_LIMIT_DURATION_MS,
	headers: RATE_LIMIT_HEADERS,
	countFailedRequest: true,
	contextSize: RATE_LIMIT_CONTEXT_SIZE,
	generator: getRateLimitKey,
	errorResponse: buildRateLimitErrorResponse(),
	skip: (request: Request) => skipAuthRateLimit(request),
} satisfies RateLimitSettings;
