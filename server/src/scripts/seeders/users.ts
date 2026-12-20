import { Roles, type Role } from '@campusspace/shared';
import bcrypt from 'bcrypt';
import { config } from '../../config/env';
import { User } from '../../models/user.model';
import type { Seeder } from './index';

/** Demo accounts (documented in the README). Never seed these into a real deployment. */
export const DEMO_PASSWORD = 'Campus123';

export const DEMO_USERS: { name: string; email: string; role: Role }[] = [
  { name: 'Asha Admin', email: 'admin@campus.test', role: Roles.ADMIN },
  { name: 'Farhan Faculty', email: 'faculty@campus.test', role: Roles.FACULTY },
  { name: 'Sara Student', email: 'student@campus.test', role: Roles.STUDENT },
  { name: 'Sam Student', email: 'student2@campus.test', role: Roles.STUDENT },
];

export const usersSeeder: Seeder = {
  name: 'users',
  run: async () => {
    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, config.BCRYPT_ROUNDS);
    const created = await User.insertMany(DEMO_USERS.map((user) => ({ ...user, passwordHash })));
    return created.length;
  },
};
