import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';
import {
  EXAM_QUESTION_TYPES,
  EXAM_QUESTION_DIFFICULTIES,
  ExamQuestionType,
  ExamQuestionDifficulty,
  ExamCodeSnippet,
  ExamQuestionOption,
} from '@techa/shared';

export interface ExamQuestionRaw {
  _id: Types.ObjectId;
  examId: Types.ObjectId;
  courseId: Types.ObjectId;
  lessonId?: Types.ObjectId | null;
  order: number;
  isActive: boolean;
  type: ExamQuestionType;
  prompt: string;
  codeSnippet?: ExamCodeSnippet | null;
  options: ExamQuestionOption[];
  correctOptionIds: string[];
  points: number;
  explanation?: string | null;
  difficulty?: ExamQuestionDifficulty | null;
  createdBy?: Types.ObjectId | null;
  updatedBy?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export type ExamQuestionDocument = HydratedDocument<ExamQuestionRaw>;

export const ExamCodeSnippetSubSchema = new Schema<ExamCodeSnippet>(
  {
    language: { type: String, required: true, trim: true, maxlength: 40 },
    code: { type: String, required: true, maxlength: 20000 },
  },
  { _id: false }
);

export const ExamQuestionOptionSubSchema = new Schema<ExamQuestionOption>(
  {
    id: { type: String, required: true, trim: true, maxlength: 40 },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
  },
  { _id: false }
);

export const ExamQuestionSchema = new Schema<ExamQuestionRaw>(
  {
    examId: {
      type: Schema.Types.ObjectId,
      ref: 'Exam',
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
      default: null,
    },
    order: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true,
    },
    type: {
      type: String,
      required: true,
      enum: EXAM_QUESTION_TYPES,
      default: 'single_choice',
    },
    prompt: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 5000,
    },
    codeSnippet: {
      type: ExamCodeSnippetSubSchema,
      default: null,
    },
    options: {
      type: [ExamQuestionOptionSubSchema],
      required: true,
      validate: {
        validator: (arr: ExamQuestionOption[]) => Array.isArray(arr) && arr.length >= 2 && arr.length <= 10,
        message: 'هر سوال باید بین ۲ تا ۱۰ گزینه داشته باشد',
      },
    },
    correctOptionIds: {
      type: [String],
      required: true,
      validate: {
        validator: (arr: string[]) => Array.isArray(arr) && arr.length >= 1,
        message: 'حداقل یک گزینه صحیح الزامی است',
      },
    },
    points: {
      type: Number,
      required: true,
      min: 0.5,
      max: 100,
      default: 1,
    },
    explanation: {
      type: String,
      trim: true,
      maxlength: 5000,
      default: null,
    },
    difficulty: {
      type: String,
      enum: [...EXAM_QUESTION_DIFFICULTIES, null],
      default: null,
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
    collection: 'exam_questions',
    timestamps: true,
  }
);

ExamQuestionSchema.index({ examId: 1, isActive: 1, order: 1 });
ExamQuestionSchema.index({ courseId: 1, lessonId: 1 });

export const ExamQuestionModel: Model<ExamQuestionRaw> =
  (mongoose.models?.ExamQuestion as Model<ExamQuestionRaw>) ||
  model<ExamQuestionRaw>('ExamQuestion', ExamQuestionSchema);
