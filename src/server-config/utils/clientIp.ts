import { isIP } from 'node:net';

export function resolveClientIp(params: {
	request: Request;
	directIp?: string | null;
	trustProxy: boolean;
	trustedProxyIps: readonly string[];
}): string {
	const { request, directIp, trustProxy, trustedProxyIps } = params;
	const peerIp = directIp?.trim() ?? '';
	if (!peerIp) return 'unknown';
	if (!trustProxy || !trustedProxyIps.includes(peerIp)) return peerIp;

	const chain = (request.headers.get('x-forwarded-for') ?? '')
		.split(',')
		.map((ip) => ip.trim())
		.filter((ip) => isIP(ip) !== 0);
	for (let index = chain.length - 1; index >= 0; index -= 1) {
		const candidate = chain[index]!;
		if (!trustedProxyIps.includes(candidate)) return candidate;
	}
	return peerIp;
}
