import { HttpStatus, type ArgumentsHost } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ErrorCode } from '@edu/shared';
import { AppException } from '../app-exception';
import * as Sentry from '@sentry/node';
import { AllExceptionsFilter } from './all-exceptions.filter';

jest.mock('@sentry/node', () => ({ captureException: jest.fn() }));
const captured = Sentry.captureException as unknown as jest.Mock;
beforeEach(() => captured.mockClear());

function run(exception: unknown) {
  const res = { statusCode: 0, body: undefined as unknown, headers: {} as Record<string, string> };
  const response = {
    status(code: number) { res.statusCode = code; return this; },
    json(body: unknown) { res.body = body; return this; },
    setHeader(name: string, value: string) { res.headers[name] = value; return this; },
  };
  const host = { switchToHttp: () => ({ getResponse: () => response }) } as unknown as ArgumentsHost;
  new AllExceptionsFilter().catch(exception, host);
  return res;
}

const prismaError = (code: string, message = 'prisma error') => new Prisma.PrismaClientKnownRequestError(message, { code, clientVersion: 'test' });

describe('AllExceptionsFilter', () => {
  it('turns a unique-rule conflict (two requests creating the same row) into 409 CONFLICT', () => {
    const res = run(prismaError('P2002'));
    expect(res.statusCode).toBe(HttpStatus.CONFLICT);
    expect(res.body).toMatchObject({ error: { code: ErrorCode.CONFLICT } });
    // still visible in monitoring, as a warning
    expect(captured).toHaveBeenCalledWith(expect.anything(), { level: 'warning' });
  });

  it('turns "unable to start a transaction in the given time" into 503 TRY_AGAIN with a retry hint', () => {
    const res = run(prismaError('P2028', 'Transaction API error: Unable to start a transaction in the given time.'));
    expect(res.statusCode).toBe(HttpStatus.SERVICE_UNAVAILABLE);
    expect(res.body).toMatchObject({ error: { code: ErrorCode.TRY_AGAIN } });
    expect(res.headers['Retry-After']).toBe('1');
    expect(captured).toHaveBeenCalledWith(expect.anything(), { level: 'warning' });
  });

  it('turns a connection-pool timeout into 503 TRY_AGAIN', () => {
    const res = run(prismaError('P2024', 'Timed out fetching a new connection from the connection pool.'));
    expect(res.statusCode).toBe(HttpStatus.SERVICE_UNAVAILABLE);
    expect(res.body).toMatchObject({ error: { code: ErrorCode.TRY_AGAIN } });
  });

  it('keeps a transaction that ran past its time limit as 500 (slow code, not "busy")', () => {
    const res = run(prismaError('P2028', 'Transaction API error: Transaction already closed: A query cannot be executed on an expired transaction.'));
    expect(res.statusCode).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(res.body).toMatchObject({ error: { code: ErrorCode.INTERNAL_ERROR } });
  });

  it('keeps other database errors as 500', () => {
    const res = run(prismaError('P2003'));
    expect(res.statusCode).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(res.body).toMatchObject({ error: { code: ErrorCode.INTERNAL_ERROR } });
  });

  it('keeps app errors as they are', () => {
    const res = run(new AppException(ErrorCode.ALREADY_ENROLLED, HttpStatus.CONFLICT, 'Already enrolled'));
    expect(res.statusCode).toBe(HttpStatus.CONFLICT);
    expect(res.body).toMatchObject({ error: { code: ErrorCode.ALREADY_ENROLLED } });
  });
});
