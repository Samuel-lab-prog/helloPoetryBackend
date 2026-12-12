import { describe, expect, it } from 'bun:test';
import { resolveClientIp } from './clientIp';

describe('resolveClientIp', () => {
	it('ignores forwarded values from an untrusted peer', () => {
		const request = new Request('http://localhost', {
			headers: { 'x-forwarded-for': '203.0.113.10' },
		});
		expect(
			resolveClientIp({
				request,
				directIp: '198.51.100.2',
				trustProxy: true,
				trustedProxyIps: ['10.0.0.1'],
			}),
		).toBe('198.51.100.2');
	});

	it('uses the nearest untrusted hop behind configured proxies', () => {
		const request = new Request('http://localhost', {
			headers: { 'x-forwarded-for': '203.0.113.10, 10.0.0.2, 198.51.100.7' },
		});
		expect(
			resolveClientIp({
				request,
				directIp: '10.0.0.1',
				trustProxy: true,
				trustedProxyIps: ['10.0.0.1', '10.0.0.2'],
			}),
		).toBe('198.51.100.7');
	});
});
