import type { Role, UserDto } from '@campusspace/shared';
import { useId, useState } from 'react';
import { NavLink, Outlet } from 'react-router';
import { useCurrentUser, useLogout } from '../../features/auth/hooks';
import { NotificationBell } from '../../features/notifications/NotificationBell';
import { Button } from '../ui/Button';
import { NAV_ITEMS, visibleNavItems } from './navItems';

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-3 py-2 text-sm font-medium ${
    isActive
      ? 'bg-indigo-50 text-indigo-700'
      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
  }`;

const roleLabels: Record<Role, string> = {
  STUDENT: 'Student',
  FACULTY: 'Faculty',
  ADMIN: 'Admin',
};

function UserMenu({ user }: { user: UserDto }) {
  const logout = useLogout();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <NotificationBell />
      <span className="text-sm text-slate-700">
        {user.name}{' '}
        <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
          {roleLabels[user.role]}
        </span>
      </span>
      <Button
        variant="secondary"
        className="px-3 py-1.5"
        loading={logout.isPending}
        loadingText="Signing out…"
        onClick={() => logout.mutate()}
      >
        Sign out
      </Button>
    </div>
  );
}

export function AppLayout() {
  const { data: user } = useCurrentUser();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const close = () => setMenuOpen(false);

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:rounded focus:bg-white focus:px-3 focus:py-2 focus:shadow"
      >
        Skip to content
      </a>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <NavLink to="/" className="text-lg font-semibold text-indigo-700" onClick={close}>
            CampusSpace
          </NavLink>
          {/* Small screens: the menu folds behind this button. */}
          <button
            type="button"
            className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-700 ring-1 ring-inset ring-slate-300 lg:hidden"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? 'Close menu' : 'Menu'}
          </button>
          <div
            id={menuId}
            className={`${menuOpen ? 'flex' : 'hidden'} w-full flex-col gap-3 lg:flex lg:w-auto lg:flex-1 lg:flex-row lg:items-center lg:justify-between`}
          >
            {user && (
              <nav aria-label="Main" className="flex flex-col gap-1 lg:flex-row lg:flex-wrap">
                {visibleNavItems(NAV_ITEMS, user.role).map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={navLinkClass}
                    onClick={close}
                  >
                    {item.label}
                  </NavLink>
                ))}
              </nav>
            )}
            {user ? (
              <UserMenu user={user} />
            ) : (
              user === null && (
                <div className="flex gap-1 lg:ml-auto">
                  <NavLink to="/login" className={navLinkClass} onClick={close}>
                    Sign in
                  </NavLink>
                  <NavLink to="/register" className={navLinkClass} onClick={close}>
                    Register
                  </NavLink>
                </div>
              )
            )}
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <Outlet />
      </main>
      <footer className="border-t border-slate-200 py-4 text-center text-xs text-slate-500">
        CampusSpace — room &amp; lab booking
      </footer>
    </div>
  );
}
