import { ListBucketsCommand, S3Client } from '@aws-sdk/client-s3';

const endpoint = process.env.S3_ENDPOINT;
const bucket = process.env.S3_BUCKET_NAME;

if (
	process.env.NODE_ENV !== 'test' ||
	process.env.HELLO_POETRY_E2E_PROJECT?.startsWith('hello-poetry-e2e-') !==
		true ||
	endpoint !== 'http://127.0.0.1:9090' ||
	bucket !== 'hello-poetry-e2e-media'
) {
	throw new Error(
		'Refusing to prepare storage outside the isolated integrated E2E environment.',
	);
}

const client = new S3Client({
	endpoint,
	region: 'us-east-1',
	forcePathStyle: true,
	credentials: {
		accessKeyId: process.env.AWS_ACCESS_KEY_ID ?? 'test',
		secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY ?? 'test',
	},
});

const buckets = await client.send(new ListBucketsCommand({}));
if (!buckets.Buckets?.some((entry) => entry.Name === bucket)) {
	throw new Error(
		'Disposable S3Mock bucket is missing from the isolated service.',
	);
}

console.log('Disposable S3Mock endpoint and pre-created bucket verified.');
