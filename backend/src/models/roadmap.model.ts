import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';
import {
  ROADMAP_NODE_STATUS_TYPES,
  RoadmapNodeStatusType,
} from '@techa/shared';

export interface RoadmapNodeRaw {
  nodeId: string;
  skillKey: string;
  title: string;
  description: string;
  statusType: RoadmapNodeStatusType;
  courseId?: Types.ObjectId | null;
  isOptional: boolean;
  estimatedHours: number;
  masteryThresholdPercent: number;
  outcomes: string[];
  order: number;
}

export interface RoadmapPhaseRaw {
  phaseId: string;
  title: string;
  description: string;
  order: number;
  nodes: RoadmapNodeRaw[];
}

export interface RoadmapRaw {
  _id: Types.ObjectId;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  icon: string;
  accentColor: string;
  level: 'beginner' | 'intermediate' | 'advanced' | 'all';
  estimatedTotalHours: number;
  targetOutcome: string;
  placementTestId?: Types.ObjectId | null;
  isPublished: boolean;
  order: number;
  phases: RoadmapPhaseRaw[];
  createdBy?: Types.ObjectId | null;
  updatedBy?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export type RoadmapDocument = HydratedDocument<RoadmapRaw>;

const RoadmapNodeSchema = new Schema<RoadmapNodeRaw>(
  {
    nodeId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
    },
    skillKey: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 64,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1500,
      default: '',
    },
    statusType: {
      type: String,
      enum: ROADMAP_NODE_STATUS_TYPES,
      default: 'course',
      required: true,
    },
    courseId: {
      type: Schema.Types.ObjectId,
      ref: 'Course',
      default: null,
    },
    isOptional: {
      type: Boolean,
      default: false,
      required: true,
    },
    estimatedHours: {
      type: Number,
      default: 0,
      min: 0,
      max: 500,
    },
    masteryThresholdPercent: {
      type: Number,
      default: 70,
      min: 30,
      max: 100,
    },
    outcomes: {
      type: [String],
      default: [],
    },
    order: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { _id: false }
);

const RoadmapPhaseSchema = new Schema<RoadmapPhaseRaw>(
  {
    phaseId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    order: {
      type: Number,
      default: 0,
      min: 0,
    },
    nodes: {
      type: [RoadmapNodeSchema],
      default: [],
    },
  },
  { _id: false }
);

export const RoadmapSchema = new Schema<RoadmapRaw>(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Invalid roadmap slug format'],
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    subtitle: {
      type: String,
      trim: true,
      maxlength: 260,
      default: '',
    },
    description: {
      type: String,
      trim: true,
      maxlength: 4000,
      default: '',
    },
    icon: {
      type: String,
      trim: true,
      maxlength: 80,
      default: 'map',
    },
    accentColor: {
      type: String,
      trim: true,
      maxlength: 16,
      default: '#22d3ee',
    },
    level: {
      type: String,
      enum: ['beginner', 'intermediate', 'advanced', 'all'],
      default: 'all',
      required: true,
    },
    estimatedTotalHours: {
      type: Number,
      default: 0,
      min: 0,
      max: 2000,
    },
    targetOutcome: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    placementTestId: {
      type: Schema.Types.ObjectId,
      ref: 'PlacementTest',
      default: null,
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
    },
    phases: {
      type: [RoadmapPhaseSchema],
      default: [],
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
    collection: 'roadmaps',
    timestamps: true,
  }
);

RoadmapSchema.index({ isPublished: 1, order: 1 });
RoadmapSchema.index({ placementTestId: 1 });

export const RoadmapModel: Model<RoadmapRaw> =
  (mongoose.models?.Roadmap as Model<RoadmapRaw>) ||
  model<RoadmapRaw>('Roadmap', RoadmapSchema);
