import { UnprocessableEntityError } from '@DomainError';

const CDN_URL_ALLOWLIST = (process.env.CDN_URL_ALLOWLIST ?? '')
	.split(',')
	.map((url) => url.trim())
	.filter(Boolean);
const NODE_ENV = process.env.NODE_ENV ?? 'development';

export function isAllowedCdnUrl(
	value: string,
	allowlist = CDN_URL_ALLOWLIST,
	nodeEnv = NODE_ENV,
): boolean {
	if (nodeEnv === 'test') return true;
	if (allowlist.length === 0) return nodeEnv !== 'production';
	try {
		const origin = new URL(value).origin;
		return allowlist.includes(origin);
	} catch {
		return false;
	}
}

export function ensureAllowedCdnUrl(value: string, fieldName: string) {
	if (!isAllowedCdnUrl(value)) {
		throw new UnprocessableEntityError(
			`${fieldName} must use an approved CDN origin`,
		);
	}
}
