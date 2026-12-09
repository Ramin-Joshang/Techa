import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';
import {
  EXERCISE_SUBMISSION_STATUSES,
  EXERCISE_REVIEW_VERDICTS,
  ExerciseSubmissionStatus,
  ExerciseReviewVerdict,
  ExerciseCodeBundle,
} from '@techa/shared';

export interface ExerciseRevisionReviewRaw {
  reviewerId: Types.ObjectId;
  reviewedAt: Date;
  verdict: ExerciseReviewVerdict;
  score?: number | null;
  rating?: number | null;
  feedback: string;
  suggestedCode?: string | null;
  quickTags: string[];
}

export interface ExerciseRevisionRaw {
  revisionNumber: number;
  submittedAt: Date;
  code: ExerciseCodeBundle;
  externalLink?: string | null;
  studentNote?: string | null;
  checkedRubricItems: string[];
  review?: ExerciseRevisionReviewRaw | null;
}

export interface ExerciseSubmissionRaw {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  courseId: Types.ObjectId;
  lessonId: Types.ObjectId;
  exerciseId: Types.ObjectId;
  status: ExerciseSubmissionStatus;
  draftCode: ExerciseCodeBundle;
  draftLink?: string | null;
  draftNote?: string | null;
  unlockedHintsCount: number;
  currentRevision: number;
  revisions: ExerciseRevisionRaw[];
  latestSubmittedAt?: Date | null;
  latestReviewedAt?: Date | null;
  hasUnreadFeedback: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type ExerciseSubmissionDocument = HydratedDocument<ExerciseSubmissionRaw>;

const SubmissionCodeBundleSchema = new Schema<ExerciseCodeBundle>(
  {
    html: { type: String, default: '', maxlength: 50000 },
    css: { type: String, default: '', maxlength: 50000 },
    js: { type: String, default: '', maxlength: 50000 },
  },
  { _id: false }
);

const RevisionReviewSubSchema = new Schema<ExerciseRevisionReviewRaw>(
  {
    reviewerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    reviewedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    verdict: {
      type: String,
      required: true,
      enum: EXERCISE_REVIEW_VERDICTS,
    },
    score: {
      type: Number,
      min: 0,
      max: 100,
      default: null,
    },
    rating: {
      type: Number,
      min: 1,
      max: 5,
      default: null,
    },
    feedback: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 5000,
    },
    suggestedCode: {
      type: String,
      maxlength: 30000,
      default: null,
    },
    quickTags: {
      type: [String],
      default: [],
    },
  },
  { _id: false }
);

const RevisionSubSchema = new Schema<ExerciseRevisionRaw>(
  {
    revisionNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    submittedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    code: {
      type: SubmissionCodeBundleSchema,
      required: true,
      default: () => ({ html: '', css: '', js: '' }),
    },
    externalLink: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
    studentNote: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: null,
    },
    checkedRubricItems: {
      type: [String],
      default: [],
    },
    review: {
      type: RevisionReviewSubSchema,
      default: null,
    },
  },
  { _id: false }
);

export const ExerciseSubmissionSchema = new Schema<ExerciseSubmissionRaw>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    courseId: {
      type: Schema.Types.ObjectId,
      ref: 'Course',
      required: true,
    },
    lessonId: {
      type: Schema.Types.ObjectId,
      ref: 'Lesson',
      required: true,
    },
    exerciseId: {
      type: Schema.Types.ObjectId,
      ref: 'Exercise',
      required: true,
    },
    status: {
      type: String,
      required: true,
      enum: EXERCISE_SUBMISSION_STATUSES,
      default: 'not_started',
    },
    draftCode: {
      type: SubmissionCodeBundleSchema,
      required: true,
      default: () => ({ html: '', css: '', js: '' }),
    },
    draftLink: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
    draftNote: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: null,
    },
    unlockedHintsCount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    currentRevision: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    revisions: {
      type: [RevisionSubSchema],
      default: [],
    },
    latestSubmittedAt: {
      type: Date,
      default: null,
    },
    latestReviewedAt: {
      type: Date,
      default: null,
    },
    hasUnreadFeedback: {
      type: Boolean,
      required: true,
      default: false,
    },
  },
  {
    collection: 'exercise_submissions',
    timestamps: true,
  }
);

// Unique per user & exercise
ExerciseSubmissionSchema.index({ userId: 1, exerciseId: 1 }, { unique: true });
// Review queue oldest-first index
ExerciseSubmissionSchema.index({ status: 1, latestSubmittedAt: 1 });
// Course review queue filter index
ExerciseSubmissionSchema.index({ courseId: 1, status: 1 });
// Student dashboard exercises & unread notifications
ExerciseSubmissionSchema.index({ userId: 1, status: 1, updatedAt: -1 });
ExerciseSubmissionSchema.index({ userId: 1, hasUnreadFeedback: 1 });

export const ExerciseSubmissionModel: Model<ExerciseSubmissionRaw> =
  (mongoose.models?.ExerciseSubmission as Model<ExerciseSubmissionRaw>) ||
  model<ExerciseSubmissionRaw>('ExerciseSubmission', ExerciseSubmissionSchema);
