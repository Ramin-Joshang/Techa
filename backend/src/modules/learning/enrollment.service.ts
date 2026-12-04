import { Types } from 'mongoose';
import { EnrollmentSource } from '@techa/shared';
import { CourseEnrollmentModel, CourseEnrollmentRaw } from '../../models/course-enrollment.model';
import { CourseModel } from '../../models/course.model';
import { AppError, NotFoundError } from '../../core/errors/app-error';

export class CourseNotPurchasedError extends AppError {
  constructor(
    message = 'برای ثبت و پیگیری پیشرفت یادگیری، ابتدا باید در این دوره ثبت‌نام کنید.'
  ) {
    super(message, 403, 'COURSE_NOT_PURCHASED', true);
  }
}

export class EnrollmentService {
  /**
   * Canonical check for active/paid course ownership in TECHA.
   * Checks `course_enrollments` for an active, non-expired enrollment.
   */
  public async hasActiveCoursePurchase(
    userId: string | Types.ObjectId,
    courseId: string | Types.ObjectId
  ): Promise<boolean> {
    if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(courseId)) {
      return false;
    }

    const now = new Date();
    const exists = await CourseEnrollmentModel.exists({
      userId: new Types.ObjectId(userId),
      courseId: new Types.ObjectId(courseId),
      status: 'active',
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    });

    return Boolean(exists);
  }

  /**
   * Strict business-rule guard: throws HTTP 403 (COURSE_NOT_PURCHASED)
   * if the authenticated user does not own an active enrollment for the course.
   */
  public async assertCoursePurchased(
    userId: string | Types.ObjectId,
    courseId: string | Types.ObjectId
  ): Promise<void> {
    const purchased = await this.hasActiveCoursePurchase(userId, courseId);
    if (!purchased) {
      throw new CourseNotPurchasedError();
    }
  }

  /**
   * Returns all active, non-expired course enrollments for a user sorted by newest first.
   */
  public async getActiveEnrollments(
    userId: string | Types.ObjectId
  ): Promise<CourseEnrollmentRaw[]> {
    if (!Types.ObjectId.isValid(userId)) {
      return [];
    }

    const now = new Date();
    return CourseEnrollmentModel.find({
      userId: new Types.ObjectId(userId),
      status: 'active',
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    })
      .sort({ enrolledAt: -1 })
      .lean<CourseEnrollmentRaw[]>();
  }

  /**
   * Grants or reactivates a course enrollment for a user (used by checkout/admin).
   */
  public async grantEnrollment(params: {
    userId: string | Types.ObjectId;
    courseId: string | Types.ObjectId;
    source?: EnrollmentSource;
    orderId?: string | null;
    paidAmount?: number | null;
    expiresAt?: Date | null;
    grantedBy?: string | Types.ObjectId | null;
  }): Promise<CourseEnrollmentRaw> {
    if (!Types.ObjectId.isValid(params.userId) || !Types.ObjectId.isValid(params.courseId)) {
      throw new NotFoundError('کاربر یا دوره مورد نظر یافت نشد');
    }

    const courseExists = await CourseModel.exists({ _id: new Types.ObjectId(params.courseId) });
    if (!courseExists) {
      throw new NotFoundError('دوره مورد نظر یافت نشد');
    }

    const updated = await CourseEnrollmentModel.findOneAndUpdate(
      {
        userId: new Types.ObjectId(params.userId),
        courseId: new Types.ObjectId(params.courseId),
      },
      {
        $set: {
          status: 'active',
          source: params.source || 'purchase',
          orderId: params.orderId ?? null,
          paidAmount: params.paidAmount ?? null,
          expiresAt: params.expiresAt ?? null,
          revokedAt: null,
          grantedBy: params.grantedBy && Types.ObjectId.isValid(params.grantedBy)
            ? new Types.ObjectId(params.grantedBy)
            : null,
        },
        $setOnInsert: {
          enrolledAt: new Date(),
        },
      },
      {
        upsert: true,
        returnDocument: 'after',
        runValidators: true,
      }
    ).lean<CourseEnrollmentRaw>();

    if (!updated) {
      throw new NotFoundError('ثبت‌نام دوره با خطا مواجه شد');
    }

    return updated;
  }

  /**
   * Revokes a user's enrollment in a course.
   */
  public async revokeEnrollment(
    userId: string | Types.ObjectId,
    courseId: string | Types.ObjectId
  ): Promise<boolean> {
    if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(courseId)) {
      return false;
    }

    const res = await CourseEnrollmentModel.findOneAndUpdate(
      {
        userId: new Types.ObjectId(userId),
        courseId: new Types.ObjectId(courseId),
      },
      {
        $set: {
          status: 'revoked',
          revokedAt: new Date(),
        },
      },
      { returnDocument: 'after' }
    ).lean();

    return Boolean(res);
  }
}

export const enrollmentService = new EnrollmentService();
