import type { LoginRequest, RegisterRequest, UserResponse } from '@campusspace/shared';
import type { Request, RequestHandler } from 'express';
import { config } from '../config/env';
import { clearSessionCookie, setSessionCookie } from '../lib/sessionCookie';
import { signSessionToken } from '../lib/token';
import { asyncHandler } from '../middleware/asyncHandler';
import { currentUser } from '../middleware/auth';
import { authenticate, registerUser } from '../services/auth.service';

type Params = Request['params'];

export const register = asyncHandler<Params, UserResponse, RegisterRequest>(async (req, res) => {
  const user = await registerUser(req.body);
  setSessionCookie(res, signSessionToken(user.id, config), config);
  res.status(201).json({ user });
});

export const login = asyncHandler<Params, UserResponse, LoginRequest>(async (req, res) => {
  const user = await authenticate(req.body);
  setSessionCookie(res, signSessionToken(user.id, config), config);
  res.json({ user });
});

/** Idempotent: clears the cookie whether or not a session exists. */
export const logout: RequestHandler = (_req, res) => {
  clearSessionCookie(res, config);
  res.status(204).end();
};

export const me: RequestHandler = (req, res) => {
  const body: UserResponse = { user: currentUser(req) };
  res.json(body);
};
