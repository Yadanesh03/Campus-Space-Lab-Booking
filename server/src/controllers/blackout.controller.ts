import type {
  BlackoutDto,
  BlackoutPreviewResponse,
  CreateBlackoutResponse,
  Paginated,
} from '@campusspace/shared';
import type { Request } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { currentUser } from '../middleware/auth';
import type { BlackoutBodyInput, BlackoutListQueryInput } from '../schemas/blackout.schema';
import * as blackouts from '../services/blackout.service';

type NoParams = Request['params'];

export const list = asyncHandler<NoParams, Paginated<BlackoutDto>, unknown, BlackoutListQueryInput>(
  async (req, res) => {
    res.json(await blackouts.listBlackouts(req.query));
  },
);

export const preview = asyncHandler<NoParams, BlackoutPreviewResponse, BlackoutBodyInput>(
  async (req, res) => {
    res.json({ affected: await blackouts.previewBlackout(req.body) });
  },
);

export const create = asyncHandler<NoParams, CreateBlackoutResponse, BlackoutBodyInput>(
  async (req, res) => {
    res.status(201).json(await blackouts.createBlackout(currentUser(req), req.body));
  },
);

export const remove = asyncHandler<{ id: string }>(async (req, res) => {
  await blackouts.deleteBlackout(req.params.id);
  res.status(204).end();
});
