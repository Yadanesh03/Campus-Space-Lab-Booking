import { normalizeError } from './api';

export type FieldErrors<K extends string> = Partial<Record<K, string>>;

/**
 * Splits a failed request into errors for known form fields and one form-level message.
 * When the server returns field details, those are shown inline and the form-level
 * message is suppressed (it would only repeat "validation failed").
 */
export function splitServerErrors<K extends string>(
  error: unknown,
  fields: readonly K[],
): { fieldErrors: FieldErrors<K>; formError: string | null } {
  const apiError = normalizeError(error);
  const fieldErrors: FieldErrors<K> = {};
  for (const field of fields) {
    const message = apiError.fieldErrors[field];
    if (message) fieldErrors[field] = message;
  }
  const hasFieldErrors = Object.keys(fieldErrors).length > 0;
  return { fieldErrors, formError: hasFieldErrors ? null : apiError.message };
}

export function hasErrors(errors: Partial<Record<string, string>>): boolean {
  return Object.values(errors).some(Boolean);
}
