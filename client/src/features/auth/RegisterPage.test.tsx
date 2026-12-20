import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../lib/api';
import { makeUser, mockApi, sessionRoutes } from '../../test/mockApi';
import { renderRoute } from '../../test/renderWithProviders';

async function fillForm(values: {
  name: string;
  email: string;
  password: string;
  confirm: string;
}) {
  await userEvent.type(await screen.findByLabelText('Full name'), values.name);
  await userEvent.type(screen.getByLabelText('Email'), values.email);
  await userEvent.type(screen.getByLabelText('Password'), values.password);
  await userEvent.type(screen.getByLabelText('Confirm password'), values.confirm);
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
}

const valid = {
  name: 'Riya Sharma',
  email: 'riya@campus.test',
  password: 'secret123',
  confirm: 'secret123',
};

describe('RegisterPage', () => {
  it('catches mismatched passwords on the client', async () => {
    const { post } = mockApi({ get: sessionRoutes(null) });
    renderRoute('/register');

    await fillForm({ ...valid, confirm: 'secret124' });

    expect(screen.getByLabelText('Confirm password')).toHaveAccessibleDescription(
      'Passwords do not match',
    );
    expect(post).not.toHaveBeenCalled();
  });

  it('shows a taken email next to the email field', async () => {
    mockApi({
      get: sessionRoutes(null),
      post: {
        '/auth/register': () => {
          throw new ApiError(409, 'EMAIL_TAKEN', 'An account with this email already exists', [
            {
              path: 'email',
              message: 'An account with this email already exists',
              location: 'body',
            },
          ]);
        },
      },
    });
    renderRoute('/register');

    await fillForm(valid);

    expect(
      await screen.findByText('An account with this email already exists'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInvalid();
    expect(screen.getByLabelText('Password')).toBeValid();
  });

  it('shows server password rules inline, replacing the hint', async () => {
    mockApi({
      get: sessionRoutes(null),
      post: {
        '/auth/register': () => {
          throw new ApiError(400, 'VALIDATION_ERROR', 'Request validation failed', [
            {
              path: 'password',
              message: 'Password must contain at least one letter and one number',
              location: 'body',
            },
          ]);
        },
      },
    });
    renderRoute('/register');

    await fillForm({ ...valid, password: 'onlyletters', confirm: 'onlyletters' });

    expect(await screen.findByLabelText('Password')).toHaveAccessibleDescription(
      'Password must contain at least one letter and one number',
    );
  });

  it('registers without sending the confirmation field and signs the user in', async () => {
    const { post } = mockApi({
      get: sessionRoutes(null),
      post: { '/auth/register': () => ({ user: makeUser({ name: 'Riya Sharma' }) }) },
    });
    renderRoute('/register');

    await fillForm(valid);

    expect(
      await screen.findByRole('heading', { name: 'Welcome, Riya Sharma' }),
    ).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith('/auth/register', {
      name: 'Riya Sharma',
      email: 'riya@campus.test',
      password: 'secret123',
    });
  });
});
