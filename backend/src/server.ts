import http from 'http';
import { createApp } from './app';
import { connectDatabase, disconnectDatabase } from './config/db';
import { env } from './config/env';
import { createSocketServer } from './config/socket';

async function bootstrap() {
  await connectDatabase(env.MONGODB_URI);
  // eslint-disable-next-line no-console
  console.log('Connected to MongoDB');

  const app = createApp();
  const httpServer = http.createServer(app);
  const io = createSocketServer(httpServer, env.corsOrigins);

  httpServer.listen(env.PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`Community Issue Map API + Socket.IO listening on http://localhost:${env.PORT}/api/v1`);
  });

  const shutdown = async (signal: string) => {
    // eslint-disable-next-line no-console
    console.log(`Received ${signal}, shutting down gracefully...`);
    io.close();
    httpServer.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Failed to start server:', err);
  process.exit(1);
});
