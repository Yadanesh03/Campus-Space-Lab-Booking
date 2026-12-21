import {
  BOOKING_SLOT_MINUTES,
  type BookingDto,
  type CreateBlackoutRequest,
} from '@campusspace/shared';
import { useState, type FormEvent } from 'react';
import { Button } from '../../../components/ui/Button';
import { FormAlert } from '../../../components/ui/FormAlert';
import { SelectField } from '../../../components/ui/SelectField';
import { TextField } from '../../../components/ui/TextField';
import { hasErrors, splitServerErrors, type FieldErrors } from '../../../lib/formErrors';
import { BookingSummary } from '../../bookings/components';
import { campusToday, campusToUtcIso, timeSelectOptions } from '../../bookings/time';
import { useBuildings, useRooms } from '../../rooms/hooks';
import { useCreateBlackout, usePreviewBlackout } from './hooks';

type Scope = 'ROOM' | 'BUILDING';

interface Values {
  scope: Scope;
  roomId: string;
  building: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  reason: string;
}

const EMPTY: Values = {
  scope: 'ROOM',
  roomId: '',
  building: '',
  startDate: '',
  startTime: '',
  endDate: '',
  endTime: '',
  reason: '',
};

/** Server field paths; `start`/`end` errors show under the time selects. */
const FIELDS = ['roomId', 'building', 'start', 'end', 'reason'] as const;
type Field = (typeof FIELDS)[number];

function validate(values: Values): FieldErrors<Field> {
  return {
    roomId: values.scope === 'ROOM' && !values.roomId ? 'Choose a room' : undefined,
    building: values.scope === 'BUILDING' && !values.building ? 'Choose a building' : undefined,
    start: values.startDate && values.startTime ? undefined : 'Pick a start date and time',
    end: values.endDate && values.endTime ? undefined : 'Pick an end date and time',
    reason: values.reason.trim().length >= 3 ? undefined : 'Give a reason of at least 3 characters',
  };
}

function toRequest(values: Values, timezone: string): CreateBlackoutRequest | null {
  const start = campusToUtcIso(values.startDate, values.startTime, timezone);
  const end = campusToUtcIso(values.endDate, values.endTime, timezone);
  if (!start || !end) return null;
  const target =
    values.scope === 'ROOM' ? { roomId: values.roomId } : { building: values.building };
  return { ...target, start, end, reason: values.reason.trim() };
}

/**
 * Two steps: "Preview" asks the server which bookings would be cancelled, then "Confirm"
 * creates the blackout. Any edit after a preview discards it, so what is confirmed is
 * always what was previewed.
 */
