import {
	DeleteObjectCommand,
	HeadObjectCommand,
	S3Client,
} from '@aws-sdk/client-s3';

class SmokeFailure extends Error {}

const fail = (message: string): never => {
	throw new SmokeFailure(message);
};

if (!process.argv.includes('--allow-r2-smoke')) {
	fail('Explicit R2 smoke authorization is required.');
}

await import('../src/server-config/utils/loadEnv');

const endpoint = process.env.S3_ENDPOINT;
const bucket = process.env.S3_BUCKET_NAME;
const publicBase = process.env.S3_PUBLIC_BASE_URL;
const originUrl = process.env.FRONTEND_URL;
const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;

if (
	!endpoint ||
	!bucket ||
	!publicBase ||
	!originUrl ||
	!accessKeyId ||
	!secretAccessKey
) {
	fail(
		'R2 endpoint, bucket, public URL, frontend URL and credentials are required.',
	);
}
if (
	!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket) ||
	/replace|example|placeholder/.test(bucket)
) {
	fail('A real R2 bucket name is required.');
}

const endpointUrl = new URL(endpoint);
const origin = new URL(originUrl).origin;
if (
	endpointUrl.protocol !== 'https:' ||
	!endpointUrl.hostname.endsWith('.r2.cloudflarestorage.com') ||
	endpointUrl.pathname !== '/' ||
	endpointUrl.username ||
	endpointUrl.password ||
	new URL(publicBase).protocol !== 'https:'
) {
	fail(
		'The R2 endpoint must be an HTTPS origin without a path, and the public URL must use HTTPS.',
	);
}

// This process alone uses a short expiry so the expiration check is reproducible.
process.env.S3_SIGNED_URL_EXPIRES_IN = '15';
const { storageService } = await import(
	'../src/shared-kernel/infra/storage/storage.service'
);
const client = new S3Client({
	region: process.env.AWS_REGION ?? 'auto',
	endpoint,
	forcePathStyle: true,
	requestChecksumCalculation: 'WHEN_REQUIRED',
	credentials: { accessKeyId, secretAccessKey },
});

const runId = crypto.randomUUID();
const owner = `smoke-${runId}`;
const attempted = new Set<string>();
const corsFailures: string[] = [];
let step = 'initialization';

async function responseCode(response: Response): Promise<string> {
	const body = await response.text();
	return /<Code>([A-Za-z0-9]+)<\/Code>/.exec(body)?.[1] ?? 'unknown';
}

function isMissing(error: unknown): boolean {
	return (
		typeof error === 'object' &&
		error !== null &&
		'$metadata' in error &&
		typeof error.$metadata === 'object' &&
		error.$metadata !== null &&
		'httpStatusCode' in error.$metadata &&
		error.$metadata.httpStatusCode === 404
	);
}

async function exists(key: string): Promise<boolean> {
	try {
		await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
		return true;
	} catch (error) {
		if (isMissing(error)) return false;
		throw error;
	}
}

function checkedKey(
	uploadUrl: string,
	fileUrl: string,
	kind: 'avatar' | 'audio',
): string {
	const url = new URL(uploadUrl);
	const prefix = `/${bucket}/`;
	const path = decodeURIComponent(url.pathname);
	if (url.origin !== endpointUrl.origin) {
		return fail('Signed URL origin differs from the configured R2 endpoint.');
	}
	if (!path.startsWith(prefix)) {
		return fail('Signed URL path does not start with the configured bucket.');
	}
	const key = path.slice(prefix.length);
	const expected =
		kind === 'avatar' ? `avatars/${owner}/` : `poems/${owner}/audio/`;
	if (
		!key.startsWith(expected) ||
		!/^[-a-f0-9]{36}\.(png|wav)$/.test(key.slice(expected.length)) ||
		fileUrl !== `${publicBase}/${key}`
	) {
		return fail(
			'Generated object key or public URL is outside the smoke test scope.',
		);
	}
	return key;
}

function wavSample(): Uint8Array {
	const samples = 800;
	const bytes = Buffer.alloc(44 + samples * 2);
	bytes.write('RIFF', 0);
	bytes.writeUInt32LE(bytes.length - 8, 4);
	bytes.write('WAVEfmt ', 8);
	bytes.writeUInt32LE(16, 16);
	bytes.writeUInt16LE(1, 20);
	bytes.writeUInt16LE(1, 22);
	bytes.writeUInt32LE(8000, 24);
	bytes.writeUInt32LE(16000, 28);
	bytes.writeUInt16LE(2, 32);
	bytes.writeUInt16LE(16, 34);
	bytes.write('data', 36);
	bytes.writeUInt32LE(samples * 2, 40);
	return new Uint8Array(bytes);
}

