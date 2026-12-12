import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import { AppModule } from './app.module.js';
import { env, EnvValidationError } from './config/env.js';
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

  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Validates and whitelists every DTO-typed body/query/param.
  app.useGlobalPipes(createValidationPipe());

  // TODO(security, roadmap step 7): uploads are served publicly without auth.
  // They will move behind an authenticated files endpoint.
  app.useStaticAssets(join(process.cwd(), 'uploads'), {
    prefix: '/uploads/',
  });

  app.enableCors({
    origin: config.CORS_ORIGINS,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true,
  });

  await app.listen(config.PORT);
  new Logger('Bootstrap').log(`Backend listening on port ${config.PORT} (${config.NODE_ENV})`);
}

void bootstrap();
