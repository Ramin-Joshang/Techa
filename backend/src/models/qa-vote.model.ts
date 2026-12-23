import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';
import { QA_VOTE_TARGET_TYPES, QaVoteTargetType } from '@techa/shared';

export interface QaVoteRaw {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  targetType: QaVoteTargetType;
  targetId: Types.ObjectId;
  createdAt: Date;
}

export type QaVoteDocument = HydratedDocument<QaVoteRaw>;

export const QaVoteSchema = new Schema<QaVoteRaw>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    targetType: {
      type: String,
      enum: QA_VOTE_TARGET_TYPES,
      required: true,
    },
    targetId: {
      type: Schema.Types.ObjectId,
      required: true,
    },
    createdAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  {
    collection: 'qa_votes',
    timestamps: false,
  }
);

// Enforce at most one upvote per user per question or answer
QaVoteSchema.index({ userId: 1, targetType: 1, targetId: 1 }, { unique: true });
QaVoteSchema.index({ targetType: 1, targetId: 1 });

export const QaVoteModel: Model<QaVoteRaw> =
  (mongoose.models?.QaVote as Model<QaVoteRaw>) ||
  model<QaVoteRaw>('QaVote', QaVoteSchema);
