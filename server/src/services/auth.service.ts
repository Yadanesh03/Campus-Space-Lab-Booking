import {
  ErrorCodes,
  Roles,
  type LoginRequest,
  type RegisterRequest,
  type UserDto,
} from '@campusspace/shared';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { config } from '../config/env';
import { ConflictError, UnauthorizedError } from '../errors/AppError';
import { toUserDto, User } from '../models/user.model';

const EMAIL_TAKEN_MESSAGE = 'An account with this email already exists';
const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password';

function emailTaken(): ConflictError {
  return new ConflictError(EMAIL_TAKEN_MESSAGE, ErrorCodes.EMAIL_TAKEN, [
    { path: 'email', message: EMAIL_TAKEN_MESSAGE, location: 'body' },
  ]);
}

function isDuplicateKey(err: unknown): boolean {
  return err instanceof mongoose.mongo.MongoServerError && err.code === 11000;
}

/**
 * Public self-registration always creates a STUDENT. Elevated roles are never accepted
 * from the client (the request schema rejects a `role` field outright).
 */
export async function registerUser(input: RegisterRequest): Promise<UserDto> {
  if (await User.exists({ email: input.email })) throw emailTaken();

  const passwordHash = await bcrypt.hash(input.password, config.BCRYPT_ROUNDS);
  try {
    const user = await User.create({
      name: input.name,
      email: input.email,
      passwordHash,
      role: Roles.STUDENT,
    });
    return toUserDto(user);
  } catch (err) {
    // Two concurrent registrations can both pass the exists() check; the unique index decides.
    if (isDuplicateKey(err)) throw emailTaken();
    throw err;
  }
}

// Compared against when the email is unknown, so both failure paths cost one bcrypt
// comparison and response timing does not reveal which emails are registered.
let dummyHash: Promise<string> | undefined;
function getDummyHash(): Promise<string> {
  dummyHash ??= bcrypt.hash('campusspace-timing-equaliser', config.BCRYPT_ROUNDS);
  return dummyHash;
}

export async function authenticate(input: LoginRequest): Promise<UserDto> {
  const user = await User.findOne({ email: input.email }).select('+passwordHash');
  const hash = user?.passwordHash ?? (await getDummyHash());
  const matches = await bcrypt.compare(input.password, hash);

  if (!user || !matches) {
    throw new UnauthorizedError(INVALID_CREDENTIALS_MESSAGE, ErrorCodes.INVALID_CREDENTIALS);
  }
  return toUserDto(user);
}

/** Null when the id is malformed or the account no longer exists. */
export async function findUserById(id: string): Promise<UserDto | null> {
  if (!mongoose.isValidObjectId(id)) return null;
  const user = await User.findById(id).lean();
  return user ? toUserDto(user) : null;
}
