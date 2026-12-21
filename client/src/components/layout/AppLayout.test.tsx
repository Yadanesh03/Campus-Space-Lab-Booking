import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { makeUser, mockApi, sessionRoutes } from '../../test/mockApi';
import { renderRoute } from '../../test/renderWithProviders';

describe('AppLayout menu on small screens', () => {
  it('opens and closes the menu, and closes it after navigating', async () => {
    mockApi({ get: sessionRoutes(makeUser({ role: 'ADMIN' })) });
    const { router } = renderRoute('/');
    const user = userEvent.setup();

    const toggle = await screen.findByRole('button', { name: 'Menu' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    const menu = document.getElementById(toggle.getAttribute('aria-controls')!)!;
    expect(menu).toHaveClass('hidden');

    await user.click(toggle);
    expect(screen.getByRole('button', { name: 'Close menu' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(menu).toHaveClass('flex');

    const nav = within(menu).getByRole('navigation', { name: 'Main' });
    await user.click(within(nav).getByRole('link', { name: 'Blackouts' }));
    expect(router.state.location.pathname).toBe('/admin/blackouts');
    expect(screen.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false');
  });
});
