import 'reflect-metadata';
import { existsSync } from 'fs';
import { resolve } from 'path';
import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './bootstrap';
import { AppConfig } from './config/app-config';

function loadEnvFile() {
  const file = resolve(process.cwd(), '.env');
  if (existsSync(file)) {
    process.loadEnvFile(file);
    console.log(`Loaded settings from ${file}`);
  } else {
    console.warn(`No .env file found at ${file}. Copy .env.example to .env in this folder and fill it in.`);
  }
}

async function bootstrap() {
  loadEnvFile();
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
