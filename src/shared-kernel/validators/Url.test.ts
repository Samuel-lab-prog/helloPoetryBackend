import { describe, expect, it } from 'bun:test';
import { isAllowedCdnUrl } from './Url';

describe('isAllowedCdnUrl', () => {
	it('accepts only configured CDN origins', () => {
		expect(
			isAllowedCdnUrl(
				'https://cdn.example.test/poems/1/audio/file.mp3',
				['https://cdn.example.test'],
				'production',
			),
		).toBe(true);
		expect(
			isAllowedCdnUrl(
				'https://attacker.example/file.mp3',
				['https://cdn.example.test'],
				'production',
			),
		).toBe(false);
	});

	it('fails closed in production when the CDN allowlist is empty', () => {
		expect(
			isAllowedCdnUrl('https://attacker.example/file.mp3', [], 'production'),
		).toBe(false);
	});

	it('keeps test and local development behavior unchanged', () => {
		expect(
			isAllowedCdnUrl('https://cdn.example.test/file.mp3', [], 'test'),
		).toBe(true);
		expect(
			isAllowedCdnUrl('https://cdn.example.test/file.mp3', [], 'development'),
		).toBe(true);
	});
});
