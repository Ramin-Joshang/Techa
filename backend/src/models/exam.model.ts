import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';
import {
  EXAM_TYPES,
  EXAM_REVIEW_POLICIES,
  EXAM_NEGATIVE_MARKING_RATIOS,
  ExamType,
  ExamReviewPolicy,
  ExamNegativeMarkingRatio,
} from '@techa/shared';

export interface ExamRaw {
  _id: Types.ObjectId;
  courseId: Types.ObjectId;
  chapterId?: Types.ObjectId | null;
  examType: ExamType;
  title: string;
  description: string;
  instructions: string;
  order: number;
  isPublished: boolean;
  durationMinutes: number;
  passingScorePercent: number;
  maxAttempts: number;
  cooldownHours: number;
  drawCount?: number | null;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  minCourseProgressPercent: number;
  negativeMarkingRatio: ExamNegativeMarkingRatio;
  reviewPolicy: ExamReviewPolicy;
  createdBy?: Types.ObjectId | null;
  updatedBy?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export type ExamDocument = HydratedDocument<ExamRaw>;

export const ExamSchema = new Schema<ExamRaw>(
  {
    courseId: {
      type: Schema.Types.ObjectId,
      ref: 'Course',
      required: true,
      index: true,
    },
    chapterId: {
      type: Schema.Types.ObjectId,
      ref: 'Chapter',
      default: null,
    },
    examType: {
      type: String,
      required: true,
      enum: EXAM_TYPES,
      default: 'chapter',
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 180,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
    instructions: {
      type: String,
      trim: true,
      maxlength: 6000,
      default: '',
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
      default: false,
    },
    durationMinutes: {
      type: Number,
      required: true,
      min: 1,
      max: 300,
      default: 20,
    },
    passingScorePercent: {
      type: Number,
      required: true,
      min: 1,
      max: 100,
      default: 70,
    },
    maxAttempts: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
      default: 3,
    },
    cooldownHours: {
      type: Number,
      required: true,
      min: 0,
      max: 720,
      default: 12,
    },
    drawCount: {
      type: Number,
      min: 1,
      max: 500,
      default: null,
    },
    shuffleQuestions: {
      type: Boolean,
      required: true,
      default: true,
    },
    shuffleOptions: {
      type: Boolean,
      required: true,
      default: true,
    },
    minCourseProgressPercent: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
      default: 0,
    },
    negativeMarkingRatio: {
      type: Number,
      required: true,
      enum: EXAM_NEGATIVE_MARKING_RATIOS,
      default: 0,
    },
    reviewPolicy: {
      type: String,
      required: true,
      enum: EXAM_REVIEW_POLICIES,
      default: 'always',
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
    collection: 'exams',
    timestamps: true,
  }
);

ExamSchema.index({ courseId: 1, isPublished: 1, order: 1 });
ExamSchema.index({ courseId: 1, chapterId: 1 });

export const ExamModel: Model<ExamRaw> =
  (mongoose.models?.Exam as Model<ExamRaw>) || model<ExamRaw>('Exam', ExamSchema);
