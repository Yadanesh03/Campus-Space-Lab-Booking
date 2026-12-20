import type { FieldErrors } from '../../lib/formErrors';

/**
 * Quick client-side checks for instant feedback. The server re-validates everything and
 * remains the source of truth; its field errors replace these after submit.
 */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface LoginValues {
  email: string;
  password: string;
}

export interface RegisterValues {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export const LOGIN_FIELDS = ['email', 'password'] as const;
export const REGISTER_FIELDS = ['name', 'email', 'password', 'confirmPassword'] as const;

function checkEmail(email: string): string | undefined {
  if (!email.trim()) return 'Email is required';
  if (!EMAIL_PATTERN.test(email.trim())) return 'Enter a valid email address';
  return undefined;
}

export function validateLogin(values: LoginValues): FieldErrors<keyof LoginValues> {
  return {
    email: checkEmail(values.email),
    password: values.password ? undefined : 'Password is required',
  };
}

export function validateRegister(values: RegisterValues): FieldErrors<keyof RegisterValues> {
  return {
    name: values.name.trim().length >= 2 ? undefined : 'Name must be at least 2 characters',
    email: checkEmail(values.email),
    password: values.password.length >= 8 ? undefined : 'Password must be at least 8 characters',
    confirmPassword:
      values.confirmPassword === values.password ? undefined : 'Passwords do not match',
  };
}
