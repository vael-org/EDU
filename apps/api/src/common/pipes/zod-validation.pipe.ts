import { HttpStatus, PipeTransform } from '@nestjs/common';
import { ErrorCode } from '@edu/shared';
import type { ZodType } from 'zod';
import { AppException } from '../app-exception';

export class ZodValidationPipe<T extends ZodType> implements PipeTransform {
  constructor(private readonly schema: T) {}

  transform(value: unknown) {
    const result = this.schema.safeParse(value ?? {});
    if (!result.success) {
      const fields = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
      throw new AppException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, 'Validation failed', { fields });
    }
    return result.data;
  }
}
