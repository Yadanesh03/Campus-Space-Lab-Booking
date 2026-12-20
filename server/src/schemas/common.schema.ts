import mongoose from 'mongoose';
import { z } from 'zod';

export const MAX_PAGE_SIZE = 100;

export const objectId = z
  .string()
  .refine((value) => mongoose.isValidObjectId(value) && /^[a-f\d]{24}$/i.test(value), {
    message: 'Must be a valid id',
  });

export const IdParams = z.object({ id: objectId });

/** `page`/`limit` for every list endpoint. */
export const PaginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(20),
});

/** Accepts `?x=a,b` and `?x=a&x=b`; empty entries are dropped. */
export function listParam<T extends z.ZodType>(item: T) {
  return z.preprocess((value: unknown): unknown => {
    if (value === undefined) return value;
    const entries: unknown[] = Array.isArray(value) ? (value as unknown[]) : [value];
    return entries.flatMap((entry): unknown[] =>
      typeof entry === 'string'
        ? entry
            .split(',')
            .map((part) => part.trim())
            .filter((part) => part !== '')
        : [entry],
    );
  }, z.array(item));
}

/** Query-string boolean: only the literal strings "true" and "false" are accepted. */
export const queryBoolean = z.enum(['true', 'false']).transform((value) => value === 'true');
