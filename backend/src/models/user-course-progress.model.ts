import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';

export interface CompletedLessonEntry {
  lessonId: Types.ObjectId;
  completedAt: Date;
}

export interface UserCourseProgressRaw {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  courseId: Types.ObjectId;
  completedLessonIds: Types.ObjectId[];
  completedLessons: CompletedLessonEntry[];
  lastLessonId?: Types.ObjectId | null;
  lastAccessedAt: Date;
  progressPercent: number;
  completedCount: number;
  totalLessonsCount: number;
  completedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type UserCourseProgressDocument = HydratedDocument<UserCourseProgressRaw>;

const CompletedLessonEntrySchema = new Schema<CompletedLessonEntry>(
  {
    lessonId: {
      type: Schema.Types.ObjectId,
      ref: 'Lesson',
      required: true,
    },
    completedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { _id: false }
);

export const UserCourseProgressSchema = new Schema<UserCourseProgressRaw>(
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
    completedLessonIds: {
      type: [Schema.Types.ObjectId],
      ref: 'Lesson',
      default: [],
    },
    completedLessons: {
      type: [CompletedLessonEntrySchema],
      default: [],
    },
    lastLessonId: {
      type: Schema.Types.ObjectId,
      ref: 'Lesson',
      default: null,
    },
    lastAccessedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    progressPercent: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      max: 100,
    },
    completedCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    totalLessonsCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'user_course_progress',
    timestamps: true,
  }
);

UserCourseProgressSchema.index({ userId: 1, courseId: 1 }, { unique: true });
UserCourseProgressSchema.index({ userId: 1, lastAccessedAt: -1 });

export const UserCourseProgressModel: Model<UserCourseProgressRaw> =
  (mongoose.models?.UserCourseProgress as Model<UserCourseProgressRaw>) ||
  model<UserCourseProgressRaw>('UserCourseProgress', UserCourseProgressSchema);
