import { afterAll, describe, expect, it } from 'bun:test';

const originalEnvironment = {
	S3_ENDPOINT: process.env.S3_ENDPOINT,
	S3_BUCKET_NAME: process.env.S3_BUCKET_NAME,
	AWS_REGION: process.env.AWS_REGION,
	AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID,
	AWS_SECRET_ACCESS_KEY: process.env.AWS_SECRET_ACCESS_KEY,
	AWS_SESSION_TOKEN: process.env.AWS_SESSION_TOKEN,
};

process.env.S3_ENDPOINT = 'https://account-id.r2.cloudflarestorage.com';
process.env.S3_BUCKET_NAME = 'hello-poetry-test';
process.env.AWS_REGION = 'auto';
process.env.AWS_ACCESS_KEY_ID = 'test-access-key';
process.env.AWS_SECRET_ACCESS_KEY = 'test-secret-key';
process.env.AWS_SESSION_TOKEN = 'test-session-token';

const { storageService } = await import('./storage.service');

afterAll(() => {
	for (const [key, value] of Object.entries(originalEnvironment)) {
		if (value === undefined) delete process.env[key];
		else process.env[key] = value;
	}
});

describe('storageService S3-compatible uploads', () => {
	it('creates a PUT URL bound to the avatar content type and exact size', async () => {
		const result = await storageService.generateAvatarUploadUrl(
			'user-1',
			'image/png',
			1024,
		);
		const url = new URL(result.uploadUrl);

		expect(url.searchParams.get('X-Amz-SignedHeaders')).toContain(
			'content-length',
		);
		expect(url.searchParams.get('X-Amz-SignedHeaders')).toContain(
			'content-type',
		);
		expect(
			[...url.searchParams.keys()].some((key) =>
				key.toLowerCase().includes('checksum'),
			),
		).toBe(false);
		expect(url.searchParams.has('X-Amz-Security-Token')).toBe(false);
		expect(result.fields).toEqual({});
		expect(result.uploadUrl).toContain('X-Amz-Signature=');
	});

	it('creates a PUT URL bound to the audio content type and exact size', async () => {
		const result = await storageService.generatePoemAudioUploadUrl(
			'42',
			'audio/mpeg',
			2048,
		);
		const url = new URL(result.uploadUrl);

		expect(url.searchParams.get('X-Amz-SignedHeaders')).toContain(
			'content-length',
		);
		expect(url.searchParams.get('X-Amz-SignedHeaders')).toContain(
			'content-type',
		);
		expect(
			[...url.searchParams.keys()].some((key) =>
				key.toLowerCase().includes('checksum'),
			),
		).toBe(false);
		expect(url.searchParams.has('X-Amz-Security-Token')).toBe(false);
		expect(result.fields).toEqual({});
	});

	it('requires a valid size before signing an S3-compatible upload', async () => {
		await expect(
			storageService.generateAvatarUploadUrl('user-1', 'image/png'),
		).rejects.toThrow('Failed to generate avatar upload URL');

		await expect(
			storageService.generatePoemAudioUploadUrl('42', 'audio/mpeg', 20_000_001),
		).rejects.toThrow('Failed to generate audio upload URL');
	});
});
