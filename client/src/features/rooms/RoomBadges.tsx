import type { RoomDto, RoomFeature } from '@campusspace/shared';
import { FEATURE_LABELS, ROOM_TYPE_LABELS } from './labels';

export function RoomTypeBadge({ type }: { type: RoomDto['type'] }) {
  const style = type === 'LAB' ? 'bg-amber-100 text-amber-800' : 'bg-sky-100 text-sky-800';
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${style}`}>
      {ROOM_TYPE_LABELS[type]}
    </span>
  );
}

export function InactiveBadge() {
  return (
    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700">
      Inactive
    </span>
  );
}

export function FeatureList({ features }: { features: RoomFeature[] }) {
  if (features.length === 0) return null;
  return (
    <ul aria-label="Features" className="flex flex-wrap gap-1">
      {features.map((feature) => (
        <li key={feature} className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
          {FEATURE_LABELS[feature]}
        </li>
      ))}
    </ul>
  );
}
