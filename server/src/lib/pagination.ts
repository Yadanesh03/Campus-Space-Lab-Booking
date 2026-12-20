import type { Paginated } from '@campusspace/shared';
import type { Model, QueryFilter, SortOrder, Types } from 'mongoose';

export interface PageRequest {
  page: number;
  limit: number;
}

/**
 * Runs the page query and the count in parallel and maps lean documents to DTOs.
 * `_id` is appended to the sort as a unique tiebreaker so pages never overlap.
 */
export async function paginate<TDoc, TDto>(
  model: Model<TDoc>,
  filter: QueryFilter<TDoc>,
  { page, limit }: PageRequest,
  sort: Record<string, SortOrder>,
  toDto: (doc: TDoc & { _id: Types.ObjectId }) => TDto,
): Promise<Paginated<TDto>> {
  const [docs, total] = await Promise.all([
    model
      .find(filter)
      .sort({ ...sort, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean<(TDoc & { _id: Types.ObjectId })[]>(),
    model.countDocuments(filter),
  ]);

  return {
    items: docs.map(toDto),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}
