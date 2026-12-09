import { Schema, model, Model, HydratedDocument, Types } from 'mongoose';
import {
  CONTENT_REPORT_CATEGORIES,
  CONTENT_REPORT_STATUSES,
  ContentReportCategory,
  ContentReportStatus,
} from '@techa/shared';

export interface ContentReportRaw {
  _id: Types.ObjectId;
  courseId: Types.ObjectId;
  lessonId: Types.ObjectId;
  blockId?: string | null;
  pageUrl: string;
  reporterUserId?: Types.ObjectId | null;
  category: ContentReportCategory;
  description: string;
  selectedSnippet?: string | null;
  status: ContentReportStatus;
  adminNote?: string | null;
  resolvedBy?: Types.ObjectId | null;
  resolvedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type ContentReportDocument = HydratedDocument<ContentReportRaw>;

export const ContentReportSchema = new Schema<ContentReportRaw>(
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
    blockId: {
      type: String,
      trim: true,
      maxlength: 120,
      default: null,
    },
    pageUrl: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    reporterUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    category: {
      type: String,
      required: true,
      enum: CONTENT_REPORT_CATEGORIES,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 1000,
    },
    selectedSnippet: {
      type: String,
      trim: true,
      maxlength: 400,
      default: null,
    },
    status: {
      type: String,
      required: true,
      enum: CONTENT_REPORT_STATUSES,
      default: 'open',
    },
    adminNote: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null,
    },
    resolvedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'content_reports',
    timestamps: true,
  }
);

ContentReportSchema.index({ status: 1, createdAt: -1 });
ContentReportSchema.index({ lessonId: 1, status: 1 });

export const ContentReportModel: Model<ContentReportRaw> = model<ContentReportRaw>(
  'ContentReport',
  ContentReportSchema
);
