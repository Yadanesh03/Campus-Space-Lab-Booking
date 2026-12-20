import type { UserDto } from '@campusspace/shared';

declare global {
  namespace Express {
    interface Request {
      /** Set by `requireAuth`. */
      user?: UserDto;
    }
  }
}

export {};
