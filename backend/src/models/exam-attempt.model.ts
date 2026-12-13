import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';
import {
  EXAM_ATTEMPT_STATUSES,
  EXAM_QUESTION_TYPES,
  ExamAttemptStatus,
  ExamQuestionType,
  ExamCodeSnippet,
  ExamQuestionOption,
} from '@techa/shared';
import {
  ExamCodeSnippetSubSchema,
  ExamQuestionOptionSubSchema,
} from './exam-question.model';

export interface ExamSnapshotQuestionRaw {
  questionId: Types.ObjectId;
  lessonId?: Types.ObjectId | null;
  lessonTitle?: string | null;
  lessonSlug?: string | null;
  order: number;
  type: ExamQuestionType;
  prompt: string;
  codeSnippet?: ExamCodeSnippet | null;
  options: ExamQuestionOption[];
  correctOptionIds: string[];
  points: number;
  explanation?: string | null;
}

export interface ExamAttemptAnswerRaw {
  questionId: Types.ObjectId;
  selectedOptionIds: string[];
  flagged: boolean;
  updatedAt: Date;
}

export interface ExamLessonBreakdownRaw {
  lessonId?: Types.ObjectId | null;
  lessonTitle: string;
  lessonSlug?: string | null;
  totalQuestions: number;
  correctQuestions: number;
  accuracyPercent: number;
}

export interface ExamAttemptRaw {
  _id: Types.ObjectId;
  examId: Types.ObjectId;
  courseId: Types.ObjectId;
  userId: Types.ObjectId;
  attemptNumber: number;
  status: ExamAttemptStatus;
  startedAt: Date;
  expiresAt: Date;
  submittedAt?: Date | null;
  timeSpentSeconds: number;
  autoSubmittedByTimeout: boolean;
  questionSnapshot: ExamSnapshotQuestionRaw[];
  answers: ExamAttemptAnswerRaw[];
  earnedPoints: number;
  totalPoints: number;
  scorePercent: number;
  passed: boolean;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  lessonBreakdown: ExamLessonBreakdownRaw[];
  createdAt: Date;
  updatedAt: Date;
}

export type ExamAttemptDocument = HydratedDocument<ExamAttemptRaw>;

const ExamSnapshotQuestionSubSchema = new Schema<ExamSnapshotQuestionRaw>(
  {
    questionId: { type: Schema.Types.ObjectId, ref: 'ExamQuestion', required: true },
    lessonId: { type: Schema.Types.ObjectId, ref: 'Lesson', default: null },
    lessonTitle: { type: String, trim: true, maxlength: 200, default: null },
    lessonSlug: { type: String, trim: true, maxlength: 180, default: null },
    order: { type: Number, required: true, min: 0 },
    type: { type: String, required: true, enum: EXAM_QUESTION_TYPES },
    prompt: { type: String, required: true, maxlength: 5000 },
    codeSnippet: { type: ExamCodeSnippetSubSchema, default: null },
    options: { type: [ExamQuestionOptionSubSchema], required: true },
    correctOptionIds: { type: [String], required: true },
    points: { type: Number, required: true, min: 0.5 },
    explanation: { type: String, maxlength: 5000, default: null },
  },
  { _id: false }
);

const ExamAttemptAnswerSubSchema = new Schema<ExamAttemptAnswerRaw>(
  {
    questionId: { type: Schema.Types.ObjectId, ref: 'ExamQuestion', required: true },
    selectedOptionIds: { type: [String], default: [] },
    flagged: { type: Boolean, default: false },
    updatedAt: { type: Date, required: true, default: Date.now },
  },
  { _id: false }
);

const ExamLessonBreakdownSubSchema = new Schema<ExamLessonBreakdownRaw>(
  {
    lessonId: { type: Schema.Types.ObjectId, ref: 'Lesson', default: null },
    lessonTitle: { type: String, required: true, trim: true, maxlength: 200 },
    lessonSlug: { type: String, trim: true, maxlength: 180, default: null },
    totalQuestions: { type: Number, required: true, min: 0 },
    correctQuestions: { type: Number, required: true, min: 0 },
    accuracyPercent: { type: Number, required: true, min: 0, max: 100 },
  },
  { _id: false }
);

export const ExamAttemptSchema = new Schema<ExamAttemptRaw>(
  {
    examId: {
      type: Schema.Types.ObjectId,
      ref: 'Exam',
      required: true,
    },
    courseId: {
      type: Schema.Types.ObjectId,
      ref: 'Course',
      required: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    attemptNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    status: {
      type: String,
      required: true,
      enum: EXAM_ATTEMPT_STATUSES,
      default: 'in_progress',
    },
    startedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    submittedAt: {
      type: Date,
      default: null,
    },
    timeSpentSeconds: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    autoSubmittedByTimeout: {
      type: Boolean,
      required: true,
      default: false,
    },
    questionSnapshot: {
      type: [ExamSnapshotQuestionSubSchema],
      required: true,
      default: [],
    },
    answers: {
      type: [ExamAttemptAnswerSubSchema],
      default: [],
    },
    earnedPoints: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    totalPoints: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    scorePercent: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      max: 100,
    },
    passed: {
      type: Boolean,
      required: true,
      default: false,
    },
    correctCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    wrongCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    unansweredCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    lessonBreakdown: {
      type: [ExamLessonBreakdownSubSchema],
      default: [],
    },
  },
  {
    collection: 'exam_attempts',
    timestamps: true,
  }
);

ExamAttemptSchema.index({ userId: 1, examId: 1, attemptNumber: -1 });
ExamAttemptSchema.index({ examId: 1, status: 1, createdAt: -1 });
ExamAttemptSchema.index({ userId: 1, courseId: 1 });

export const ExamAttemptModel: Model<ExamAttemptRaw> =
  (mongoose.models?.ExamAttempt as Model<ExamAttemptRaw>) ||
  model<ExamAttemptRaw>('ExamAttempt', ExamAttemptSchema);
