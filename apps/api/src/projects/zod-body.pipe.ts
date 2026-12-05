import { BadRequestException, type PipeTransform } from '@nestjs/common';
import type { z } from 'zod';

/** Validates a request body with a zod schema and returns 400 with the issue paths when it fails. */
export class ZodBodyPipe<T> implements PipeTransform<unknown, T> {
  private readonly schema: z.ZodType<T>;

  constructor(schema: z.ZodType<T>) {
    this.schema = schema;
  }

  transform(value: unknown): T {
    let result: ReturnType<z.ZodType<T>['safeParse']>;
    try {
      result = this.schema.safeParse(value);
    } catch {
      throw new BadRequestException({
        message: 'The request body is not valid.',
        issues: ['body: It is nested too deep.'],
      });
    }
    if (result.success) return result.data;
    throw new BadRequestException({
      message: 'The request body is not valid.',
      issues: result.error.issues.map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`),
    });
  }
}