export function BlackoutForm({ timezone }: { timezone: string }) {
  const [values, setValues] = useState<Values>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors<Field>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    request: CreateBlackoutRequest;
    affected: BookingDto[];
  } | null>(null);
  const rooms = useRooms({ page: 1, limit: 100, includeInactive: true });
  const buildings = useBuildings();
  const previewMutation = usePreviewBlackout();
  const create = useCreateBlackout();

  const set = (field: keyof Values, value: string) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors({});
    setFormError(null);
    setPreview(null);
  };

  const showServerErrors = (error: unknown) => {
    const server = splitServerErrors(error, FIELDS);
    setErrors(server.fieldErrors);
    setFormError(server.formError);
  };

  const handlePreview = (event: FormEvent) => {
    event.preventDefault();
    const clientErrors = validate(values);
    setErrors(clientErrors);
    setFormError(null);
    if (hasErrors(clientErrors)) return;
    const request = toRequest(values, timezone);
    if (!request) {
      setErrors({ start: 'Pick a valid date' });
      return;
    }
    previewMutation
      .mutateAsync(request)
      .then((affected) => setPreview({ request, affected }), showServerErrors);
  };

  const handleConfirm = () => {
    if (!preview) return;
    create.mutateAsync(preview.request).then(() => {
      setValues(EMPTY);
      setPreview(null);
    }, showServerErrors);
  };

  const today = campusToday(timezone);
  return (
    <form
      noValidate
      onSubmit={handlePreview}
      className="space-y-5 rounded-lg border border-slate-200 bg-white p-4"
    >
      <h2 className="text-lg font-semibold">New blackout</h2>
      <FormAlert message={formError} />

      <fieldset>
        <legend className="text-sm font-medium text-slate-700">Applies to</legend>
        <div className="mt-1 flex gap-4 text-sm">
          {(['ROOM', 'BUILDING'] as const).map((scope) => (
            <label key={scope} className="flex items-center gap-2">
              <input
                type="radio"
                name="scope"
                value={scope}
                checked={values.scope === scope}
                onChange={() => set('scope', scope)}
              />
              {scope === 'ROOM' ? 'One room' : 'A whole building'}
            </label>
          ))}
        </div>
      </fieldset>

      {values.scope === 'ROOM' ? (
        <SelectField
          label="Room"
          name="roomId"
          value={values.roomId}
          options={(rooms.data?.items ?? []).map((room) => ({
            value: room.id,
            label: `${room.name} (${room.building})${room.isActive ? '' : ' · inactive'}`,
          }))}
          error={errors.roomId}
          onChange={(value) => set('roomId', value)}
        />
      ) : (
        <SelectField
          label="Building"
          name="building"
          value={values.building}
          options={buildings.data ?? []}
          error={errors.building}
          onChange={(value) => set('building', value)}
        />
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid grid-cols-2 gap-2">
          <TextField
            label="Start date"
            name="startDate"
            type="date"
            min={today}
            value={values.startDate}
            onChange={(e) => set('startDate', e.target.value)}
          />
          <SelectField
            label="Start time"
            name="startTime"
            value={values.startTime}
            options={timeSelectOptions(BOOKING_SLOT_MINUTES, 'start')}
            error={errors.start}
            onChange={(value) => set('startTime', value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <TextField
            label="End date"
            name="endDate"
            type="date"
            min={values.startDate || today}
            value={values.endDate}
            onChange={(e) => set('endDate', e.target.value)}
          />
          <SelectField
            label="End time"
            name="endTime"
            value={values.endTime}
            options={timeSelectOptions(BOOKING_SLOT_MINUTES, 'end')}
            error={errors.end}
            onChange={(value) => set('endTime', value)}
          />
        </div>
      </div>
      <p className="text-xs text-slate-500">Times are in campus time ({timezone}).</p>

      <TextField
        label="Reason"
        name="reason"
        value={values.reason}
        maxLength={200}
        hint="Shown to people whose bookings are cancelled"
        onChange={(e) => set('reason', e.target.value)}
        error={errors.reason}
      />

      {!preview && (
        <Button type="submit" loading={previewMutation.isPending} loadingText="Checking…">
          Preview affected bookings
        </Button>
      )}

      {preview && (
        <section aria-label="Preview" className="space-y-3 rounded-md bg-amber-50 p-3">
          {preview.affected.length === 0 ? (
            <p className="text-sm text-slate-700">No bookings are affected.</p>
          ) : (
            <>
              <p className="text-sm font-medium text-amber-900">
                {preview.affected.length} booking{preview.affected.length === 1 ? '' : 's'} will be
                cancelled and the owners notified:
              </p>
              <ul className="max-h-72 divide-y divide-amber-100 overflow-y-auto">
                {preview.affected.map((booking) => (
                  <li key={booking.id} className="py-2">
                    <BookingSummary booking={booking} timezone={timezone} showUser />
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="flex gap-2">
            <Button
              variant="danger"
              loading={create.isPending}
              loadingText="Creating…"
              onClick={handleConfirm}
            >
              {preview.affected.length === 0
                ? 'Confirm blackout'
                : `Confirm and cancel ${preview.affected.length}`}
            </Button>
            <Button variant="secondary" onClick={() => setPreview(null)}>
              Back to editing
            </Button>
          </div>
        </section>
      )}
    </form>
  );
}
