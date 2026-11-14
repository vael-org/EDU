import { HttpException, HttpStatus } from '@nestjs/common';
import { ErrorCode } from '@edu/shared';

/** Every expected error leaves the API as { error: { code, message, details? } }. */
export class AppException extends HttpException {
  constructor(
    readonly code: ErrorCode,
    status: HttpStatus,
    message?: string,
    readonly details?: unknown,
  ) {
    super({ code, message: message ?? code, details }, status);
  }

  static unauthenticated(message = 'Authentication required') {
    return new AppException(ErrorCode.UNAUTHENTICATED, HttpStatus.UNAUTHORIZED, message);
  }
  static forbidden(message = 'Forbidden') {
    return new AppException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN, message);
  }
  static notFound(what = 'Resource') {
    return new AppException(ErrorCode.NOT_FOUND, HttpStatus.NOT_FOUND, `${what} not found`);
  }
}
