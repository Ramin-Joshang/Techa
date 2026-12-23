import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';
import {
  INTERVIEW_CATEGORIES,
  INTERVIEW_PHASES,
  INTERVIEW_SENIORITIES,
  INTERVIEW_QUESTION_TYPES,
  INTERVIEW_MOCK_SESSION_STATUSES,
  INTERVIEW_MOCK_RATINGS,
  InterviewCategory,
  InterviewPhase,
  InterviewSeniority,
  InterviewQuestionType,
  InterviewMockSessionStatus,
  InterviewMockRating,
} from '@techa/shared';

export interface MockInterviewConfigRaw {
  category: InterviewCategory | 'all';
  seniority: InterviewSeniority | 'mixed';
  phase: InterviewPhase | 'all';
  questionCount: number;
  durationMinutes: number;
}

export interface MockInterviewItemRaw {
  questionId: Types.ObjectId;
  order: number;
  title: string;
  category: InterviewCategory;
  phase: InterviewPhase;
  seniority: InterviewSeniority;
  questionType: InterviewQuestionType;
  relatedCourseId?: Types.ObjectId | null;
  relatedLessonId?: Types.ObjectId | null;
  selfRating: InterviewMockRating;
  userNote?: string | null;
  ratedAt?: Date | null;
}

export interface MockWeakCategoryRaw {
  category: InterviewCategory;
  scorePercent: number;
  missedCount: number;
  totalCount: number;
}

export interface MockInterviewSessionRaw {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  isDemoMode: boolean;
  config: MockInterviewConfigRaw;
  status: InterviewMockSessionStatus;
  startedAt: Date;
  expiresAt: Date;
  completedAt?: Date | null;
  timeSpentSeconds: number;
  items: MockInterviewItemRaw[];
  readinessScorePercent: number;
  masteredCount: number;
  partialCount: number;
  missedCount: number;
  weakCategories: MockWeakCategoryRaw[];
  createdAt: Date;
  updatedAt: Date;
}

export type MockInterviewSessionDocument = HydratedDocument<MockInterviewSessionRaw>;

const MockInterviewConfigSubSchema = new Schema<MockInterviewConfigRaw>(
  {
    category: {
      type: String,
      enum: [...INTERVIEW_CATEGORIES, 'all'],
      default: 'all',
      required: true,
    },
    seniority: {
      type: String,
      enum: [...INTERVIEW_SENIORITIES, 'mixed'],
      default: 'mixed',
      required: true,
    },
    phase: {
      type: String,
      enum: [...INTERVIEW_PHASES, 'all'],
      default: 'all',
      required: true,
    },
    questionCount: {
      type: Number,
      min: 1,
      max: 20,
      default: 10,
      required: true,
    },
    durationMinutes: {
      type: Number,
      min: 5,
      max: 120,
      default: 30,
      required: true,
    },
  },
  { _id: false }
);

const MockInterviewItemSubSchema = new Schema<MockInterviewItemRaw>(
  {
    questionId: {
      type: Schema.Types.ObjectId,
      ref: 'InterviewQuestion',
      required: true,
    },
    order: { type: Number, required: true, min: 0 },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    category: { type: String, required: true, enum: INTERVIEW_CATEGORIES },
    phase: { type: String, required: true, enum: INTERVIEW_PHASES },
    seniority: { type: String, required: true, enum: INTERVIEW_SENIORITIES },
    questionType: { type: String, required: true, enum: INTERVIEW_QUESTION_TYPES },
    relatedCourseId: { type: Schema.Types.ObjectId, ref: 'Course', default: null },
    relatedLessonId: { type: Schema.Types.ObjectId, ref: 'Lesson', default: null },
    selfRating: {
      type: String,
      enum: INTERVIEW_MOCK_RATINGS,
      default: 'unrated',
      required: true,
    },
    userNote: { type: String, maxlength: 1500, default: null },
    ratedAt: { type: Date, default: null },
  },
  { _id: false }
);

const MockWeakCategorySubSchema = new Schema<MockWeakCategoryRaw>(
  {
    category: { type: String, required: true, enum: INTERVIEW_CATEGORIES },
    scorePercent: { type: Number, required: true, min: 0, max: 100 },
    missedCount: { type: Number, required: true, min: 0 },
    totalCount: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

export const MockInterviewSessionSchema = new Schema<MockInterviewSessionRaw>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    isDemoMode: {
      type: Boolean,
      default: false,
      required: true,
    },
    config: {
      type: MockInterviewConfigSubSchema,
      required: true,
    },
    status: {
      type: String,
      enum: INTERVIEW_MOCK_SESSION_STATUSES,
      default: 'in_progress',
      required: true,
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
    completedAt: {
      type: Date,
      default: null,
    },
    timeSpentSeconds: {
      type: Number,
      default: 0,
      min: 0,
      required: true,
    },
    items: {
      type: [MockInterviewItemSubSchema],
      default: [],
    },
    readinessScorePercent: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
      required: true,
    },
    masteredCount: {
      type: Number,
      default: 0,
      min: 0,
      required: true,
    },
    partialCount: {
      type: Number,
      default: 0,
      min: 0,
      required: true,
    },
    missedCount: {
      type: Number,
      default: 0,
      min: 0,
      required: true,
    },
    weakCategories: {
      type: [MockWeakCategorySubSchema],
      default: [],
    },
  },
  {
    collection: 'mock_interview_sessions',
    timestamps: true,
  }
);

MockInterviewSessionSchema.index({ userId: 1, createdAt: -1 });
MockInterviewSessionSchema.index({ status: 1, createdAt: -1 });

export const MockInterviewSessionModel: Model<MockInterviewSessionRaw> =
  (mongoose.models?.MockInterviewSession as Model<MockInterviewSessionRaw>) ||
  model<MockInterviewSessionRaw>('MockInterviewSession', MockInterviewSessionSchema);
