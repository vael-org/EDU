import 'dotenv/config';
import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import * as Sentry from '@sentry/node';
import { AppModule } from './app.module';
import { configureApp, setupSwagger } from './bootstrap';
import { loadEnv } from './config/env';

async function bootstrap() {
  const env = loadEnv();
  if (env.SENTRY_DSN) Sentry.init({ dsn: env.SENTRY_DSN, environment: env.NODE_ENV, tracesSampleRate: 0.1 });

  const app = await NestFactory.create(AppModule, { bufferLogs: false });
  configureApp(app, env);
  if (env.SWAGGER_ENABLED) setupSwagger(app);

  await app.listen(env.PORT);
  Logger.log(`API on http://localhost:${env.PORT}/v1  (docs: /docs)`, 'Bootstrap');
}

void bootstrap();
