import { createHash } from 'node:crypto';

export function hashRefreshToken(token: string) {
	return createHash('sha256').update(token).digest('hex');
}

export function refreshSessionExpiry(now = new Date()) {
	return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
}
