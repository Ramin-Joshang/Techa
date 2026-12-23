import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';
import {
  INTERVIEW_CATEGORIES,
  INTERVIEW_PHASES,
  INTERVIEW_SENIORITIES,
  INTERVIEW_QUESTION_TYPES,
  INTERVIEW_ACCESS_POLICIES,
  InterviewCategory,
  InterviewPhase,
  InterviewSeniority,
  InterviewQuestionType,
  InterviewAccessPolicy,
} from '@techa/shared';

export interface InterviewCodeSnippetRaw {
  language: string;
  code: string;
}

export interface InterviewSandboxCodeRaw {
  html?: string;
  css?: string;
  js?: string;
}

export interface InterviewFollowUpTrapRaw {
  question: string;
  idealAnswer: string;
}

export interface InterviewQuestionRaw {
  _id: Types.ObjectId;
  slug: string;
  title: string;
  summary: string;
  category: InterviewCategory;
  phase: InterviewPhase;
  seniority: InterviewSeniority;
  questionType: InterviewQuestionType;
  accessPolicy: InterviewAccessPolicy;
  minCourseProgressPercent: number;
  requireFinalExamPass: boolean;
  relatedCourseIds: Types.ObjectId[];
  relatedLessonId?: Types.ObjectId | null;
  tags: string[];
  isHot: boolean;
  isPublished: boolean;
  order: number;
  // Prompt fields (safe for SEO / locked teaser)
  prompt: string;
  codeSnippet?: InterviewCodeSnippetRaw | null;
  starterCode?: InterviewSandboxCodeRaw | null;
  // Protected 4-part answer fields (STRICTLY stripped when locked)
  quickAnswer30s: string;
  deepExplanation: string;
  followUpTraps: InterviewFollowUpTrapRaw[];
  commonMistakes: string[];
  expectedOutput?: string | null;
  solutionCode?: InterviewSandboxCodeRaw | null;
  // Denormalized counters
  viewsCount: number;
  masteredCount: number;
  needsReviewCount: number;
  createdBy?: Types.ObjectId | null;
  updatedBy?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export type InterviewQuestionDocument = HydratedDocument<InterviewQuestionRaw>;

const InterviewCodeSnippetSubSchema = new Schema<InterviewCodeSnippetRaw>(
  {
    language: { type: String, trim: true, maxlength: 40, default: 'javascript' },
    code: { type: String, required: true, maxlength: 15000 },
  },
  { _id: false }
);

const InterviewSandboxCodeSubSchema = new Schema<InterviewSandboxCodeRaw>(
  {
    html: { type: String, maxlength: 20000, default: '' },
    css: { type: String, maxlength: 20000, default: '' },
    js: { type: String, maxlength: 25000, default: '' },
  },
  { _id: false }
);

const InterviewFollowUpTrapSubSchema = new Schema<InterviewFollowUpTrapRaw>(
  {
    question: { type: String, required: true, trim: true, maxlength: 600 },
    idealAnswer: { type: String, required: true, trim: true, maxlength: 4000 },
  },
  { _id: false }
);

export const InterviewQuestionSchema = new Schema<InterviewQuestionRaw>(
  {
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 140,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 200,
    },
    summary: {
      type: String,
      trim: true,
      maxlength: 400,
      default: '',
    },
    category: {
      type: String,
      required: true,
      enum: INTERVIEW_CATEGORIES,
    },
    phase: {
      type: String,
      required: true,
      enum: INTERVIEW_PHASES,
    },
    seniority: {
      type: String,
      required: true,
      enum: INTERVIEW_SENIORITIES,
    },
    questionType: {
      type: String,
      required: true,
      enum: INTERVIEW_QUESTION_TYPES,
      default: 'conceptual',
    },
    accessPolicy: {
      type: String,
      required: true,
      enum: INTERVIEW_ACCESS_POLICIES,
      default: 'free',
    },
    minCourseProgressPercent: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
      required: true,
    },
    requireFinalExamPass: {
      type: Boolean,
      default: false,
      required: true,
    },
    relatedCourseIds: {
      type: [Schema.Types.ObjectId],
      ref: 'Course',
      default: [],
    },
    relatedLessonId: {
      type: Schema.Types.ObjectId,
      ref: 'Lesson',
      default: null,
    },
    tags: {
      type: [String],
      default: [],
    },
    isHot: {
      type: Boolean,
      default: false,
      required: true,
    },
    isPublished: {
      type: Boolean,
      default: false,
      required: true,
    },
    order: {
      type: Number,
      default: 0,
      min: 0,
      required: true,
    },
    prompt: {
      type: String,
      required: true,
      trim: true,
      maxlength: 8000,
    },
    codeSnippet: {
      type: InterviewCodeSnippetSubSchema,
      default: null,
    },
    starterCode: {
      type: InterviewSandboxCodeSubSchema,
      default: null,
    },
    quickAnswer30s: {
      type: String,
      trim: true,
      maxlength: 2500,
      default: '',
    },
    deepExplanation: {
      type: String,
      trim: true,
      maxlength: 20000,
      default: '',
    },
    followUpTraps: {
      type: [InterviewFollowUpTrapSubSchema],
      default: [],
    },
    commonMistakes: {
      type: [String],
      default: [],
    },
    expectedOutput: {
      type: String,
      maxlength: 4000,
      default: null,
    },
    solutionCode: {
      type: InterviewSandboxCodeSubSchema,
      default: null,
    },
    viewsCount: {
      type: Number,
      default: 0,
      min: 0,
      required: true,
    },
    masteredCount: {
      type: Number,
      default: 0,
      min: 0,
      required: true,
    },
    needsReviewCount: {
      type: Number,
      default: 0,
      min: 0,
      required: true,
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
    collection: 'interview_questions',
    timestamps: true,
  }
);

InterviewQuestionSchema.index({ slug: 1 }, { unique: true });
InterviewQuestionSchema.index({ isPublished: 1, phase: 1, category: 1, order: 1 });
InterviewQuestionSchema.index({ relatedCourseIds: 1, isPublished: 1 });
InterviewQuestionSchema.index({ relatedLessonId: 1, isPublished: 1 });
InterviewQuestionSchema.index({ isHot: 1, isPublished: 1 });

export const InterviewQuestionModel: Model<InterviewQuestionRaw> =
  (mongoose.models?.InterviewQuestion as Model<InterviewQuestionRaw>) ||
  model<InterviewQuestionRaw>('InterviewQuestion', InterviewQuestionSchema);
