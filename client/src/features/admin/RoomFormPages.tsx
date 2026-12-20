import { Link, useNavigate, useParams } from 'react-router';
import toast from 'react-hot-toast';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { normalizeError } from '../../lib/api';
import { useCreateRoom, useRoom, useUpdateRoom } from '../rooms/hooks';
import { RoomForm } from './RoomForm';

function BackLink() {
  return (
    <Link to="/admin/rooms" className="text-sm text-indigo-700 underline">
      ← Manage rooms
    </Link>
  );
}

export function CreateRoomPage() {
  const navigate = useNavigate();
  const create = useCreateRoom();
  return (
    <section className="space-y-6">
      <BackLink />
      <h1 className="text-2xl font-semibold">New room</h1>
      <RoomForm
        submitLabel="Create room"
        submitting={create.isPending}
        onSubmit={async (body) => {
          await create.mutateAsync(body);
          await navigate('/admin/rooms');
        }}
      />
    </section>
  );
}

export function EditRoomPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const room = useRoom(id);
  const update = useUpdateRoom(id);

  return (
    <section className="space-y-6">
      <BackLink />
      <h1 className="text-2xl font-semibold">Edit room</h1>
      {room.isPending && <LoadingState label="Loading room…" />}
      {room.isError && (
        <ErrorState
          title="Could not load this room"
          message={normalizeError(room.error).message}
          onRetry={() => void room.refetch()}
        />
      )}
      {room.isSuccess && (
        <RoomForm
          room={room.data}
          submitLabel="Save changes"
          submitting={update.isPending}
          onSubmit={async (body) => {
            const saved = await update.mutateAsync(body);
            toast.success(`${saved.name} saved`);
            await navigate('/admin/rooms');
          }}
        />
      )}
    </section>
  );
}
