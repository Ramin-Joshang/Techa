import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';

export interface ExamAttemptOverrideRaw {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  examId: Types.ObjectId;
  extraAttempts: number;
  bypassCooldownUntil?: Date | null;
  grantedBy: Types.ObjectId;
  note: string;
  createdAt: Date;
  updatedAt: Date;
}

export type ExamAttemptOverrideDocument = HydratedDocument<ExamAttemptOverrideRaw>;

export const ExamAttemptOverrideSchema = new Schema<ExamAttemptOverrideRaw>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    examId: {
      type: Schema.Types.ObjectId,
      ref: 'Exam',
      required: true,
    },
    extraAttempts: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      max: 200,
    },
    bypassCooldownUntil: {
      type: Date,
      default: null,
    },
    grantedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
  },
  {
    collection: 'exam_attempt_overrides',
    timestamps: true,
  }
);

ExamAttemptOverrideSchema.index({ userId: 1, examId: 1 }, { unique: true });

export const ExamAttemptOverrideModel: Model<ExamAttemptOverrideRaw> =
  (mongoose.models?.ExamAttemptOverride as Model<ExamAttemptOverrideRaw>) ||
  model<ExamAttemptOverrideRaw>('ExamAttemptOverride', ExamAttemptOverrideSchema);
