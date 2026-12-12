import { AppError, appErrorSchema } from '@AppError';
import { Elysia } from 'elysia';
import type { FullUser } from '../ports/models';
import { CreateUserSchema, FullUserSchema } from '../ports/schemas/Index';
import type { BootstrapAdminParams } from '../use-cases/commands/bootstrap-admin/execute';
import { resolveClientIp } from 'server-config/utils/clientIp';
import {
	TRUST_PROXY,
	TRUSTED_PROXY_IPS,
} from 'server-config/rate-limiter/variables';

export type UsersInternalServices = {
	bootstrapAdmin: (params: BootstrapAdminParams) => Promise<{
		user: FullUser;
		created: boolean;
	}>;
};

const BOOTSTRAP_HEADER = 'x-bootstrap-secret';
const BOOTSTRAP_ALLOWED_IPS = (process.env.BOOTSTRAP_ALLOWED_IPS ?? '')
	.split(',')
	.map((ip) => ip.trim())
	.filter(Boolean);

function assertBootstrapIpAllowed(
	request: Request,
	directIp?: string | null,
): void {
	if (BOOTSTRAP_ALLOWED_IPS.length === 0) {
		throw new AppError({
			statusCode: 403,
			message: 'Bootstrap IP allowlist is empty',
			code: 'FORBIDDEN',
		});
	}
	const clientIp = resolveClientIp({
		request,
		directIp,
		trustProxy: TRUST_PROXY,
		trustedProxyIps: TRUSTED_PROXY_IPS,
	});
	if (!clientIp || !BOOTSTRAP_ALLOWED_IPS.includes(clientIp)) {
		throw new AppError({
			statusCode: 403,
			message: 'Bootstrap IP is not allowed',
			code: 'FORBIDDEN',
		});
	}
}

export function createUsersInternalRouter(services: UsersInternalServices) {
	return new Elysia({ prefix: '/internal' }).post(
		'/bootstrap-admin',
		async ({ request, body, set, server }) => {
			const expectedSecret = process.env.BOOTSTRAP_SECRET ?? '';
			const providedSecret = request.headers.get(BOOTSTRAP_HEADER) ?? '';

			if (!expectedSecret || providedSecret !== expectedSecret) {
				throw new AppError({
					statusCode: 403,
					message: 'Bootstrap secret is invalid',
					code: 'FORBIDDEN',
				});
			}

			assertBootstrapIpAllowed(request, server?.requestIP(request)?.address);

			const result = await services.bootstrapAdmin(body);
			set.status = result.created ? 201 : 200;
			return result.user;
		},
		{
			body: CreateUserSchema,
			response: {
				200: FullUserSchema,
				201: FullUserSchema,
				403: appErrorSchema,
				409: appErrorSchema,
			},
			detail: {
				summary: 'Bootstrap Admin',
				description:
					'Creates the first admin user or promotes an existing user.',
				tags: ['Internal'],
			},
		},
	);
}
