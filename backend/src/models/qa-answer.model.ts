import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';
import {
  QaAttachmentRaw,
  QaAttachmentSubSchema,
  QaCodeSnippetRaw,
  QaCodeSnippetSubSchema,
} from './qa-question.model';

export interface QaAnswerRaw {
  _id: Types.ObjectId;
  questionId: Types.ObjectId;
  authorId: Types.ObjectId;
  body: string;
  codeSnippet?: QaCodeSnippetRaw | null;
  attachments: QaAttachmentRaw[];
  isInstructorReply: boolean;
  isAccepted: boolean;
  upvotesCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export type QaAnswerDocument = HydratedDocument<QaAnswerRaw>;

export const QaAnswerSchema = new Schema<QaAnswerRaw>(
  {
    questionId: {
      type: Schema.Types.ObjectId,
      ref: 'QaQuestion',
      required: true,
    },
    authorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    body: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 8000,
    },
    codeSnippet: {
      type: QaCodeSnippetSubSchema,
      default: null,
    },
    attachments: {
      type: [QaAttachmentSubSchema],
      default: [],
    },
    isInstructorReply: {
      type: Boolean,
      required: true,
      default: false,
    },
    isAccepted: {
      type: Boolean,
      required: true,
      default: false,
    },
    upvotesCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
  },
  {
    collection: 'qa_answers',
    timestamps: true,
  }
);

// Sorting answers: Accepted -> Instructor -> Upvotes -> Chronological
QaAnswerSchema.index({
  questionId: 1,
  isAccepted: -1,
  isInstructorReply: -1,
  upvotesCount: -1,
  createdAt: 1,
});
QaAnswerSchema.index({ authorId: 1, createdAt: -1 });

export const QaAnswerModel: Model<QaAnswerRaw> =
  (mongoose.models?.QaAnswer as Model<QaAnswerRaw>) ||
  model<QaAnswerRaw>('QaAnswer', QaAnswerSchema);
