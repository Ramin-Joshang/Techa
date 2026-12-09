import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';
import {
  EXERCISE_DIFFICULTIES,
  EXERCISE_REVIEW_MODES,
  EXERCISE_SUBMISSION_TYPES,
  ExerciseDifficulty,
  ExerciseReviewMode,
  ExerciseSubmissionType,
  ExerciseCodeBundle,
  ExerciseHintInput,
} from '@techa/shared';

export interface ExerciseRaw {
  _id: Types.ObjectId;
  courseId: Types.ObjectId;
  lessonId: Types.ObjectId;
  order: number;
  isPublished: boolean;
  title: string;
  summary: string;
  description: string;
  difficulty: ExerciseDifficulty;
  reviewMode: ExerciseReviewMode;
  submissionType: ExerciseSubmissionType;
  isFreePreview: boolean;
  expectedOutputImage?: string | null;
  expectedOutputNote?: string | null;
  starterCode: ExerciseCodeBundle;
  hints: ExerciseHintInput[];
  checklist: string[];
  solutionCode: ExerciseCodeBundle;
  solutionExplanation?: string | null;
  createdBy?: Types.ObjectId | null;
  updatedBy?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export type ExerciseDocument = HydratedDocument<ExerciseRaw>;

const CodeBundleSubSchema = new Schema<ExerciseCodeBundle>(
  {
    html: { type: String, default: '', maxlength: 50000 },
    css: { type: String, default: '', maxlength: 50000 },
    js: { type: String, default: '', maxlength: 50000 },
  },
  { _id: false }
);

const ExerciseHintSubSchema = new Schema<ExerciseHintInput>(
  {
    order: { type: Number, required: true, min: 1, max: 20 },
    title: { type: String, required: true, trim: true, minlength: 1, maxlength: 150 },
    content: { type: String, required: true, trim: true, minlength: 1, maxlength: 4000 },
  },
  { _id: false }
);

export const ExerciseSchema = new Schema<ExerciseRaw>(
  {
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
    order: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    isPublished: {
      type: Boolean,
      required: true,
      default: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 180,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 400,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 15000,
    },
    difficulty: {
      type: String,
      required: true,
      enum: EXERCISE_DIFFICULTIES,
      default: 'easy',
    },
    reviewMode: {
      type: String,
      required: true,
      enum: EXERCISE_REVIEW_MODES,
      default: 'self_guided',
    },
    submissionType: {
      type: String,
      required: true,
      enum: EXERCISE_SUBMISSION_TYPES,
      default: 'sandbox',
    },
    isFreePreview: {
      type: Boolean,
      required: true,
      default: false,
    },
    expectedOutputImage: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
    expectedOutputNote: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: null,
    },
    starterCode: {
      type: CodeBundleSubSchema,
      required: true,
      default: () => ({ html: '', css: '', js: '' }),
    },
    hints: {
      type: [ExerciseHintSubSchema],
      default: [],
    },
    checklist: {
      type: [String],
      default: [],
    },
    solutionCode: {
      type: CodeBundleSubSchema,
      required: true,
      default: () => ({ html: '', css: '', js: '' }),
    },
    solutionExplanation: {
      type: String,
      trim: true,
      maxlength: 15000,
      default: null,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    collection: 'exercises',
    timestamps: true,
  }
);

// Required indexes
ExerciseSchema.index({ lessonId: 1, order: 1 });
ExerciseSchema.index({ lessonId: 1, isPublished: 1, order: 1 });
ExerciseSchema.index({ courseId: 1, difficulty: 1 });

export const ExerciseModel: Model<ExerciseRaw> =
  (mongoose.models?.Exercise as Model<ExerciseRaw>) ||
  model<ExerciseRaw>('Exercise', ExerciseSchema);
