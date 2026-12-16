import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';
import {
  PLACEMENT_CODE_LANGUAGES,
  PlacementCodeLanguage,
  ROADMAP_NODE_LEVELS,
  RoadmapNodeLevel,
} from '@techa/shared';

export interface PlacementQuestionOptionRaw {
  id: string;
  text: string;
}

export interface PlacementQuestionCodeSnippetRaw {
  language: PlacementCodeLanguage;
  code: string;
}

export interface PlacementQuestionRaw {
  _id: Types.ObjectId;
  placementTestId: Types.ObjectId;
  skillKey: string;
  level: RoadmapNodeLevel;
  order: number;
  isActive: boolean;
  weight: number;
  prompt: string;
  codeSnippet?: PlacementQuestionCodeSnippetRaw | null;
  options: PlacementQuestionOptionRaw[];
  correctOptionId: string;
  explanation: string;
  createdBy?: Types.ObjectId | null;
  updatedBy?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export type PlacementQuestionDocument = HydratedDocument<PlacementQuestionRaw>;

const OptionSchema = new Schema<PlacementQuestionOptionRaw>(
  {
    id: {
      type: String,
      required: true,
      trim: true,
      maxlength: 32,
    },
    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: 600,
    },
  },
  { _id: false }
);

const CodeSnippetSchema = new Schema<PlacementQuestionCodeSnippetRaw>(
  {
    language: {
      type: String,
      enum: PLACEMENT_CODE_LANGUAGES,
      default: 'javascript',
      required: true,
    },
    code: {
      type: String,
      required: true,
      maxlength: 4000,
    },
  },
  { _id: false }
);

export const PlacementQuestionSchema = new Schema<PlacementQuestionRaw>(
  {
    placementTestId: {
      type: Schema.Types.ObjectId,
      ref: 'PlacementTest',
      required: true,
    },
    skillKey: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 64,
    },
    level: {
      type: String,
      enum: ROADMAP_NODE_LEVELS,
      required: true,
      default: 'beginner',
    },
    order: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true,
    },
    weight: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
      max: 10,
    },
    prompt: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    codeSnippet: {
      type: CodeSnippetSchema,
      default: null,
    },
    options: {
      type: [OptionSchema],
      required: true,
      validate: {
        validator: (opts: PlacementQuestionOptionRaw[]) =>
          Array.isArray(opts) && opts.length >= 2 && opts.length <= 6,
        message: 'Placement question must have between 2 and 6 options',
      },
    },
    correctOptionId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 32,
    },
    explanation: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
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
    collection: 'placement_questions',
    timestamps: true,
  }
);

PlacementQuestionSchema.index({ placementTestId: 1, isActive: 1, order: 1 });
PlacementQuestionSchema.index({ placementTestId: 1, skillKey: 1 });

export const PlacementQuestionModel: Model<PlacementQuestionRaw> =
  (mongoose.models?.PlacementQuestion as Model<PlacementQuestionRaw>) ||
  model<PlacementQuestionRaw>('PlacementQuestion', PlacementQuestionSchema);