function put(
	url: string,
	bytes: Uint8Array,
	contentType: string,
): Promise<Response> {
	return fetch(url, {
		method: 'PUT',
		redirect: 'error',
		headers: {
			'Content-Type': contentType,
			'Content-Length': String(bytes.length),
		},
		body: bytes,
	});
}

async function cleanTestKey(key: string) {
	if (!(await exists(key))) return;
	await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
	if (await exists(key)) fail('Object still exists after deletion.');
}

async function checkMedia(
	kind: 'avatar' | 'audio',
	bytes: Uint8Array,
	contentType: string,
) {
	step = `${kind} signing`;
	const signed =
		kind === 'avatar'
			? await storageService.generateAvatarUploadUrl(
					owner,
					contentType,
					bytes.length,
				)
			: await storageService.generatePoemAudioUploadUrl(
					owner,
					contentType,
					bytes.length,
				);
	const key = checkedKey(signed.uploadUrl, signed.fileUrl, kind);
	if (await exists(key))
		fail('The generated key already exists. No upload was attempted.');

	step = `${kind} CORS preflight`;
	const preflight = await fetch(signed.uploadUrl, {
		method: 'OPTIONS',
		redirect: 'error',
		headers: {
			Origin: origin,
			'Access-Control-Request-Method': 'PUT',
			'Access-Control-Request-Headers': 'content-type',
		},
	});
	const allowedOrigin = preflight.headers.get('access-control-allow-origin');
	if (!preflight.ok || (allowedOrigin !== origin && allowedOrigin !== '*')) {
		const code = await responseCode(preflight);
		corsFailures.push(
			`${kind}: HTTP ${preflight.status}, R2 code ${code}, origin header ${allowedOrigin ? 'present' : 'absent'}`,
		);
	}

	step = `${kind} signed content type`;
	attempted.add(key);
	const wrongType = await put(
		signed.uploadUrl,
		bytes,
		'application/octet-stream',
	);
	if (wrongType.ok) fail('A signed upload accepted the wrong content type.');

	step = `${kind} upload`;
	const uploaded = await put(signed.uploadUrl, bytes, contentType);
	if (!uploaded.ok) {
		fail(
			`Upload returned HTTP ${uploaded.status}, R2 code ${await responseCode(uploaded)}.`,
		);
	}

	step = `${kind} public read`;
	const read = await fetch(signed.fileUrl, {
		redirect: 'error',
		headers: { Origin: origin },
	});
	const readOrigin = read.headers.get('access-control-allow-origin');
	const actualType = read.headers.get('content-type')?.split(';')[0]?.trim();
	const actual = new Uint8Array(await read.arrayBuffer());
	if (
		!read.ok ||
		(readOrigin !== origin && readOrigin !== '*') ||
		actualType !== contentType ||
		!Buffer.from(actual).equals(Buffer.from(bytes))
	) {
		fail(
			`Public read failed its status, CORS, content type or byte check (HTTP ${read.status}).`,
		);
	}
	console.log(`PASS ${kind}: upload, CORS, type, owner prefix and read`);
}

try {
	const png = Uint8Array.from(
		Buffer.from(
			'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aT0AAAAASUVORK5CYII=',
			'base64',
		),
	);
	await checkMedia('avatar', png, 'image/png');
	await checkMedia('audio', wavSample(), 'audio/wav');
	if (corsFailures.length)
		fail(`CORS preflight failed for ${corsFailures.join('; ')}.`);

	step = 'expired signature';
	const expired = await storageService.generateAvatarUploadUrl(
		owner,
		'image/png',
		png.length,
	);
	const expiredKey = checkedKey(expired.uploadUrl, expired.fileUrl, 'avatar');
	if (await exists(expiredKey)) fail('The expiration test key already exists.');
	await new Promise((resolve) => setTimeout(resolve, 17_000));
	attempted.add(expiredKey);
	const late = await put(expired.uploadUrl, png, 'image/png');
	if (late.ok) fail('An expired signed URL accepted an upload.');
	const expiryCode = await responseCode(late);
	if (late.status !== 403 || expiryCode !== 'ExpiredRequest') {
		fail(`Expired URL returned HTTP ${late.status}, R2 code ${expiryCode}.`);
	}
	console.log('PASS expired signed URL rejected');
} catch (error) {
	process.exitCode = 1;
	console.error(
		`FAIL ${step}: ${error instanceof SmokeFailure ? error.message : error instanceof Error ? error.name : 'unknown error'}`,
	);
} finally {
	for (const key of attempted) {
		try {
			await cleanTestKey(key);
		} catch {
			process.exitCode = 1;
			console.error(`Cleanup failed for test key ${key}`);
		}
	}
	client.destroy();
	console.log('Cleanup checked this run’s unique test keys only.');
}
