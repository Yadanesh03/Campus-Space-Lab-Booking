import { describe, expect, it } from 'vitest';
import { visibleNavItems, type NavItem } from '../../components/layout/navItems';
import { hasErrors } from '../../lib/formErrors';
import { validateLogin, validateRegister } from './validation';

describe('client-side form checks', () => {
  it('accepts a complete login', () => {
    expect(hasErrors(validateLogin({ email: 'a@b.co', password: 'x' }))).toBe(false);
  });

  it('flags a malformed email and missing password', () => {
    expect(validateLogin({ email: 'nope', password: '' })).toEqual({
      email: 'Enter a valid email address',
      password: 'Password is required',
    });
  });

  it('checks every registration field', () => {
    expect(
      validateRegister({ name: ' a ', email: '', password: 'short', confirmPassword: 'other' }),
    ).toEqual({
      name: 'Name must be at least 2 characters',
      email: 'Email is required',
      password: 'Password must be at least 8 characters',
      confirmPassword: 'Passwords do not match',
    });
  });
});

describe('visibleNavItems', () => {
  const items: NavItem[] = [
    { to: '/', label: 'Home' },
    { to: '/approvals', label: 'Approvals', roles: ['ADMIN'] },
    { to: '/teach', label: 'Teaching', roles: ['FACULTY', 'ADMIN'] },
  ];

  it('shows unrestricted items to everyone and restricted ones only to their roles', () => {
    const labels = (role: 'STUDENT' | 'FACULTY' | 'ADMIN') =>
      visibleNavItems(items, role).map((item) => item.label);
    expect(labels('STUDENT')).toEqual(['Home']);
    expect(labels('FACULTY')).toEqual(['Home', 'Teaching']);
    expect(labels('ADMIN')).toEqual(['Home', 'Approvals', 'Teaching']);
  });
});
