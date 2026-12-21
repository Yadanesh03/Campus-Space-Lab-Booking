import type { Role } from '@campusspace/shared';

export interface NavItem {
  to: string;
  label: string;
  /** Roles that see the link; omit for every signed-in user. */
  roles?: readonly Role[];
  /** Match the path exactly (for "/"). */
  end?: boolean;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'Home', end: true },
  { to: '/rooms', label: 'Rooms', end: true },
  { to: '/availability', label: 'Find a free room' },
  { to: '/bookings', label: 'My bookings' },
  { to: '/admin/approvals', label: 'Approvals', roles: ['ADMIN'] },
  { to: '/admin/bookings', label: 'All bookings', roles: ['ADMIN'] },
  { to: '/admin/rooms', label: 'Manage rooms', roles: ['ADMIN'] },
  { to: '/admin/blackouts', label: 'Blackouts', roles: ['ADMIN'] },
];

export function visibleNavItems(items: readonly NavItem[], role: Role): NavItem[] {
  return items.filter((item) => !item.roles || item.roles.includes(role));
}
