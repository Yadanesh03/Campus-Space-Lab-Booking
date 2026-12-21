import { Roles } from '@campusspace/shared';
import { Router } from 'express';
import * as blackouts from '../controllers/blackout.controller';
import { requireAuth, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { BlackoutBody, BlackoutListQuery } from '../schemas/blackout.schema';
import { IdParams } from '../schemas/common.schema';

export const blackoutRouter = Router();

blackoutRouter.use(requireAuth, requireRole(Roles.ADMIN));

blackoutRouter.get('/', validate({ query: BlackoutListQuery }), blackouts.list);
// Same body as create; returns the bookings that confirming would cancel.
blackoutRouter.post('/preview', validate({ body: BlackoutBody }), blackouts.preview);
blackoutRouter.post('/', validate({ body: BlackoutBody }), blackouts.create);
blackoutRouter.delete('/:id', validate({ params: IdParams }), blackouts.remove);
