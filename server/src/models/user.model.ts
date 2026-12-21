import { ALL_ROLES, Roles, type Role, type UserDto } from '@campusspace/shared';
import mongoose, { type Types } from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    // Excluded from queries by default; login opts in explicitly with select('+passwordHash').
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ALL_ROLES, required: true, default: Roles.STUDENT },
    // Bumped in each of the user's booking transactions so their per-day limit can't be
    // exceeded by parallel requests for different rooms.
    lockVersion: { type: Number, required: true, default: 0, select: false },
  },
  { timestamps: true },
);

userSchema.index({ email: 1 }, { unique: true });

export const User = mongoose.model('User', userSchema);

/** The only way a user leaves the API: explicit fields, no hash, no `_id`/`__v`. */
export function toUserDto(user: {
  _id: Types.ObjectId;
  name: string;
  email: string;
  role: string;
  createdAt: Date;
}): UserDto {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    // The schema's enum guarantees a stored role is one of ALL_ROLES.
    role: user.role as Role,
    createdAt: user.createdAt.toISOString(),
  };
}
