import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';

export interface QuizAttemptRaw {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  courseId: Types.ObjectId;
  lessonId: Types.ObjectId;
  blockId: string;
  selectedOptionIndex: number | null;
  selectedOptionIndices: number[];
  isCorrect: boolean;
  attemptsCount: number;
  answeredAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type QuizAttemptDocument = HydratedDocument<QuizAttemptRaw>;

export const QuizAttemptSchema = new Schema<QuizAttemptRaw>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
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
      required: true,
      trim: true,
      match: [/^blk_[a-zA-Z0-9_-]{8,32}$/, 'Invalid blockId format'],
    },
    selectedOptionIndex: {
      type: Number,
      min: 0,
      max: 5,
      default: null,
    },
    selectedOptionIndices: {
      type: [Number],
      default: [],
    },
    isCorrect: {
      type: Boolean,
      required: true,
      default: false,
    },
    attemptsCount: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    answeredAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  {
    collection: 'quiz_attempts',
    timestamps: true,
  }
);

// Each user has one canonical latest-attempt record per quiz block in a lesson
QuizAttemptSchema.index({ userId: 1, lessonId: 1, blockId: 1 }, { unique: true });
// Fast lookup of all quiz attempts for a user in a course
QuizAttemptSchema.index({ userId: 1, courseId: 1 });

export const QuizAttemptModel: Model<QuizAttemptRaw> =
  (mongoose.models?.QuizAttempt as Model<QuizAttemptRaw>) ||
  model<QuizAttemptRaw>('QuizAttempt', QuizAttemptSchema);
