import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../lib/api';
import { makeUser, mockApi, sessionRoutes } from '../../test/mockApi';
import { renderRoute } from '../../test/renderWithProviders';

const user = makeUser();

async function fillAndSubmit(email: string, password: string) {
  await userEvent.type(await screen.findByLabelText('Email'), email);
  await userEvent.type(screen.getByLabelText('Password'), password);
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('LoginPage', () => {
  it('checks required fields on the client before calling the API', async () => {
    const { post } = mockApi({ get: sessionRoutes(null) });
    renderRoute('/login');

    await userEvent.click(await screen.findByRole('button', { name: 'Sign in' }));

    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Email is required');
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription('Password is required');
    expect(screen.getByLabelText('Email')).toBeInvalid();
    expect(post).not.toHaveBeenCalled();
  });

  it('clears a field error as soon as the user edits that field', async () => {
    mockApi({ get: sessionRoutes(null) });
    renderRoute('/login');
    await userEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    await userEvent.type(screen.getByLabelText('Email'), 'a');
    expect(screen.getByLabelText('Email')).not.toHaveAccessibleDescription();
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription('Password is required');
  });

  it('shows wrong credentials as a form-level alert', async () => {
    mockApi({
      get: sessionRoutes(null),
      post: {
        '/auth/login': () => {
          throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
        },
      },
    });
    renderRoute('/login');

    await fillAndSubmit('sara@campus.test', 'wrongpass1');

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(screen.getByLabelText('Email')).toBeValid();
  });

  it('shows server field errors next to the matching input', async () => {
    mockApi({
      get: sessionRoutes(null),
      post: {
        '/auth/login': () => {
          throw new ApiError(400, 'VALIDATION_ERROR', 'Request validation failed', [
            { path: 'email', message: 'Enter a valid email address', location: 'body' },
          ]);
        },
      },
    });
    renderRoute('/login');

    await fillAndSubmit('sara@campus.local', 'whatever1');

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription(
      'Enter a valid email address',
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('signs in, then lands on the page that required authentication', async () => {
    const { post } = mockApi({
      get: sessionRoutes(null),
      post: { '/auth/login': () => ({ user }) },
    });
    const { router } = renderRoute('/');

    // Anonymous visit to a protected page redirects to the login form…
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');

    await fillAndSubmit('student@campus.test', 'Campus123');

    // …and a successful login returns there.
    expect(
      await screen.findByRole('heading', { name: 'Welcome, Sara Student' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    expect(post).toHaveBeenCalledWith('/auth/login', {
      email: 'student@campus.test',
      password: 'Campus123',
    });
  });

  it('sends signed-in users away from the login page', async () => {
    mockApi({ get: sessionRoutes(user) });
    const { router } = renderRoute('/login');
    expect(await screen.findByRole('heading', { name: /welcome, sara/i })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });
});
