import type { RouteObject } from 'react-router';
import { AppLayout } from '../components/layout/AppLayout';
import { AdminRoomsPage } from '../features/admin/AdminRoomsPage';
import { CreateRoomPage, EditRoomPage } from '../features/admin/RoomFormPages';
import { GuestOnly, RequireAuth } from '../features/auth/guards';
import { LoginPage } from '../features/auth/LoginPage';
import { RegisterPage } from '../features/auth/RegisterPage';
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
        ],
      },
      {
        path: 'admin',
        element: <RequireAuth roles={['ADMIN']} />,
        children: [
          { path: 'rooms', element: <AdminRoomsPage /> },
          { path: 'rooms/new', element: <CreateRoomPage /> },
          { path: 'rooms/:id/edit', element: <EditRoomPage /> },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
