type LockoutEntry = {
	count: number;
	firstFailedAt: number;
	lockedUntil?: number;
};

export function createLoginLockoutStore(options: {
	threshold: number;
	windowMs: number;
	durationMs: number;
	maxEntries: number;
	now?: () => number;
}) {
	const entries = new Map<string, LockoutEntry>();
	const now = options.now ?? Date.now;
	let nextSweepAt = 0;

	function get(key: string): LockoutEntry | undefined {
		const entry = entries.get(key);
		if (!entry) return undefined;
		const time = now();
		if (entry.lockedUntil && entry.lockedUntil > time) return entry;
		if (entry.lockedUntil || time - entry.firstFailedAt >= options.windowMs) {
			entries.delete(key);
			return undefined;
		}
		return entry;
	}

	function recordFailure(key: string): void {
		const time = now();
		const entry = get(key);
		if (entry?.lockedUntil && entry.lockedUntil > time) return;
		if (!entry && entries.size >= options.maxEntries) {
			if (time >= nextSweepAt) {
				for (const candidate of entries.keys()) get(candidate);
				nextSweepAt =
					time + Math.min(options.windowMs, options.durationMs, 60_000);
			}
			if (entries.size >= options.maxEntries) {
				const oldest = entries.keys().next().value;
				if (oldest !== undefined) entries.delete(oldest);
			}
		}
		const count = (entry?.count ?? 0) + 1;
		entries.set(key, {
			count,
			firstFailedAt: entry?.firstFailedAt ?? time,
			lockedUntil:
				count >= options.threshold ? time + options.durationMs : undefined,
		});
	}

	return {
		get,
		recordFailure,
		clear: (key: string) => entries.delete(key),
		size: () => entries.size,
	};
}
