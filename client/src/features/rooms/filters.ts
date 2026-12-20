import {
  ROOM_FEATURES,
  ROOM_TYPES,
  type RoomFeature,
  type RoomListQuery,
  type RoomType,
} from '@campusspace/shared';

export const ROOMS_PAGE_SIZE = 12;

export interface RoomFilters {
  q: string;
  type: RoomType | '';
  building: string;
  minCapacity: string;
  features: RoomFeature[];
}

export const EMPTY_FILTERS: RoomFilters = {
  q: '',
  type: '',
  building: '',
  minCapacity: '',
  features: [],
};

const isRoomType = (value: string): value is RoomType => (ROOM_TYPES as string[]).includes(value);
const isFeature = (value: string): value is RoomFeature =>
  (ROOM_FEATURES as readonly string[]).includes(value);

/** Reads filters from the URL, ignoring values the API would reject. */
export function filtersFromSearchParams(params: URLSearchParams): RoomFilters {
  const type = params.get('type') ?? '';
  const minCapacity = params.get('minCapacity') ?? '';
  return {
    q: params.get('q') ?? '',
    type: isRoomType(type) ? type : '',
    building: params.get('building') ?? '',
    minCapacity: /^\d+$/.test(minCapacity) ? minCapacity : '',
    features: params.getAll('features').filter(isFeature),
  };
}

export function pageFromSearchParams(params: URLSearchParams): number {
  const page = Number(params.get('page'));
  return Number.isInteger(page) && page > 0 ? page : 1;
}

export function toSearchParams(filters: RoomFilters, page = 1): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.q.trim()) params.set('q', filters.q.trim());
  if (filters.type) params.set('type', filters.type);
  if (filters.building) params.set('building', filters.building);
  if (filters.minCapacity) params.set('minCapacity', filters.minCapacity);
  for (const feature of filters.features) params.append('features', feature);
  if (page > 1) params.set('page', String(page));
  return params;
}

export function toRoomListQuery(filters: RoomFilters, page: number): RoomListQuery {
  return {
    page,
    limit: ROOMS_PAGE_SIZE,
    ...(filters.q.trim() && { q: filters.q.trim() }),
    ...(filters.type && { type: filters.type }),
    ...(filters.building && { building: filters.building }),
    ...(filters.minCapacity && { minCapacity: Number(filters.minCapacity) }),
    ...(filters.features.length > 0 && { features: filters.features }),
  };
}
