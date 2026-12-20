import {
  ROOM_FEATURES,
  ROOM_TYPES,
  type CreateRoomRequest,
  type RoomDto,
  type RoomFeature,
  type RoomType,
} from '@campusspace/shared';
import { useId, useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { FormAlert } from '../../components/ui/FormAlert';
import { TextField } from '../../components/ui/TextField';
import { hasErrors, splitServerErrors, type FieldErrors } from '../../lib/formErrors';
import { useBuildings } from '../rooms/hooks';
import { FEATURE_LABELS, ROOM_TYPE_LABELS } from '../rooms/labels';

interface RoomFormValues {
  name: string;
  type: RoomType;
  building: string;
  capacity: string;
  features: RoomFeature[];
  /** One item per line. */
  equipment: string;
}

const FIELDS = ['name', 'type', 'building', 'capacity', 'features', 'equipment'] as const;
type Field = (typeof FIELDS)[number];

function toValues(room?: RoomDto): RoomFormValues {
  return {
    name: room?.name ?? '',
    type: room?.type ?? 'ROOM',
    building: room?.building ?? '',
    capacity: room ? String(room.capacity) : '',
    features: room?.features ?? [],
    equipment: room?.equipment.join('\n') ?? '',
  };
}

function validate(values: RoomFormValues): FieldErrors<Field> {
  const capacity = Number(values.capacity);
  return {
    name: values.name.trim() ? undefined : 'Name is required',
    building: values.building.trim() ? undefined : 'Building is required',
    capacity:
      values.capacity.trim() && Number.isInteger(capacity) && capacity >= 1 && capacity <= 1000
        ? undefined
        : 'Capacity must be a whole number from 1 to 1000',
  };
}

function toRequest(values: RoomFormValues): CreateRoomRequest {
  return {
    name: values.name.trim(),
    type: values.type,
    building: values.building.trim(),
    capacity: Number(values.capacity),
    features: values.features,
    // Only labs carry equipment; switching a lab to a room clears it.
    equipment:
      values.type === 'LAB'
        ? values.equipment
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean)
        : [],
  };
}

/** Create/edit form. `onSubmit` should reject with the API error so it can be shown inline. */
export function RoomForm({
  room,
  submitLabel,
  submitting,
  onSubmit,
}: {
  room?: RoomDto;
  submitLabel: string;
  submitting: boolean;
  onSubmit: (body: CreateRoomRequest) => Promise<unknown>;
}) {
  const [values, setValues] = useState<RoomFormValues>(() => toValues(room));
  const [errors, setErrors] = useState<FieldErrors<Field>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const buildings = useBuildings();
  const buildingListId = useId();
  const equipmentId = useId();

  const set = <K extends keyof RoomFormValues>(field: K, value: RoomFormValues[K]) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const clientErrors = validate(values);
    setErrors(clientErrors);
    if (hasErrors(clientErrors)) return;

    onSubmit(toRequest(values)).catch((error: unknown) => {
      const server = splitServerErrors(error, FIELDS);
      setErrors(server.fieldErrors);
      setFormError(server.formError);
    });
  };

  return (
    <form noValidate onSubmit={handleSubmit} className="max-w-xl space-y-5">
      <FormAlert message={formError} />

      <TextField
        label="Name"
        name="name"
        value={values.name}
        onChange={(e) => set('name', e.target.value)}
        error={errors.name}
      />

      <fieldset aria-describedby={errors.type ? 'room-type-error' : undefined}>
        <legend className="text-sm font-medium text-slate-700">Type</legend>
        <div className="mt-2 flex gap-4">
          {ROOM_TYPES.map((type) => (
            <label key={type} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="type"
                value={type}
                checked={values.type === type}
                onChange={() => set('type', type)}
              />
              {ROOM_TYPE_LABELS[type]}
            </label>
          ))}
        </div>
        {errors.type && (
          <p id="room-type-error" className="mt-1 text-sm text-red-600">
            {errors.type}
          </p>
        )}
      </fieldset>

      <TextField
        label="Building"
        name="building"
        list={buildingListId}
        value={values.building}
        onChange={(e) => set('building', e.target.value)}
        error={errors.building}
      />
      <datalist id={buildingListId}>
        {buildings.data?.map((building) => (
          <option key={building} value={building} />
        ))}
      </datalist>

      <TextField
        label="Capacity"
        name="capacity"
        type="number"
        min={1}
        max={1000}
        inputMode="numeric"
        value={values.capacity}
        onChange={(e) => set('capacity', e.target.value)}
        error={errors.capacity}
      />

      <fieldset aria-describedby={errors.features ? 'room-features-error' : undefined}>
        <legend className="text-sm font-medium text-slate-700">Features</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {ROOM_FEATURES.map((feature) => (
            <label key={feature} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 rounded border-slate-300"
                checked={values.features.includes(feature)}
                onChange={() =>
                  set(
                    'features',
                    values.features.includes(feature)
                      ? values.features.filter((f) => f !== feature)
                      : [...values.features, feature],
                  )
                }
              />
              {FEATURE_LABELS[feature]}
            </label>
          ))}
        </div>
        {errors.features && (
          <p id="room-features-error" className="mt-1 text-sm text-red-600">
            {errors.features}
          </p>
        )}
      </fieldset>

      {values.type === 'LAB' && (
        <div>
          <label htmlFor={equipmentId} className="block text-sm font-medium text-slate-700">
            Equipment
          </label>
          <textarea
            id={equipmentId}
            name="equipment"
            rows={4}
            aria-invalid={errors.equipment ? true : undefined}
            aria-describedby={`${equipmentId}-help`}
            className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            value={values.equipment}
            onChange={(e) => set('equipment', e.target.value)}
          />
          <p
            id={`${equipmentId}-help`}
            className={`mt-1 text-sm ${errors.equipment ? 'text-red-600' : 'text-xs text-slate-500'}`}
          >
            {errors.equipment ?? 'One item per line.'}
          </p>
        </div>
      )}

      <Button type="submit" loading={submitting} loadingText="Saving…">
        {submitLabel}
      </Button>
    </form>
  );
}
