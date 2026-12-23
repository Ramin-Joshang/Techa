import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';
import {
  PLACEMENT_ATTEMPT_STATUSES,
  PLACEMENT_CODE_LANGUAGES,
  PlacementAttemptStatus,
  PlacementCodeLanguage,
  ROADMAP_NODE_LEVELS,
  RoadmapNodeLevel,
} from '@techa/shared';

export interface PlacementQuestionSnapshotItemRaw {
  questionId: Types.ObjectId;
  skillKey: string;
  level: RoadmapNodeLevel;
  weight: number;
  prompt: string;
  codeSnippet?: {
    language: PlacementCodeLanguage;
    code: string;
  } | null;
  options: Array<{ id: string; text: string }>;
  correctOptionId: string;
  explanation: string;
}

export interface PlacementAnswerRecordRaw {
  questionId: Types.ObjectId;
  skillKey: string;
  selectedOptionId?: string | null;
  isDontKnow: boolean;
  isCorrect: boolean;
  earnedWeight: number;
  maxWeight: number;
}

export interface PlacementSkillBreakdownRaw {
  skillKey: string;
  nodeId?: string | null;
  title: string;
  correctCount: number;
  totalCount: number;
  dontKnowCount: number;
  scorePercent: number;
  masteryThresholdPercent: number;
  isMastered: boolean;
}

export interface PlacementRewardCouponSnapshotRaw {
  discountPercent: number;
  maxDiscountAmount?: number | null;
  courseId?: Types.ObjectId | null;
  courseSlug?: string | null;
  courseTitle?: string | null;
  isRoadmapWide?: boolean;
}

