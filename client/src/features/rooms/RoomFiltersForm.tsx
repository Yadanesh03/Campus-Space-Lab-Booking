import { ROOM_FEATURES, ROOM_TYPES, type RoomFeature, type RoomType } from '@campusspace/shared';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '../../components/ui/Button';
import { EMPTY_FILTERS, type RoomFilters } from './filters';
import { useBuildings } from './hooks';
import { FEATURE_LABELS, ROOM_TYPE_LABELS } from './labels';

const inputClass =
  'mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200';

/**
 * Edits a draft locally; the URL (and the query) only change on Apply or Reset.
 * `children` renders extra fields above the filters (the availability search puts its
 * date and times there) inside the same form.
 */
export function RoomFiltersForm({
  value,
  onApply,
  children,
  label = 'Filter rooms',
  submitLabel = 'Apply filters',
}: {
  value: RoomFilters;
  onApply: (filters: RoomFilters) => void;
  children?: ReactNode;
  label?: string;
  submitLabel?: string;
}) {
  const [draft, setDraft] = useState<RoomFilters>(value);
  const buildings = useBuildings();

  const toggleFeature = (feature: RoomFeature) =>
    setDraft((prev) => ({
      ...prev,
      features: prev.features.includes(feature)
        ? prev.features.filter((f) => f !== feature)
        : [...prev.features, feature],
    }));

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    onApply(draft);
  };

  return (
    <form
      onSubmit={onSubmit}
      aria-label={label}
      className="space-y-4 rounded-lg border border-slate-200 bg-white p-4"
    >
      {children}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block text-sm font-medium text-slate-700">
          Search by name
          <input
            type="search"
            className={inputClass}
            value={draft.q}
            onChange={(e) => setDraft({ ...draft, q: e.target.value })}
          />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Type
          <select
            className={inputClass}
            value={draft.type}
            onChange={(e) => setDraft({ ...draft, type: e.target.value as RoomType | '' })}
          >
            <option value="">Any type</option>
            {ROOM_TYPES.map((type) => (
              <option key={type} value={type}>
                {ROOM_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Building
          <select
            className={inputClass}
            value={draft.building}
            onChange={(e) => setDraft({ ...draft, building: e.target.value })}
          >
            <option value="">Any building</option>
            {buildings.data?.map((building) => (
              <option key={building} value={building}>
                {building}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Minimum capacity
          <input
            type="number"
            min={1}
            max={1000}
            inputMode="numeric"
            className={inputClass}
            value={draft.minCapacity}
            onChange={(e) => setDraft({ ...draft, minCapacity: e.target.value })}
          />
        </label>
      </div>

      <fieldset>
        <legend className="text-sm font-medium text-slate-700">Must have</legend>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
          {ROOM_FEATURES.map((feature) => (
            <label key={feature} className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                className="size-4 rounded border-slate-300"
                checked={draft.features.includes(feature)}
                onChange={() => toggleFeature(feature)}
              />
              {FEATURE_LABELS[feature]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex gap-2">
        <Button type="submit">{submitLabel}</Button>
        <Button
          variant="secondary"
          onClick={() => {
            setDraft(EMPTY_FILTERS);
            onApply(EMPTY_FILTERS);
          }}
        >
          Reset
        </Button>
      </div>
    </form>
  );
}
