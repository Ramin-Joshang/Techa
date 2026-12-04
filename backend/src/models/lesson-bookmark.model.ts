import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';

export interface LessonBookmarkRaw {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  courseId: Types.ObjectId;
  lessonId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type LessonBookmarkDocument = HydratedDocument<LessonBookmarkRaw>;

export const LessonBookmarkSchema = new Schema<LessonBookmarkRaw>(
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
  },
  {
    collection: 'lesson_bookmarks',
    timestamps: true,
  }
);

LessonBookmarkSchema.index({ userId: 1, lessonId: 1 }, { unique: true });
LessonBookmarkSchema.index({ userId: 1, createdAt: -1 });
LessonBookmarkSchema.index({ userId: 1, courseId: 1, createdAt: -1 });

export const LessonBookmarkModel: Model<LessonBookmarkRaw> =
  (mongoose.models?.LessonBookmark as Model<LessonBookmarkRaw>) ||
  model<LessonBookmarkRaw>('LessonBookmark', LessonBookmarkSchema);
