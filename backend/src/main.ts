import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { env, EnvValidationError } from './config/env.js';
import { AppLogger } from './common/logging/app-logger.js';
import { requestLog } from './common/logging/request-log.js';
import { createValidationPipe } from './common/validation/validation.pipe.js';

async function bootstrap() {
  // Validate configuration before anything else so a missing secret stops the
  // process with a clear message instead of failing later (or not at all).
  let config;
  try {
    config = env();
  } catch (error) {
    if (error instanceof EnvValidationError) {
      console.error(`\n${error.message}\n\nSee backend/.env.example for the expected variables.\n`);
      process.exit(1);
    }
    throw error;
  }

  const logger = new AppLogger(config.LOG_FORMAT);
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger });
  // On SIGTERM (a new version, a server restart): finish the requests under
  // way and close the database connections before leaving.
  app.enableShutdownHooks();
  // First, so refused requests are logged too.
  app.use(requestLog(logger));

  // Security headers (audit S9): no MIME sniffing, no framing, HSTS, a strict
  // CSP for anything the API itself serves. Files are read with fetch() and
  // an Authorization header (GET /files/:id), never embedded cross-origin,
  // so Helmet's same-origin resource policy stays on.
  app.use(helmet());
  // The API does not advertise its framework.
  app.disable('x-powered-by');
  // Which proxies may report the client IP (X-Forwarded-For), used by the
  // sign-in rate limits. Default "loopback": the Next.js /api proxy on the
  // same machine. In production, the front proxy (nginx...) must overwrite
  // X-Forwarded-For with the real client address, so clients cannot fake it.
  app.set('trust proxy', config.TRUST_PROXY);

  // An edited list goes twice, as it was and as it is now: 200 notes of a
  // customer, or 90 days of a programme, are more than the usual 100 KB.
  app.useBodyParser('json', { limit: '2mb' });

  // Validates and whitelists every DTO-typed body/query/param.
  app.useGlobalPipes(createValidationPipe());

  app.enableCors({
    origin: config.CORS_ORIGINS,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true,
  });

  // The Next.js proxy keeps idle connections for 5 s, the same as Node's server
  // default: it could reuse one at the moment this side closes it, and the
  // request failed with a 500. The side receiving requests must close last.
  const server = app.getHttpServer();
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  await app.listen(config.PORT);
  new Logger('Bootstrap').log(`Backend listening on port ${config.PORT} (${config.NODE_ENV})`);
}

void bootstrap();
