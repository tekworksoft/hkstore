import 'reflect-metadata';
import { ConsoleLogger, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import type { Context, Handler } from 'aws-lambda';
import inject from 'light-my-request';
import { AppModule } from './app.module';
import { configureApp } from './bootstrap';
import { EmailService } from './modules/email/email.service';
import { OrdersService } from './modules/orders/orders.service';
import { DevelopersService } from './modules/developers/developers.service';
import { CartRemindersService } from './modules/cart/cart-reminders.service';
import { PlatformService } from './modules/platform/platform.service';

process.env.SERVERLESS = 'true';
process.env.DATABASE_POOL_MAX ??= '2';
process.env.NODE_ENV ??= 'production';
process.env.TRUST_PROXY ??= 'true';

type Ready = { app: NestExpressApplication; http: (req: any, res: any) => void };
let ready: Promise<Ready> | undefined;
const logger = new Logger('Serverless');

async function start(): Promise<Ready> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
    bufferLogs: true,
    logger: new ConsoleLogger({ json: true, logLevels: ['log', 'warn', 'error'] }),
  });
  configureApp(app);
  await app.init();
  app.flushLogs();
  return { app, http: app.getHttpAdapter().getInstance() };
}

function boot() {
  ready ??= start().catch((error) => {
    ready = undefined;
    throw error;
  });
  return ready;
}

const FUNCTION_PREFIX = /^\/\.netlify\/functions\/[^/]+/;
const TEXT_TYPES = /^(text\/|application\/(json|javascript|xml|x-www-form-urlencoded)|image\/svg)/i;

function requestUrl(event: any) {
  const path = String(event.path ?? '/').replace(FUNCTION_PREFIX, '') || '/';
  if (event.rawQuery) return `${path}?${event.rawQuery}`;
  const multi = event.multiValueQueryStringParameters as Record<string, string[]> | null | undefined;
  const single = event.queryStringParameters as Record<string, string> | null | undefined;
  const params = new URLSearchParams();
  if (multi) for (const [k, values] of Object.entries(multi)) for (const v of values ?? []) params.append(k, v);
  else if (single) for (const [k, v] of Object.entries(single)) params.append(k, v);
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

function requestHeaders(event: any) {
  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries((event.headers ?? {}) as Record<string, string>)) headers[k.toLowerCase()] = v;
  for (const [k, values] of Object.entries((event.multiValueHeaders ?? {}) as Record<string, string[]>)) if (values?.length) headers[k.toLowerCase()] = values.join(', ');
  return headers;
}

export const handler: Handler = async (event: any, context: Context) => {
  context.callbackWaitsForEmptyEventLoop = false;
  const { app, http } = await boot();
  const method = String(event.httpMethod ?? 'GET').toUpperCase();
  const headers = requestHeaders(event);
  const body = event.body ? Buffer.from(event.body, event.isBase64Encoded ? 'base64' : 'utf8') : undefined;
  const remoteAddress = headers['x-nf-client-connection-ip'] ?? headers['x-forwarded-for']?.split(',')[0]?.trim() ?? '127.0.0.1';
  const result = await inject(http, { method: method as any, url: requestUrl(event), headers, payload: body, remoteAddress });
  const outHeaders: Record<string, string> = {};
  const multiValueHeaders: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(result.headers)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) multiValueHeaders[k] = v.map(String);
    else outHeaders[k] = String(v);
  }
  const contentType = String(result.headers['content-type'] ?? '');
  const binary = Boolean(result.rawPayload.length) && !TEXT_TYPES.test(contentType);
  const response = {
    statusCode: result.statusCode,
    headers: outHeaders,
    multiValueHeaders,
    body: binary ? result.rawPayload.toString('base64') : result.payload,
    isBase64Encoded: binary,
  };
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    await app.get(EmailService).processOutbox().catch((e: Error) => logger.warn(`Email send failed: ${e.message}`));
  }
  return response;
};

export async function runScheduledJobs() {
  const { app } = await boot();
  const jobs: [string, () => Promise<unknown>][] = [
    ['subscriptions', () => app.get(PlatformService).sweep()],
    ['stale payments', () => app.get(OrdersService).expireStalePayments()],
    ['webhooks', () => app.get(DevelopersService).processDeliveries()],
    ['cart reminders', () => app.get(CartRemindersService).sweep()],
    ['emails', () => app.get(EmailService).processOutbox()],
  ];
  for (const [name, job] of jobs) {
    await job().catch((e: Error) => logger.warn(`Scheduled ${name} failed: ${e.message}`));
  }
  return { statusCode: 200, body: 'ok' };
}

export const cron: Handler = async (_event: unknown, context: Context) => {
  context.callbackWaitsForEmptyEventLoop = false;
  return runScheduledJobs();
};
