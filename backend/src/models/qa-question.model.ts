import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';
import {
  QA_SCOPES,
  QA_STATUSES,
  QA_VISIBILITIES,
  QaScope,
  QaStatus,
  QaVisibility,
} from '@techa/shared';

export interface QaCodeSnippetRaw {
  language: string;
  code: string;
  filename?: string | null;
}

export interface QaAttachmentRaw {
  url: string;
  alt?: string | null;
  width?: number | null;
  height?: number | null;
}

export interface QaQuestionRaw {
  _id: Types.ObjectId;
  slug: string;
  title: string;
  body: string;
  scope: QaScope;
  visibility: QaVisibility;
  status: QaStatus;
  tags: string[];
  codeSnippet?: QaCodeSnippetRaw | null;
  attachments: QaAttachmentRaw[];
  authorId: Types.ObjectId;
  isEnrolledAuthor: boolean;
  courseId?: Types.ObjectId | null;
  lessonId?: Types.ObjectId | null;
  acceptedAnswerId?: Types.ObjectId | null;
  viewsCount: number;
  upvotesCount: number;
  answersCount: number;
  isPinned: boolean;
  isHidden: boolean;
  hasInstructorReply: boolean;
  needsInstructorReply: boolean;
  lastActivityAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type QaQuestionDocument = HydratedDocument<QaQuestionRaw>;

export const QaCodeSnippetSubSchema = new Schema<QaCodeSnippetRaw>(
  {
    language: { type: String, required: true, trim: true, maxlength: 40, default: 'plaintext' },
    code: { type: String, required: true, maxlength: 12000 },
    filename: { type: String, trim: true, maxlength: 100, default: null },
  },
  { _id: false }
);

export const QaAttachmentSubSchema = new Schema<QaAttachmentRaw>(
  {
    url: { type: String, required: true, trim: true, maxlength: 500 },
    alt: { type: String, trim: true, maxlength: 180, default: null },
    width: { type: Number, min: 1, max: 10000, default: null },
    height: { type: Number, min: 1, max: 10000, default: null },
  },
  { _id: false }
);

export const QaQuestionSchema = new Schema<QaQuestionRaw>(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 140,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 8,
      maxlength: 180,
    },
    body: {
      type: String,
      required: true,
      trim: true,
      minlength: 15,
      maxlength: 8000,
    },
    scope: {
      type: String,
      enum: QA_SCOPES,
      required: true,
      default: 'general',
    },
    visibility: {
      type: String,
      enum: QA_VISIBILITIES,
      required: true,
      default: 'public',
    },
    status: {
      type: String,
      enum: QA_STATUSES,
      required: true,
      default: 'open',
    },
    tags: {
      type: [String],
      default: [],
    },
    codeSnippet: {
      type: QaCodeSnippetSubSchema,
      default: null,
    },
    attachments: {
      type: [QaAttachmentSubSchema],
      default: [],
    },
    authorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    isEnrolledAuthor: {
      type: Boolean,
      required: true,
      default: false,
    },
    courseId: {
      type: Schema.Types.ObjectId,
      ref: 'Course',
      default: null,
    },
    lessonId: {
      type: Schema.Types.ObjectId,
      ref: 'Lesson',
      default: null,
    },
    acceptedAnswerId: {
      type: Schema.Types.ObjectId,
      ref: 'QaAnswer',
      default: null,
    },
    viewsCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    upvotesCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    answersCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    isPinned: {
      type: Boolean,
      required: true,
      default: false,
    },
    isHidden: {
      type: Boolean,
      required: true,
      default: false,
    },
    hasInstructorReply: {
      type: Boolean,
      required: true,
      default: false,
    },
    needsInstructorReply: {
      type: Boolean,
      required: true,
      default: true,
    },
    lastActivityAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  {
    collection: 'qa_questions',
    timestamps: true,
  }
);

// Public Hub & Filtering Indexes
QaQuestionSchema.index({ isHidden: 1, visibility: 1, isPinned: -1, lastActivityAt: -1 });
QaQuestionSchema.index({ isHidden: 1, scope: 1, courseId: 1, lessonId: 1, isPinned: -1, lastActivityAt: -1 });
QaQuestionSchema.index({ isHidden: 1, visibility: 1, tags: 1, lastActivityAt: -1 });
QaQuestionSchema.index({ isHidden: 1, visibility: 1, upvotesCount: -1, lastActivityAt: -1 });
QaQuestionSchema.index({ authorId: 1, createdAt: -1 });
// Admin Priority Support Inbox Index
QaQuestionSchema.index({ needsInstructorReply: -1, isEnrolledAuthor: -1, createdAt: 1 });
QaQuestionSchema.index({ status: 1, isHidden: 1, lastActivityAt: -1 });

export const QaQuestionModel: Model<QaQuestionRaw> =
  (mongoose.models?.QaQuestion as Model<QaQuestionRaw>) ||
  model<QaQuestionRaw>('QaQuestion', QaQuestionSchema);
