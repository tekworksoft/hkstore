import 'reflect-metadata';
import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './bootstrap';
import { AppConfig } from './config/app-config';

async function bootstrap() {
  const production = process.env.NODE_ENV === 'production';
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
    bufferLogs: true,
    logger: new ConsoleLogger({ json: production, colors: !production, logLevels: production ? ['log', 'warn', 'error'] : undefined }),
  });
  configureApp(app);
  const { PORT } = app.get(AppConfig).env;
  await app.listen(PORT, '0.0.0.0');
}

void bootstrap();
