import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import type { Env } from './config/env';

/** Shared by main.ts and the e2e tests so both run the same HTTP setup. */
export function configureApp(app: INestApplication, env: Env) {
  const express = app as NestExpressApplication;
  express.setGlobalPrefix('v1', { exclude: ['health'] });
  express.use(helmet());
  express.enableCors({ origin: env.CORS_ORIGINS, credentials: true });
  if (env.TRUST_PROXY) express.set('trust proxy', 1);
  express.enableShutdownHooks();
}

export function setupSwagger(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('EDU API')
    .setDescription('E-learning platform REST API. Errors: { error: { code, message, details? } }.')
    .setVersion('1')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, config));
}
