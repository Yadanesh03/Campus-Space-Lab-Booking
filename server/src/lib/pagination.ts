import type { Paginated } from '@campusspace/shared';
import type { Model, PopulateOptions, QueryFilter, SortOrder, Types } from 'mongoose';

export interface PageRequest {
  page: number;
  limit: number;
}

export interface PageOptions {
  sort: Record<string, SortOrder>;
  populate?: PopulateOptions[];
}

/**
 * Runs the page query and the count in parallel and maps lean documents to DTOs.
 * `_id` is appended to the sort as a unique tiebreaker so pages never overlap.
 * `TLean` describes the lean document after population (defaults to the raw document).
 */
export async function paginate<TDoc, TDto, TLean = TDoc & { _id: Types.ObjectId }>(
  model: Model<TDoc>,
  filter: QueryFilter<TDoc>,
  { page, limit }: PageRequest,
  { sort, populate = [] }: PageOptions,
  toDto: (doc: TLean) => TDto,
): Promise<Paginated<TDto>> {
  const [docs, total] = await Promise.all([
    model
      .find(filter)
      .sort({ ...sort, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(populate)
      .lean<TLean[]>(),
    model.countDocuments(filter),
  ]);

  return {
    items: docs.map(toDto),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}
