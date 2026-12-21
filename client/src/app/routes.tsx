import type { RouteObject } from 'react-router';
import { AppLayout } from '../components/layout/AppLayout';
import { AdminRoomsPage } from '../features/admin/AdminRoomsPage';
import { AllBookingsPage } from '../features/admin/AllBookingsPage';
import { ApprovalsPage } from '../features/admin/ApprovalsPage';
import { BlackoutsPage } from '../features/admin/blackouts/BlackoutsPage';
import { CreateRoomPage, EditRoomPage } from '../features/admin/RoomFormPages';
import { GuestOnly, RequireAuth } from '../features/auth/guards';
import { LoginPage } from '../features/auth/LoginPage';
import { RegisterPage } from '../features/auth/RegisterPage';
import { BookingDetailPage } from '../features/bookings/BookingDetailPage';
import { MyBookingsPage } from '../features/bookings/MyBookingsPage';
import { NewBookingPage } from '../features/bookings/NewBookingPage';
import { AvailabilityPage } from '../features/rooms/AvailabilityPage';
import { RoomDetailPage } from '../features/rooms/RoomDetailPage';
import { RoomsPage } from '../features/rooms/RoomsPage';
import { HomePage } from '../pages/HomePage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { RouteErrorPage } from '../pages/RouteErrorPage';

/** Route table, shared by the browser router and tests (memory router). */
export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        element: <GuestOnly />,
        children: [
          { path: 'login', element: <LoginPage /> },
          { path: 'register', element: <RegisterPage /> },
        ],
      },
      {
        element: <RequireAuth />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'rooms', element: <RoomsPage /> },
          { path: 'rooms/:id', element: <RoomDetailPage /> },
          { path: 'availability', element: <AvailabilityPage /> },
          { path: 'bookings', element: <MyBookingsPage /> },
          { path: 'bookings/new', element: <NewBookingPage /> },
          { path: 'bookings/:id', element: <BookingDetailPage /> },
        ],
      },
      {
        path: 'admin',
        element: <RequireAuth roles={['ADMIN']} />,
        children: [
          { path: 'approvals', element: <ApprovalsPage /> },
          { path: 'blackouts', element: <BlackoutsPage /> },
          { path: 'bookings', element: <AllBookingsPage /> },
          { path: 'rooms', element: <AdminRoomsPage /> },
          { path: 'rooms/new', element: <CreateRoomPage /> },
          { path: 'rooms/:id/edit', element: <EditRoomPage /> },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
