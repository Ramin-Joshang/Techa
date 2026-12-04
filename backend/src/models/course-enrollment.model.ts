import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';
import {
  ENROLLMENT_STATUSES,
  ENROLLMENT_SOURCES,
  EnrollmentStatus,
  EnrollmentSource,
} from '@techa/shared';

export interface CourseEnrollmentRaw {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  courseId: Types.ObjectId;
  status: EnrollmentStatus;
  source: EnrollmentSource;
  orderId?: string | null;
  paidAmount?: number | null;
  enrolledAt: Date;
  expiresAt?: Date | null;
  revokedAt?: Date | null;
  grantedBy?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export type CourseEnrollmentDocument = HydratedDocument<CourseEnrollmentRaw>;

export const CourseEnrollmentSchema = new Schema<CourseEnrollmentRaw>(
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
    status: {
      type: String,
      enum: ENROLLMENT_STATUSES,
      default: 'active',
      required: true,
    },
    source: {
      type: String,
      enum: ENROLLMENT_SOURCES,
      default: 'purchase',
      required: true,
    },
    orderId: {
      type: String,
      trim: true,
      maxlength: 120,
      default: null,
    },
    paidAmount: {
      type: Number,
      min: 0,
      default: null,
    },
    enrolledAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    grantedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    collection: 'course_enrollments',
    timestamps: true,
  }
);

// Each user has at most one enrollment record per course
CourseEnrollmentSchema.index({ userId: 1, courseId: 1 }, { unique: true });
// Fast lookup of a user's active courses ordered by most recent enrollment
CourseEnrollmentSchema.index({ userId: 1, status: 1, enrolledAt: -1 });
// Fast course enrollment counts/lookups
CourseEnrollmentSchema.index({ courseId: 1, status: 1 });

export const CourseEnrollmentModel: Model<CourseEnrollmentRaw> =
  (mongoose.models?.CourseEnrollment as Model<CourseEnrollmentRaw>) ||
  model<CourseEnrollmentRaw>('CourseEnrollment', CourseEnrollmentSchema);
