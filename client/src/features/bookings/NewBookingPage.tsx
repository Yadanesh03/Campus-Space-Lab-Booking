import type { BookingPolicyResponse, RoomDto } from '@campusspace/shared';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Button } from '../../components/ui/Button';
import { FormAlert } from '../../components/ui/FormAlert';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { SelectField } from '../../components/ui/SelectField';
import { TextField } from '../../components/ui/TextField';
import { normalizeError } from '../../lib/api';
import { hasErrors, splitServerErrors, type FieldErrors } from '../../lib/formErrors';
import { whenFromSearchParams, type When } from '../rooms/availability';
import { useRoom } from '../rooms/hooks';
import { RoomTypeBadge } from '../rooms/RoomBadges';
import { useBookingPolicy, useCreateBooking } from './hooks';
import { campusToday, campusToUtcIso, timeSelectOptions } from './time';

const FIELDS = ['date', 'start', 'end', 'purpose'] as const;
type Field = (typeof FIELDS)[number];

interface Values {
  date: string;
  start: string;
  end: string;
  purpose: string;
}

function minutesOf(time: string): number {
  const [h = 0, m = 0] = time.split(':').map(Number);
  return h * 60 + m;
}

/** Quick checks for obvious mistakes; the server applies every rule. */
function validate(values: Values, policy: BookingPolicyResponse): FieldErrors<Field> {
  const duration = minutesOf(values.end) - minutesOf(values.start);
  return {
    date: values.date ? undefined : 'Pick a date',
    start: values.start ? undefined : 'Pick a start time',
    end: !values.end
      ? 'Pick an end time'
      : duration <= 0
        ? 'End time must be after the start time'
        : duration > policy.maxDurationMinutes
          ? `A booking can last at most ${policy.maxDurationMinutes / 60} hours`
          : undefined,
    purpose:
      values.purpose.trim().length >= 3 ? undefined : 'Purpose must be at least 3 characters',
  };
}

function PolicyHints({ policy, room }: { policy: BookingPolicyResponse; room: RoomDto }) {
  const needsApproval = policy.approvalRequiredFor.includes(room.type);
  return (
    <ul className="list-inside list-disc space-y-1 rounded-md bg-slate-50 p-3 text-sm text-slate-600">
      <li>
        Times are in campus time ({policy.timezone}), in {policy.slotMinutes}-minute steps.
      </li>
      <li>Up to {policy.maxDurationMinutes / 60} hours per booking.</li>
      {policy.maxHoursPerDay !== null && (
        <li>You can book up to {policy.maxHoursPerDay} hours per day in total.</li>
      )}
      {policy.maxAdvanceDays !== null && (
        <li>You can book up to {policy.maxAdvanceDays} days ahead.</li>
      )}
      {needsApproval && (
        <li className="font-medium text-amber-800">
          Lab bookings need admin approval; the slot is held for you meanwhile.
        </li>
      )}
    </ul>
  );
}

function BookingForm({
  room,
  policy,
  initial,
}: {
  room: RoomDto;
  policy: BookingPolicyResponse;
  /** Date and times carried over from the availability search, if any. */
  initial: When;
}) {
  const navigate = useNavigate();
  const create = useCreateBooking();
  const [values, setValues] = useState<Values>({ ...initial, purpose: '' });
  const [errors, setErrors] = useState<FieldErrors<Field>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const set = (field: Field, value: string) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const clientErrors = validate(values, policy);
    setErrors(clientErrors);
    if (hasErrors(clientErrors)) return;

    const start = campusToUtcIso(values.date, values.start, policy.timezone);
    const end = campusToUtcIso(values.date, values.end, policy.timezone);
    if (!start || !end) {
      setErrors({ date: 'Pick a valid date' });
      return;
    }

    create
      .mutateAsync({ roomId: room.id, start, end, purpose: values.purpose.trim() })
      .then((booking) => navigate(`/bookings/${booking.id}`))
      .catch((error: unknown) => {
        const server = splitServerErrors(error, FIELDS);
        setErrors(server.fieldErrors);
        setFormError(server.formError);
      });
  };

  return (
    <form noValidate onSubmit={handleSubmit} className="max-w-xl space-y-5">
      <PolicyHints policy={policy} room={room} />
      <FormAlert message={formError} />

      <TextField
        label="Date"
        name="date"
        type="date"
        min={campusToday(policy.timezone)}
        value={values.date}
        onChange={(e) => set('date', e.target.value)}
        error={errors.date}
      />
      <div className="grid grid-cols-2 gap-4">
        <SelectField
          label="Start time"
          name="start"
          value={values.start}
          options={timeSelectOptions(policy.slotMinutes, 'start')}
          error={errors.start}
          onChange={(value) => set('start', value)}
        />
        <SelectField
          label="End time"
          name="end"
          value={values.end}
          options={timeSelectOptions(policy.slotMinutes, 'end')}
          error={errors.end}
          onChange={(value) => set('end', value)}
        />
      </div>
      <TextField
        label="Purpose"
        name="purpose"
        value={values.purpose}
        maxLength={200}
        onChange={(e) => set('purpose', e.target.value)}
        error={errors.purpose}
        hint="E.g. “Project group meeting”"
      />

      <div className="flex gap-3">
        <Button type="submit" loading={create.isPending} loadingText="Booking…">
          {policy.approvalRequiredFor.includes(room.type) ? 'Request booking' : 'Book room'}
        </Button>
        <Link
          to={`/rooms/${room.id}`}
          className="rounded-md px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}

export function NewBookingPage() {
  const [params] = useSearchParams();
  const roomId = params.get('roomId') ?? '';
  const room = useRoom(roomId);
  const policy = useBookingPolicy();

  if (!roomId) {
    return (
      <ErrorState
        title="Choose a room first"
        message="Open a room from the room list and use “Book this room”."
      />
    );
  }
  if (room.isPending || policy.isPending) return <LoadingState label="Loading…" />;
  if (room.isError || policy.isError) {
    const error = normalizeError(room.error ?? policy.error);
    return (
      <ErrorState
        title={error.status === 404 ? 'Room not found' : 'Could not load the booking form'}
        message={error.message}
      />
    );
  }

  return (
    <section className="space-y-6">
      <Link to={`/rooms/${room.data.id}`} className="text-sm text-indigo-700 underline">
        ← {room.data.name}
      </Link>
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-semibold">Book {room.data.name}</h1>
        <RoomTypeBadge type={room.data.type} />
        <span className="text-sm text-slate-500">{room.data.building}</span>
      </header>
      <BookingForm room={room.data} policy={policy.data} initial={whenFromSearchParams(params)} />
    </section>
  );
}
