import { createApp } from './app';
import { config } from './config/env';
import { connectDatabase, disconnectDatabase } from './db/connect';
import { logger } from './lib/logger';

const SHUTDOWN_TIMEOUT_MS = 10_000;

async function main(): Promise<void> {
  await connectDatabase(config.MONGODB_URI);

  const app = createApp(config);
  const server = app.listen(config.PORT, (error) => {
    if (error) {
      logger.fatal({ err: error }, 'HTTP server failed to start');
      process.exit(1);
    }
    logger.info(
      { port: config.PORT, env: config.NODE_ENV, timezone: config.CAMPUS_TIMEZONE },
      'CampusSpace API listening',
    );
  });

  let shuttingDown = false;
  const shutdown = (signal: NodeJS.Signals): void => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Shutting down');
    setTimeout(() => {
      logger.error('Graceful shutdown timed out, forcing exit');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS).unref();

    server.close(() => {
      disconnectDatabase()
        .then(() => process.exit(0))
        .catch((err: unknown) => {
          logger.error({ err }, 'Error while closing the database connection');
          process.exit(1);
        });
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

process.on('unhandledRejection', (reason) => {
  logger.fatal({ err: reason }, 'Unhandled promise rejection');
  process.exit(1);
});

main().catch((err: unknown) => {
  logger.fatal({ err }, 'Failed to start the API');
  process.exit(1);
});
