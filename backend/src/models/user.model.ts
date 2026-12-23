import mongoose, { Schema, model, Document, Model, Types } from 'mongoose';
import {
  USER_ROLES,
  ACCOUNT_STATUSES,
  UserRole,
  AccountStatus,
} from '@techa/shared';

export interface UserInterviewAccessRaw {
  isInternshipGraduate: boolean;
  fullAccessGranted: boolean;
  grantedAt?: Date | null;
  grantedBy?: Types.ObjectId | null;
  note?: string | null;
}

export interface IUserDocument extends Document {
  phoneE164: string;
  phoneVerifiedAt?: Date | null;
  firstName?: string | null;
  lastName?: string | null;
  bio?: string | null;
  avatarStorageKey?: string | null;
  avatarUrl?: string | null;
  passwordHash?: string | null;
  passwordChangedAt?: Date | null;
  roles: UserRole[];
  status: AccountStatus;
  failedLoginCount: number;
  lockedUntil?: Date | null;
  lastLoginAt?: Date | null;
  lastPasswordResetAt?: Date | null;
  authVersion: number;
  interviewAccess?: UserInterviewAccessRaw | null;
  createdAt: Date;
  updatedAt: Date;
}

const UserInterviewAccessSubSchema = new Schema<UserInterviewAccessRaw>(
  {
    isInternshipGraduate: {
      type: Boolean,
      default: false,
      required: true,
    },
    fullAccessGranted: {
      type: Boolean,
      default: false,
      required: true,
    },
    grantedAt: {
      type: Date,
      default: null,
    },
    grantedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
  },
  { _id: false }
);

const UserSchema = new Schema<IUserDocument>(
  {
    phoneE164: {
      type: String,
      required: true,
      trim: true,
      match: [/^\+[1-9]\d{1,14}$/, 'Invalid E.164 phone number'],
    },
    phoneVerifiedAt: {
      type: Date,
      default: null,
    },
    firstName: {
      type: String,
      trim: true,
      maxlength: 100,
      default: null,
    },
    lastName: {
      type: String,
      trim: true,
      maxlength: 100,
      default: null,
    },
    bio: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
    avatarStorageKey: {
      type: String,
      trim: true,
      maxlength: 255,
      default: null,
    },
    avatarUrl: {
      type: String,
      trim: true,
      maxlength: 300,
      default: null,
    },
    passwordHash: {
      type: String,
      default: null,
    },
    passwordChangedAt: {
      type: Date,
      default: null,
    },
    roles: {
      type: [String],
      enum: USER_ROLES,
      default: ['student'],
      required: true,
    },
    status: {
      type: String,
      enum: ACCOUNT_STATUSES,
      default: 'pending_verification',
      required: true,
    },
    failedLoginCount: {
      type: Number,
      default: 0,
      min: 0,
      required: true,
    },
    lockedUntil: {
      type: Date,
      default: null,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
    lastPasswordResetAt: {
      type: Date,
      default: null,
    },
    authVersion: {
      type: Number,
      default: 1,
      min: 1,
      required: true,
    },
    interviewAccess: {
      type: UserInterviewAccessSubSchema,
      default: () => ({
        isInternshipGraduate: false,
        fullAccessGranted: false,
        grantedAt: null,
        grantedBy: null,
        note: null,
      }),
    },
  },
  {
    collection: 'users',
    timestamps: true,
  }
);

// Indexes specified by Section 13
UserSchema.index({ phoneE164: 1 }, { unique: true });
UserSchema.index({ status: 1, roles: 1 });
UserSchema.index({ 'interviewAccess.isInternshipGraduate': 1, 'interviewAccess.fullAccessGranted': 1 });

export const UserModel: Model<IUserDocument> =
  (mongoose.models?.User as Model<IUserDocument>) ||
  model<IUserDocument>('User', UserSchema);
