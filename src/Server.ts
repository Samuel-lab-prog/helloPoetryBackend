import 'server-config/utils/envBootstrap'; // Load environment variables from env files.

import { server } from 'Index';
import { SERVER_HOST_NAME, SERVER_PORT } from 'server-config/config';
import { pruneSecurityCounters } from '@Prisma/SecurityCounterRepository';
import { log } from '@GenericSubdomains/utils/logging/logger';
import { startNotificationDelivery } from '@Domains/notifications/infra/notification-delivery-service/service';

async function pruneExpiredCounters() {
	try {
		await pruneSecurityCounters();
	} catch {
		log.error('Failed to prune expired security counters');
	}
}

void pruneExpiredCounters();
setInterval(() => void pruneExpiredCounters(), 60_000).unref();
startNotificationDelivery();

server.listen({
	hostname: SERVER_HOST_NAME,
	port: SERVER_PORT,
});
