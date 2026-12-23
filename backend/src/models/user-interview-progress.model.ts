import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';
import {
  INTERVIEW_PROGRESS_STATUSES,
  InterviewProgressStatus,
} from '@techa/shared';
import type { InterviewSandboxCodeRaw } from './interview-question.model';

export interface UserInterviewProgressRaw {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  questionId: Types.ObjectId;
  status: InterviewProgressStatus;
  isBookmarked: boolean;
  personalNote?: string | null;
  lastDraftCode?: InterviewSandboxCodeRaw | null;
  reviewedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type UserInterviewProgressDocument = HydratedDocument<UserInterviewProgressRaw>;

const DraftCodeSubSchema = new Schema<InterviewSandboxCodeRaw>(
  {
    html: { type: String, maxlength: 20000, default: '' },
    css: { type: String, maxlength: 20000, default: '' },
    js: { type: String, maxlength: 25000, default: '' },
  },
  { _id: false }
);

export const UserInterviewProgressSchema = new Schema<UserInterviewProgressRaw>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    questionId: {
      type: Schema.Types.ObjectId,
      ref: 'InterviewQuestion',
      required: true,
    },
    status: {
      type: String,
      enum: INTERVIEW_PROGRESS_STATUSES,
      default: 'unseen',
      required: true,
    },
    isBookmarked: {
      type: Boolean,
      default: false,
      required: true,
    },
    personalNote: {
      type: String,
      maxlength: 3000,
      default: null,
    },
    lastDraftCode: {
      type: DraftCodeSubSchema,
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'user_interview_progress',
    timestamps: true,
  }
);

UserInterviewProgressSchema.index({ userId: 1, questionId: 1 }, { unique: true });
UserInterviewProgressSchema.index({ userId: 1, status: 1 });
UserInterviewProgressSchema.index({ userId: 1, isBookmarked: 1 });

export const UserInterviewProgressModel: Model<UserInterviewProgressRaw> =
  (mongoose.models?.UserInterviewProgress as Model<UserInterviewProgressRaw>) ||
  model<UserInterviewProgressRaw>('UserInterviewProgress', UserInterviewProgressSchema);
