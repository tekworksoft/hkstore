import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Request, Response } from 'express';

const PG_ERRORS: Record<string, [HttpStatus, string]> = {
  '23505': [HttpStatus.CONFLICT, 'A record with these details already exists'],
  '23503': [HttpStatus.CONFLICT, 'This record is referenced by or references missing data'],
  '23514': [HttpStatus.BAD_REQUEST, 'The submitted values violate a business rule'],
  '23502': [HttpStatus.BAD_REQUEST, 'A required value is missing'],
  '22P02': [HttpStatus.BAD_REQUEST, 'A value has an invalid format'],
  '22003': [HttpStatus.BAD_REQUEST, 'A numeric value is out of range'],
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request & { id?: string }>();
    const { status, body } = this.describe(exception);
    if (status >= 500) this.logger.error({ requestId: req.id, path: req.url, error: (exception as Error)?.stack ?? String(exception) });
    res.status(status).json({ statusCode: status, ...body, requestId: req.id });
  }

  private describe(exception: unknown): { status: number; body: Record<string, unknown> } {
    if (exception instanceof HttpException) {
      const response = exception.getResponse();
      const body = typeof response === 'string' ? { message: response } : (response as Record<string, unknown>);
      return { status: exception.getStatus(), body: { error: body.error ?? exception.name, message: body.message, details: body.details } };
    }
    const code = (exception as { code?: string })?.code;
    if (code && PG_ERRORS[code]) {
      const [status, message] = PG_ERRORS[code];
      return { status, body: { error: HttpStatus[status], message, constraint: (exception as { constraint?: string }).constraint } };
    }
    const dbCode = typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code) ? code : undefined;
    return { status: 500, body: { error: 'Internal Server Error', message: 'Something went wrong. Please try again.', ...(dbCode ? { dbCode } : {}) } };
  }
}
