import { describe, expect, it } from 'bun:test';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/client';
import { DatabaseUnknownError } from '@DatabaseError';
import {
	withPrismaErrorHandling,
	withPrismaResult,
} from './PrismaErrorHandler';

describe('UNIT - Prisma error boundary', () => {
	it('returns successful results unchanged', async () => {
		expect(await withPrismaResult(() => Promise.resolve(42))).toEqual({
			ok: true,
			data: 42,
		});
	});

	it('does not return native errors or their messages', async () => {
		const error = new Error('private database details');
		expect(await withPrismaResult(() => Promise.reject(error))).toEqual({
			ok: false,
			data: null,
			code: 'UNKNOWN',
			message: 'Unknown error',
		});
	});

	it('maps known conflicts without returning the Prisma error', async () => {
		const error = new PrismaClientKnownRequestError(
			'private database details',
			{
				code: 'P2002',
				clientVersion: 'test',
				meta: { modelName: 'User' },
			},
		);
		const result = await withPrismaResult(() => Promise.reject(error));
		expect(result).toMatchObject({ ok: false, code: 'CONFLICT' });
		expect(result).not.toHaveProperty('error');
		expect(JSON.stringify(result)).not.toContain('private database details');
	});

	it('sanitizes unknown errors on the throwing path', async () => {
		try {
			await withPrismaErrorHandling(() =>
				Promise.reject(new Error('private database details')),
			);
			throw new Error('Expected database error');
		} catch (error) {
			expect(error).toBeInstanceOf(DatabaseUnknownError);
			expect((error as Error).message).not.toContain(
				'private database details',
			);
		}
	});
});
