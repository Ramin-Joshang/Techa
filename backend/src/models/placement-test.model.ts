import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';

export interface PlacementLevelThresholdsRaw {
  intermediateMinPercent: number;
  advancedMinPercent: number;
}

export interface PlacementRewardCouponConfigRaw {
  enabled: boolean;
  discountPercent: number;
  maxDiscountAmount?: number | null;
  validHours: number;
  codePrefix: string;
}

export interface PlacementTestRaw {
  _id: Types.ObjectId;
  slug: string;
  title: string;
  description: string;
  roadmapId: Types.ObjectId;
  estimatedMinutes: number;
  allowZeroExperienceFastTrack: boolean;
  retakeCooldownHours: number;
  maxQuestionsPerAttempt: number;
  levelThresholds: PlacementLevelThresholdsRaw;
  rewardCouponConfig: PlacementRewardCouponConfigRaw;
  isPublished: boolean;
  createdBy?: Types.ObjectId | null;
  updatedBy?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export type PlacementTestDocument = HydratedDocument<PlacementTestRaw>;

const LevelThresholdsSchema = new Schema<PlacementLevelThresholdsRaw>(
  {
    intermediateMinPercent: {
      type: Number,
      required: true,
      default: 45,
      min: 10,
      max: 95,
    },
    advancedMinPercent: {
      type: Number,
      required: true,
      default: 78,
      min: 20,
      max: 100,
    },
  },
  { _id: false }
);

const RewardCouponConfigSchema = new Schema<PlacementRewardCouponConfigRaw>(
  {
    enabled: {
      type: Boolean,
      required: true,
      default: false,
    },
    discountPercent: {
      type: Number,
      required: true,
      default: 15,
      min: 1,
      max: 100,
    },
    maxDiscountAmount: {
      type: Number,
      default: null,
      min: 0,
    },
    validHours: {
      type: Number,
      required: true,
      default: 48,
      min: 1,
      max: 720,
    },
    codePrefix: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 12,
      default: 'TECHA-PL',
    },
  },
  { _id: false }
);

export const PlacementTestSchema = new Schema<PlacementTestRaw>(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Invalid placement test slug format'],
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 3000,
      default: '',
    },
    roadmapId: {
      type: Schema.Types.ObjectId,
      ref: 'Roadmap',
      required: true,
      index: true,
    },
    estimatedMinutes: {
      type: Number,
      required: true,
      default: 10,
      min: 1,
      max: 120,
    },
    allowZeroExperienceFastTrack: {
      type: Boolean,
      required: true,
      default: true,
    },
    retakeCooldownHours: {
      type: Number,
      required: true,
      default: 24,
      min: 0,
      max: 720,
    },
    maxQuestionsPerAttempt: {
      type: Number,
      required: true,
      default: 18,
      min: 1,
      max: 60,
    },
    levelThresholds: {
      type: LevelThresholdsSchema,
      required: true,
      default: () => ({ intermediateMinPercent: 45, advancedMinPercent: 78 }),
    },
    rewardCouponConfig: {
      type: RewardCouponConfigSchema,
      required: true,
      default: () => ({
        enabled: false,
        discountPercent: 15,
        maxDiscountAmount: null,
        validHours: 48,
        codePrefix: 'TECHA-PL',
      }),
    },
    isPublished: {
      type: Boolean,
      required: true,
      default: false,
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
    collection: 'placement_tests',
    timestamps: true,
  }
);

PlacementTestSchema.index({ isPublished: 1, createdAt: -1 });

export const PlacementTestModel: Model<PlacementTestRaw> =
  (mongoose.models?.PlacementTest as Model<PlacementTestRaw>) ||
  model<PlacementTestRaw>('PlacementTest', PlacementTestSchema);
