import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as Sentry from '@sentry/node';
import type { Response } from 'express';
import { ApiErrorBody, ErrorCode } from '@edu/shared';
import { AppException } from '../app-exception';

const STATUS_CODES: Partial<Record<number, ErrorCode>> = {
  400: ErrorCode.BAD_REQUEST,
  401: ErrorCode.UNAUTHENTICATED,
  403: ErrorCode.FORBIDDEN,
  404: ErrorCode.NOT_FOUND,
  409: ErrorCode.CONFLICT,
  413: ErrorCode.PAYLOAD_TOO_LARGE,
  429: ErrorCode.RATE_LIMITED,
};

/**
 * Database errors that usually come from two requests meeting rather than from a bug: the client gets a
 * clear answer instead of a 500, and they still reach monitoring (as warnings) so a real bug behind one
 * (a missing check, a duplicate value) stays visible.
 */
const UNIQUE_CONFLICT = 'P2002'; // a unique rule refused a second, identical row
/** Waiting too long for a free connection (P2024) or to start a transaction (P2028, that message only;
 *  P2028 also covers a transaction that ran past its time limit, which is slow code, not "busy"). */
function isBusy(e: Prisma.PrismaClientKnownRequestError): boolean {
  return e.code === 'P2024' || (e.code === 'P2028' && /unable to start a transaction/i.test(e.message));
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let body: ApiErrorBody = { error: { code: ErrorCode.INTERNAL_ERROR, message: 'Internal server error' } };
    let warning = false;

    if (exception instanceof AppException) {
      status = exception.getStatus();
      const r = exception.getResponse() as ApiErrorBody['error'];
      body = { error: { code: r.code, message: r.message, ...(r.details !== undefined && { details: r.details }) } };
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const r = exception.getResponse();
      const message = typeof r === 'string' ? r : ((r as { message?: string }).message ?? exception.message);
      body = { error: { code: STATUS_CODES[status] ?? ErrorCode.BAD_REQUEST, message: String(message) } };
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError && exception.code === UNIQUE_CONFLICT) {
      status = HttpStatus.CONFLICT;
      body = { error: { code: ErrorCode.CONFLICT, message: 'Conflicts with existing data' } };
      warning = true;
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError && isBusy(exception)) {
      status = HttpStatus.SERVICE_UNAVAILABLE;
      body = { error: { code: ErrorCode.TRY_AGAIN, message: 'The service is busy; please try again' } };
      res.setHeader('Retry-After', '1');
      warning = true;
    }

    if (warning) {
      this.logger.warn(`Database ${(exception as Prisma.PrismaClientKnownRequestError).code} answered with ${status}`);
      Sentry.captureException(exception, { level: 'warning' });
    } else if (status >= 500) {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
      Sentry.captureException(exception);
    }
    res.status(status).json(body);
  }
}
