import { BOOKING_SLOT_MINUTES, type RoomDto } from '@campusspace/shared';
import { useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Pagination } from '../../components/ui/Pagination';
import { SelectField } from '../../components/ui/SelectField';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States';
import { TextField } from '../../components/ui/TextField';
import { normalizeError } from '../../lib/api';
import { hasErrors, splitServerErrors, type FieldErrors } from '../../lib/formErrors';
import { useBookingPolicy } from '../bookings/hooks';
import { campusToday, formatRange, timeSelectOptions } from '../bookings/time';
import {
  bookingLink,
  toAvailabilityQuery,
  toAvailabilitySearchParams,
  whenFromSearchParams,
  type When,
} from './availability';
import { filtersFromSearchParams, pageFromSearchParams, type RoomFilters } from './filters';
import { useAvailableRooms } from './hooks';
import { FeatureList, RoomTypeBadge } from './RoomBadges';
import { RoomFiltersForm } from './RoomFiltersForm';

type WhenField = 'date' | 'start' | 'end';

function minutes(time: string): number {
  const [h = 0, m = 0] = time.split(':').map(Number);
  return h * 60 + m;
}

function validateWhen(when: When): FieldErrors<WhenField> {
  return {
    date: when.date ? undefined : 'Pick a date',
    start: when.start ? undefined : 'Pick a start time',
    end: !when.end
      ? 'Pick an end time'
      : when.start && minutes(when.end) <= minutes(when.start)
        ? 'End time must be after the start time'
        : undefined,
  };
}

function FreeRoomCard({ room, when }: { room: RoomDto; when: When }) {
  return (
    <li className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div>
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-semibold">
            <Link to={`/rooms/${room.id}`} className="hover:text-indigo-700 hover:underline">
              {room.name}
            </Link>
          </h2>
          <RoomTypeBadge type={room.type} />
        </div>
        <p className="mt-1 text-sm text-slate-600">
          {room.building} · {room.capacity} seats
        </p>
        <div className="mt-3">
          <FeatureList features={room.features} />
        </div>
      </div>
      <Link
        to={bookingLink(room.id, when)}
        aria-label={`Book ${room.name}`}
        className="self-start rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
      >
        Book
      </Link>
    </li>
  );
}

/** Form + results for one URL state; re-mounted when the URL changes (back/forward). */
function AvailabilitySearch({ timezone }: { timezone: string }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const applied = whenFromSearchParams(searchParams);
  const filters = filtersFromSearchParams(searchParams);
  const page = pageFromSearchParams(searchParams);
  const query = toAvailabilityQuery(applied, filters, page, timezone);
  const results = useAvailableRooms(query);

  const [when, setWhen] = useState<When>(applied);
  const [errors, setErrors] = useState<FieldErrors<WhenField>>({});

  const setField = (field: WhenField, value: string) => {
    setWhen((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const apply = (nextFilters: RoomFilters) => {
    const clientErrors = validateWhen(when);
    setErrors(clientErrors);
    if (hasErrors(clientErrors)) return;
    setSearchParams(toAvailabilitySearchParams(when, nextFilters));
  };

  // Range problems the server found (past start, too long, advance window) go to the
  // matching field; anything else is shown as the results' error.
  const server = results.isError
    ? splitServerErrors(results.error, ['start', 'end'] as const)
    : null;
  const fieldError = (field: WhenField) =>
    errors[field] ?? (field === 'date' ? undefined : server?.fieldErrors[field]);

  let body: ReactNode;
  if (!query) {
    body = (
      <EmptyState title="Pick a date and time">
        You’ll see every room that is free for the whole slot.
      </EmptyState>
    );
  } else if (results.isPending) {
    body = <LoadingState label="Searching…" />;
  } else if (results.isError) {
    body = server?.formError ? (
      <ErrorState
        title="Could not search"
        message={server.formError}
        onRetry={
          normalizeError(results.error).status >= 500 ? () => void results.refetch() : undefined
        }
      />
    ) : null;
  } else if (results.data.items.length === 0) {
    body = (
      <EmptyState title="No free rooms match">Try another time, or remove a filter.</EmptyState>
    );
  } else {
    body = (
      <div aria-busy={results.isPlaceholderData || undefined} className="space-y-3">
        <p className="text-sm text-slate-600">
          {results.data.meta.total} room{results.data.meta.total === 1 ? '' : 's'} free{' '}
          {formatRange(query.start, query.end, timezone)}
        </p>
        <ul aria-label="Free rooms" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {results.data.items.map((room) => (
            <FreeRoomCard key={room.id} room={room} when={applied} />
          ))}
        </ul>
        <Pagination
          meta={results.data.meta}
          onPageChange={(next) =>
            setSearchParams(toAvailabilitySearchParams(applied, filters, next))
          }
        />
      </div>
    );
  }

  return (
    <>
      <RoomFiltersForm
        value={filters}
        onApply={apply}
        label="Search free rooms"
        submitLabel="Search"
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            label="Date"
            name="date"
            type="date"
            min={campusToday(timezone)}
            value={when.date}
            onChange={(e) => setField('date', e.target.value)}
            error={fieldError('date')}
          />
          <SelectField
            label="From"
            name="start"
            value={when.start}
            options={timeSelectOptions(BOOKING_SLOT_MINUTES, 'start')}
            error={fieldError('start')}
            onChange={(value) => setField('start', value)}
          />
          <SelectField
            label="To"
            name="end"
            value={when.end}
            options={timeSelectOptions(BOOKING_SLOT_MINUTES, 'end')}
            error={fieldError('end')}
            onChange={(value) => setField('end', value)}
          />
        </div>
        <p className="text-xs text-slate-500">Times are in campus time ({timezone}).</p>
      </RoomFiltersForm>
      {body}
    </>
  );
}

export function AvailabilityPage() {
  const [searchParams] = useSearchParams();
  const policy = useBookingPolicy();

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Find a free room</h1>
      {policy.isPending && <LoadingState label="Loading…" />}
      {policy.isError && <ErrorState message={normalizeError(policy.error).message} />}
      {policy.isSuccess && (
        <AvailabilitySearch key={searchParams.toString()} timezone={policy.data.timezone} />
      )}
    </section>
  );
}
