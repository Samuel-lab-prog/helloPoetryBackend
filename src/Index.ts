import { Elysia } from 'elysia';
// Plugins
import cors from '@elysiajs/cors';
import { openapi } from '@elysiajs/openapi';
import { ErrorPlugin } from '@GenericSubdomains/utils/error-handling/error-plugin/util';
import { LoggerPlugin } from '@GenericSubdomains/utils/logging/loggerPlugin';
import { RequestCachePlugin } from '@GenericSubdomains/utils/requests-handling/request-caching/requestCachePlugin';
import { CsrfPlugin } from '@GenericSubdomains/utils/security/csrfPlugin';
import { SecurityHeadersPlugin } from '@GenericSubdomains/utils/security/securityHeadersPlugin';
import { SetupPlugin } from '@GenericSubdomains/utils/security/setupPlugin';

// Necessary to register notification event listeners.
import '@Domains/notifications/EventListeners.ts';

// Routers
import { feedQueriesRouter } from '@Domains/feed-engine/Composition';
import {
	friendsCommandsRouter,
	friendsQueriesRouter,
} from '@Domains/friends-management/Composition';
import {
	interactionsCommandsRouter,
	interactionsQueriesRouter,
} from '@Domains/interactions/Composition';
import {
	moderationCommandsRouter,
	moderationQueriesRouter,
} from '@Domains/moderation/Composition';
import {
	notificationsCommandsRouter,
	notificationsQueriesRouter,
} from '@Domains/notifications/Composition';
import {
	poemsCommandsRouter,
	poemsQueriesRouter,
} from '@Domains/poems-management/Composition';
import {
	userCommandsRouter,
	userCommandsRouterWithFakeHash,
	userInternalRouter,
	userInternalRouterWithFakeHash,
	userQueriesRouter,
} from '@Domains/users-management/Composition';
import {
	authRouter,
	authRouterWithFakeHash,
} from '@GenericSubdomains/authentication/Composition';
import {
	ELYSIA_SERVER_SETTINGS,
	OPEN_API_SETTINGS,
} from 'server-config/config';
import { corsConfig } from 'server-config/cors/config';
import {
	AUTH_RATE_LIMIT_SETTINGS,
	RATE_LIMIT_SETTINGS,
} from 'server-config/rate-limiter/config';
import { createRateLimitPlugin } from 'server-config/rate-limiter/plugin';
import { createHealthRouter } from 'server-config/health/router';
import { prisma } from '@Prisma/PrismaClient';
import { postgresRateCounter } from '@Prisma/SecurityCounterRepository';

type MakeServerOptions = {
	enableRealHash: boolean;
	enableDocs: boolean;
	enableRateLimit: boolean;
	enableLogger: boolean;
};

function makeServer({
	enableRealHash,
	enableDocs,
	enableRateLimit,
	enableLogger,
}: MakeServerOptions) {
	return (
		new Elysia(ELYSIA_SERVER_SETTINGS)
			.use(enableDocs ? openapi(OPEN_API_SETTINGS) : undefined)
			// Global and auth-specific limits are applied separately.
			.use(
				enableRateLimit
					? createRateLimitPlugin(AUTH_RATE_LIMIT_SETTINGS, {
							counter: postgresRateCounter,
							namespace: 'auth',
						})
					: undefined,
			)
			.use(
				enableRateLimit
					? createRateLimitPlugin(RATE_LIMIT_SETTINGS, {
							counter: postgresRateCounter,
							namespace: 'global',
						})
					: undefined,
			)
			.use(enableLogger ? LoggerPlugin : undefined)
			.use(cors(corsConfig))
			.use(SetupPlugin)
			.use(RequestCachePlugin)
			.use(SecurityHeadersPlugin)
			.use(CsrfPlugin)
			.use(ErrorPlugin)
			.use(createHealthRouter(() => prisma.$queryRaw`SELECT 1`))

			.use(enableRealHash ? userInternalRouter : userInternalRouterWithFakeHash)
			.use(enableRealHash ? userCommandsRouter : userCommandsRouterWithFakeHash)
			.use(enableRealHash ? authRouter : authRouterWithFakeHash)
			.use(userQueriesRouter)
			.use(poemsCommandsRouter)
			.use(poemsQueriesRouter)
			.use(friendsCommandsRouter)
			.use(friendsQueriesRouter)
			.use(interactionsCommandsRouter)
			.use(interactionsQueriesRouter)
			.use(moderationCommandsRouter)
			.use(moderationQueriesRouter)
			.use(feedQueriesRouter)
			.use(notificationsCommandsRouter)
			.use(notificationsQueriesRouter)
	);
}

export const server = makeServer({
	enableRealHash: true,
	enableDocs: true,
	enableRateLimit: true,
	enableLogger: true,
});

export const testServer = makeServer({
	enableRealHash: false,
	enableDocs: false,
	enableRateLimit: false,
	enableLogger: false,
});
