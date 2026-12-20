import type { LoginRequest, RegisterRequest, UserDto, UserResponse } from '@campusspace/shared';
import { api, ApiError } from '../../lib/api';

/** The signed-in user, or null when there is no valid session (401 is not an error here). */
export async function fetchCurrentUser(): Promise<UserDto | null> {
  try {
    return (await api.get<UserResponse>('/auth/me')).data.user;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  }
}

export async function login(body: LoginRequest): Promise<UserDto> {
  return (await api.post<UserResponse>('/auth/login', body)).data.user;
}

export async function register(body: RegisterRequest): Promise<UserDto> {
  return (await api.post<UserResponse>('/auth/register', body)).data.user;
}

export async function logout(): Promise<void> {
  await api.post('/auth/logout');
}
