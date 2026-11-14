import { Body, Query } from '@nestjs/common';
import { ApiBody, ApiQuery } from '@nestjs/swagger';
import { z, type ZodObject, type ZodType } from 'zod';
import { ZodValidationPipe } from '../pipes/zod-validation.pipe';

/** JSON Schema for Swagger, describing what the client sends (pre-transform input). */
export function toOpenApiSchema(schema: ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any', target: 'draft-7' }) as Record<string, unknown>;
  delete json.$schema;
  return json;
}

/** Validates the request body with a Zod schema and documents it in Swagger. */
export function ZBody(schema: ZodType): ParameterDecorator {
  return (target, key, index) => {
    Body(new ZodValidationPipe(schema))(target, key, index);
    if (key !== undefined) {
      const descriptor = Object.getOwnPropertyDescriptor(target, key)!;
      ApiBody({ schema: toOpenApiSchema(schema) })(target, key, descriptor);
    }
  };
}

/** Validates the query string with a Zod object schema and documents each field. */
export function ZQuery(schema: ZodObject): ParameterDecorator {
  return (target, key, index) => {
    Query(new ZodValidationPipe(schema))(target, key, index);
    if (key !== undefined) {
      const descriptor = Object.getOwnPropertyDescriptor(target, key)!;
      const json = toOpenApiSchema(schema) as { properties?: Record<string, object>; required?: string[] };
      for (const [name, prop] of Object.entries(json.properties ?? {})) {
        ApiQuery({ name, required: json.required?.includes(name) ?? false, schema: prop })(target, key, descriptor);
      }
    }
  };
}
