export type RateWindow = { count: number; expiresAt: number };

export interface SharedRateCounter {
	increment(key: string, durationMs: number): Promise<RateWindow>;
	refund(key: string, expiresAt: number): Promise<void>;
}

export type LoginLockoutOptions = {
	threshold: number;
	windowMs: number;
	durationMs: number;
};

export interface SharedLoginLockout {
	get(
		key: string,
	):
		| { lockedUntil?: number }
		| undefined
		| Promise<{ lockedUntil?: number } | undefined>;
	recordFailure(key: string): void | Promise<void>;
	clear(key: string): unknown;
}
