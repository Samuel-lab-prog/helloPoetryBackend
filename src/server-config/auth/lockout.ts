import { parseNumber } from '../utils/envParsers';
import type { LoginLockoutOptions } from '@SharedKernel/ports/SecurityCounters';

export const LOGIN_LOCKOUT_OPTIONS: LoginLockoutOptions = {
	threshold: parseNumber({
		name: 'AUTH_LOCKOUT_THRESHOLD',
		value: process.env.AUTH_LOCKOUT_THRESHOLD,
		fallback: 5,
		min: 1,
	}),
	windowMs: parseNumber({
		name: 'AUTH_LOCKOUT_WINDOW_MS',
		value: process.env.AUTH_LOCKOUT_WINDOW_MS,
		fallback: 900_000,
		min: 1,
	}),
	durationMs: parseNumber({
		name: 'AUTH_LOCKOUT_DURATION_MS',
		value: process.env.AUTH_LOCKOUT_DURATION_MS,
		fallback: 900_000,
		min: 1,
	}),
};
