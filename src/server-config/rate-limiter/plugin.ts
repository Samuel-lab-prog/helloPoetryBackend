import Elysia from 'elysia';
import type { SharedRateCounter } from '@SharedKernel/ports/SecurityCounters';
import { type RateLimitSettings } from './config';

type RateLimitEntry = {
	count: number;
	expiresAt: number;
};

type RateLimitResult =
	| {
			skipped: true;
	  }
	| {
			skipped: false;
			exceeded: boolean;
			remaining: number;
			resetSeconds: number;
	  };

type HeaderTarget =
	| { set: (name: string, value: string) => void }
	| Record<string, string | number>;

type RateRequest = {
	request: Request;
	server: Parameters<RateLimitSettings['generator']>[1];
};

function applyRateLimitHeaders(
	target: HeaderTarget,
	maxLimit: number,
	remaining: number,
	resetSeconds: number,
	withRetryAfter = false,
) {
	const setHeader = (name: string, value: string) => {
		const set = (target as { set?: unknown }).set;
		if (typeof set === 'function') set.call(target, name, value);
		else (target as Record<string, string | number>)[name] = value;
	};

	setHeader('RateLimit-Limit', String(maxLimit));
	setHeader('RateLimit-Remaining', String(remaining));
	setHeader('RateLimit-Reset', String(resetSeconds));

	if (withRetryAfter) setHeader('Retry-After', String(resetSeconds));
}

function cloneRateLimitResponse(
	errorResponse: Response | string,
	maxLimit: number,
	remaining: number,
	resetSeconds: number,
	includeRateLimitHeaders = true,
) {
	if (errorResponse instanceof Response) {
		const response = errorResponse.clone();
		if (includeRateLimitHeaders) {
			applyRateLimitHeaders(
				response.headers,
				maxLimit,
				remaining,
				resetSeconds,
				true,
			);
		}
		return response;
	}

	return errorResponse;
}

function ensureEntry(
	store: Map<string, RateLimitEntry>,
	key: string,
	duration: number,
): RateLimitEntry {
	const now = Date.now();
	const current = store.get(key);
	if (!current || current.expiresAt <= now)
		return { count: 0, expiresAt: now + duration };
	return current;
}

async function recordRequest(
	options: RateLimitSettings,
	store: Map<string, RateLimitEntry>,
	{ request, server }: RateRequest,
	headers: HeaderTarget,
	shared?: { counter: SharedRateCounter; namespace: string },
): Promise<RateLimitResult & { expiresAt?: number }> {
	const clientKey = options.generator(request, server);
	if (options.skip(request, clientKey)) return { skipped: true };

	let entry: RateLimitEntry;
	if (shared) {
		entry = await shared.counter.increment(
			shared.namespace + ':' + clientKey,
			options.duration,
		);
	} else {
		entry = ensureEntry(store, clientKey, options.duration);
		entry.count += 1;
		store.set(clientKey, entry);
		if (store.size > options.contextSize) {
			const oldestKey = store.keys().next().value as string | undefined;
			if (oldestKey !== undefined) store.delete(oldestKey);
		}
	}

	const remaining = Math.max(options.max - entry.count, 0);
	const resetSeconds = Math.max(
		0,
		Math.ceil((entry.expiresAt - Date.now()) / 1000),
	);
	if (options.headers)
		applyRateLimitHeaders(headers, options.max, remaining, resetSeconds);
	return {
		skipped: false,
		exceeded: entry.count > options.max,
		remaining,
		resetSeconds,
		expiresAt: entry.expiresAt,
	};
}

async function decrementRequest(
	options: RateLimitSettings,
	store: Map<string, RateLimitEntry>,
	{ request, server }: RateRequest,
	expiresAt: number,
	shared?: { counter: SharedRateCounter; namespace: string },
): Promise<void> {
	const clientKey = options.generator(request, server);
	if (options.skip(request, clientKey)) return;
	if (shared) {
		await shared.counter.refund(shared.namespace + ':' + clientKey, expiresAt);
		return;
	}
	const entry = store.get(clientKey);
	if (!entry || entry.expiresAt !== expiresAt) return;
	entry.count = Math.max(0, entry.count - 1);
	store.set(clientKey, entry);
}

export function createRateLimitPlugin(
	options: RateLimitSettings,
	shared?: { counter: SharedRateCounter; namespace: string },
) {
	const store = new Map<string, RateLimitEntry>();
	const countedRequests = new WeakMap<Request, number>();

	return new Elysia()
		.onBeforeHandle({ as: 'global' }, async (context) => {
			const result = await recordRequest(
				options,
				store,
				context,
				context.set.headers,
				shared,
			);
			if (result.skipped) return;

			countedRequests.set(context.request, result.expiresAt!);
			if (!result.exceeded) return;
			context.set.status = 429;
			return cloneRateLimitResponse(
				options.errorResponse,
				options.max,
				result.remaining,
				result.resetSeconds,
				options.headers,
			);
		})
		.onError({ as: 'global' }, async (context) => {
			if (context.code === 'NOT_FOUND' || context.set.status === 404) {
				if (countedRequests.has(context.request)) return;

				const result = await recordRequest(
					options,
					store,
					context,
					context.set.headers,
					shared,
				);
				if (result.skipped || !result.exceeded) return;

				context.set.status = 429;
				return cloneRateLimitResponse(
					options.errorResponse,
					options.max,
					result.remaining,
					result.resetSeconds,
					options.headers,
				);
			}

			if (!options.countFailedRequest && countedRequests.has(context.request)) {
				await decrementRequest(
					options,
					store,
					context,
					countedRequests.get(context.request)!,
					shared,
				);
			}
		});
}
