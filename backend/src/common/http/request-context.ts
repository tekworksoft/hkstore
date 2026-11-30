import { randomUUID } from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { Logger } from '@nestjs/common';

const logger = new Logger('HTTP');

export function requestContext(req: Request & { id?: string }, res: Response, next: NextFunction) {
  const header = req.header('x-request-id');
  req.id = header && /^[\w-]{8,64}$/.test(header) ? header : randomUUID();
  res.setHeader('x-request-id', req.id);
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    if (req.path === '/health') return;
    logger.log({ id: req.id, method: req.method, path: req.path, status: res.statusCode, ms: Math.round(ms) });
  });
  next();
}

export function clientIp(req: Request) {
  return req.ip ?? req.socket.remoteAddress ?? null;
}
