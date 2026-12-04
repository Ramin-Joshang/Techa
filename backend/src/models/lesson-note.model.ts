import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';

export interface LessonNoteRaw {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  courseId: Types.ObjectId;
  lessonId: Types.ObjectId;
  title?: string | null;
  content: string;
  createdAt: Date;
  updatedAt: Date;
}

export type LessonNoteDocument = HydratedDocument<LessonNoteRaw>;

export const LessonNoteSchema = new Schema<LessonNoteRaw>(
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
    title: {
      type: String,
      trim: true,
      maxlength: 150,
      default: null,
    },
    content: {
      type: String,
      required: true,
      maxlength: 10000,
    },
  },
  {
    collection: 'lesson_notes',
    timestamps: true,
  }
);

LessonNoteSchema.index({ userId: 1, lessonId: 1 }, { unique: true });
LessonNoteSchema.index({ userId: 1, updatedAt: -1 });
LessonNoteSchema.index({ userId: 1, courseId: 1, updatedAt: -1 });

export const LessonNoteModel: Model<LessonNoteRaw> =
  (mongoose.models?.LessonNote as Model<LessonNoteRaw>) ||
  model<LessonNoteRaw>('LessonNote', LessonNoteSchema);