export interface PlacementAttemptRaw {
  _id: Types.ObjectId;
  placementTestId: Types.ObjectId;
  roadmapId: Types.ObjectId;
  userId?: Types.ObjectId | null;
  guestTokenHash?: string | null;
  guestExpiresAt?: Date | null;
  claimedFromGuest: boolean;
  status: PlacementAttemptStatus;
  isZeroExperienceFastTrack: boolean;
  questionSnapshot: PlacementQuestionSnapshotItemRaw[];
  answers: PlacementAnswerRecordRaw[];
  overallScorePercent: number;
  determinedLevel: RoadmapNodeLevel;
  skillBreakdown: PlacementSkillBreakdownRaw[];
  recommendedNodeId?: string | null;
  recommendedCourseId?: Types.ObjectId | null;
  rewardCouponId?: Types.ObjectId | null;
  rewardCouponCode?: string | null;
  rewardCouponExpiresAt?: Date | null;
  rewardCouponSnapshot?: PlacementRewardCouponSnapshotRaw | null;
  completedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type PlacementAttemptDocument = HydratedDocument<PlacementAttemptRaw>;

const SnapshotOptionSchema = new Schema(
  {
    id: { type: String, required: true },
    text: { type: String, required: true },
  },
  { _id: false }
);

const SnapshotCodeSnippetSchema = new Schema(
  {
    language: { type: String, enum: PLACEMENT_CODE_LANGUAGES, default: 'javascript' },
    code: { type: String, required: true },
  },
  { _id: false }
);

const QuestionSnapshotSchema = new Schema<PlacementQuestionSnapshotItemRaw>(
  {
    questionId: { type: Schema.Types.ObjectId, required: true },
    skillKey: { type: String, required: true, lowercase: true },
    level: { type: String, enum: ROADMAP_NODE_LEVELS, required: true },
    weight: { type: Number, required: true, min: 1 },
    prompt: { type: String, required: true },
    codeSnippet: { type: SnapshotCodeSnippetSchema, default: null },
    options: { type: [SnapshotOptionSchema], default: [] },
    correctOptionId: { type: String, required: true },
    explanation: { type: String, default: '' },
  },
  { _id: false }
);

const AnswerRecordSchema = new Schema<PlacementAnswerRecordRaw>(
  {
    questionId: { type: Schema.Types.ObjectId, required: true },
    skillKey: { type: String, required: true, lowercase: true },
    selectedOptionId: { type: String, default: null },
    isDontKnow: { type: Boolean, required: true, default: false },
    isCorrect: { type: Boolean, required: true, default: false },
    earnedWeight: { type: Number, required: true, default: 0 },
    maxWeight: { type: Number, required: true, default: 1 },
  },
  { _id: false }
);

const SkillBreakdownSchema = new Schema<PlacementSkillBreakdownRaw>(
  {
    skillKey: { type: String, required: true, lowercase: true },
    nodeId: { type: String, default: null },
    title: { type: String, required: true },
    correctCount: { type: Number, required: true, default: 0 },
    totalCount: { type: Number, required: true, default: 0 },
    dontKnowCount: { type: Number, required: true, default: 0 },
    scorePercent: { type: Number, required: true, default: 0 },
    masteryThresholdPercent: { type: Number, required: true, default: 70 },
    isMastered: { type: Boolean, required: true, default: false },
  },
  { _id: false }
);

export const PlacementAttemptSchema = new Schema<PlacementAttemptRaw>(
  {
    placementTestId: {
      type: Schema.Types.ObjectId,
      ref: 'PlacementTest',
      required: true,
    },
    roadmapId: {
      type: Schema.Types.ObjectId,
      ref: 'Roadmap',
      required: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    guestTokenHash: {
      type: String,
      default: null,
      maxlength: 128,
    },
    guestExpiresAt: {
      type: Date,
      default: null,
    },
    claimedFromGuest: {
      type: Boolean,
      required: true,
      default: false,
    },
    status: {
      type: String,
      enum: PLACEMENT_ATTEMPT_STATUSES,
      required: true,
      default: 'in_progress',
    },
    isZeroExperienceFastTrack: {
      type: Boolean,
      required: true,
      default: false,
    },
    questionSnapshot: {
      type: [QuestionSnapshotSchema],
      default: [],
    },
    answers: {
      type: [AnswerRecordSchema],
      default: [],
    },
    overallScorePercent: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      max: 100,
    },
    determinedLevel: {
      type: String,
      enum: ROADMAP_NODE_LEVELS,
      required: true,
      default: 'beginner',
    },
    skillBreakdown: {
      type: [SkillBreakdownSchema],
      default: [],
    },
    recommendedNodeId: {
      type: String,
      default: null,
    },
    recommendedCourseId: {
      type: Schema.Types.ObjectId,
      ref: 'Course',
      default: null,
    },
    rewardCouponId: {
      type: Schema.Types.ObjectId,
      ref: 'Coupon',
      default: null,
    },
    rewardCouponCode: {
      type: String,
      default: null,
      trim: true,
    },
    rewardCouponExpiresAt: {
      type: Date,
      default: null,
    },
    rewardCouponSnapshot: {
      type: new Schema<PlacementRewardCouponSnapshotRaw>(
        {
          discountPercent: { type: Number, required: true, min: 1, max: 100 },
          maxDiscountAmount: { type: Number, default: null },
          courseId: { type: Schema.Types.ObjectId, ref: 'Course', default: null },
          courseSlug: { type: String, default: null, trim: true },
          courseTitle: { type: String, default: null, trim: true },
          isRoadmapWide: { type: Boolean, default: false },
        },
        { _id: false }
      ),
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'placement_attempts',
    timestamps: true,
  }
);

// Automatic 24-hour TTL cleanup for unclaimed guest attempts (documents with null/unset guestExpiresAt are NOT expired)
PlacementAttemptSchema.index({ guestExpiresAt: 1 }, { expireAfterSeconds: 0 });
PlacementAttemptSchema.index({ userId: 1, roadmapId: 1, completedAt: -1 });
PlacementAttemptSchema.index({ userId: 1, placementTestId: 1, completedAt: -1 });
PlacementAttemptSchema.index({ placementTestId: 1, status: 1, createdAt: -1 });

export const PlacementAttemptModel: Model<PlacementAttemptRaw> =
  (mongoose.models?.PlacementAttempt as Model<PlacementAttemptRaw>) ||
  model<PlacementAttemptRaw>('PlacementAttempt', PlacementAttemptSchema);
