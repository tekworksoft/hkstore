import 'reflect-metadata';
import { existsSync } from 'fs';
import { resolve } from 'path';
import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './bootstrap';
import { AppConfig } from './config/app-config';

function loadEnvFiles() {
  const files = ['.env.local', '.env'].map((name) => resolve(process.cwd(), name)).filter((file) => existsSync(file));
  for (const file of files) {
    process.loadEnvFile(file);
    console.log(`Loaded settings from ${file}`);
  }
  if (!files.length) console.warn(`No .env file found in ${process.cwd()}. Copy .env.example to .env in this folder and fill it in.`);
}

async function bootstrap() {
  loadEnvFiles();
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
