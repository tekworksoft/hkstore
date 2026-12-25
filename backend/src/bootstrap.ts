import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import compression from 'compression';
import express from 'express';
import helmet from 'helmet';
import { join } from 'path';
import { requestContext } from './common/http/request-context';
import { AppConfig } from './config/app-config';
import { LOCAL_UPLOAD_DIR } from './modules/media/storage.service';

export function configureApp(app: NestExpressApplication) {
  const config = app.get(AppConfig);
  const { env } = config;

  if (env.TRUST_PROXY) app.set('trust proxy', true);
  app.disable('x-powered-by');
  app.use(requestContext);
  app.use(
    helmet({
      contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"], imgSrc: ["'self'", 'data:'], connectSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], scriptSrc: ["'self'", "'unsafe-inline'"] } },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      hsts: config.isProduction ? { maxAge: 63072000, includeSubDomains: true, preload: true } : false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );
  if (!env.SERVERLESS) app.use(compression());
  app.useBodyParser('json', { limit: '1mb' });
  app.enableCors({
    origin: true,
    credentials: false,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['authorization', 'content-type', 'x-cart-token', 'x-request-id', 'x-store-slug', 'x-store-host'],
    exposedHeaders: ['x-request-id', 'content-disposition'],
    maxAge: 600,
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidUnknownValues: true, transformOptions: { enableImplicitConversion: false } }));
  if (!env.SERVERLESS) app.enableShutdownHooks();

  if (!config.isProduction) {
    for (const bucket of ['product-media', 'store-media']) {
      app.use(`/uploads/${bucket}`, express.static(join(LOCAL_UPLOAD_DIR, bucket), { maxAge: '7d', immutable: true, fallthrough: false }));
    }
  }

  if (env.ENABLE_API_DOCS) {
    const document = SwaggerModule.createDocument(
      app as INestApplication,
      new DocumentBuilder().setTitle('Halkon Commerce API').setVersion('1.0').addBearerAuth().build(),
    );
    SwaggerModule.setup('docs', app as INestApplication, document, { jsonDocumentUrl: 'docs/openapi.json' });
  }
  return app;
}
