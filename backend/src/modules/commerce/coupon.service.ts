import { Types } from 'mongoose';
import {
  AdminCouponListQuery,
  AdminCreateCouponDto,
  AdminUpdateCouponDto,
  CouponDto,
} from '@techa/shared';
import { CouponModel, CouponRaw } from '../../models/coupon.model';
import { CourseModel } from '../../models/course.model';
import { OrderModel } from '../../models/order.model';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../../core/errors/app-error';
import { escapeRegex } from '../../core/utils/regex';
import { AuthenticatedAdminActor } from '../admin/authz/permissions.middleware';
import { adminAuditService } from '../admin/audit/audit.service';
import { RequestAuditContext } from '../admin/media/media.service';
import { calculateCouponDiscount, PricedCourseLineItem } from './pricing.helper';

export function toCouponDto(doc: CouponRaw | any): CouponDto {
  return {
    id: doc._id.toString(),
    code: doc.code,
    description: doc.description || '',
    type: doc.type,
    value: doc.value,
    maxDiscountAmount: doc.maxDiscountAmount ?? null,
    minOrderAmount: doc.minOrderAmount ?? 0,
    usageLimit: doc.usageLimit ?? null,
    usedCount: doc.usedCount ?? 0,
    perUserLimit: doc.perUserLimit ?? 1,
    applicableCourseIds: (doc.applicableCourseIds || []).map((id: any) => id.toString()),
    restrictedUserId: doc.restrictedUserId ? doc.restrictedUserId.toString() : null,
    startsAt: doc.startsAt ? new Date(doc.startsAt).toISOString() : null,
    expiresAt: doc.expiresAt ? new Date(doc.expiresAt).toISOString() : null,
    isActive: Boolean(doc.isActive),
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
  };
}

export interface CouponValidationOutcome {
  valid: boolean;
  coupon: CouponRaw | null;
  discountAmount: number;
  errorMessage: string | null;
}

export class CouponService {
  public async validateCouponForCart(params: {
    userId: string;
    couponCode: string;
    items: PricedCourseLineItem[];
    payableSubtotal: number;
  }): Promise<CouponValidationOutcome> {
    const normalizedCode = params.couponCode.trim().toUpperCase();
    if (!normalizedCode) {
      return {
        valid: false,
        coupon: null,
        discountAmount: 0,
        errorMessage: 'کد تخفیف وارد نشده است.',
      };
    }

    const coupon = await CouponModel.findOne({ code: normalizedCode }).lean<CouponRaw>();
    if (!coupon) {
      return {
        valid: false,
        coupon: null,
        discountAmount: 0,
        errorMessage: 'کد تخفیف واردشده معتبر نیست.',
      };
    }

    if (!coupon.isActive) {
      return {
        valid: false,
        coupon: null,
        discountAmount: 0,
        errorMessage: 'این کد تخفیف غیرفعال شده است.',
      };
    }

    if (
      coupon.restrictedUserId &&
      coupon.restrictedUserId.toString() !== params.userId.toString()
    ) {
      return {
        valid: false,
        coupon: null,
        discountAmount: 0,
        errorMessage: 'این کد تخفیف اختصاصی است و فقط برای حساب کاربری صاحب آن معتبر است.',
      };
    }

    const now = new Date();
    if (coupon.startsAt && new Date(coupon.startsAt) > now) {
      return {
        valid: false,
        coupon: null,
        discountAmount: 0,
        errorMessage: 'زمان استفاده از این کد تخفیف هنوز آغاز نشده است.',
      };
    }

    if (coupon.expiresAt && new Date(coupon.expiresAt) < now) {
      return {
        valid: false,
        coupon: null,
        discountAmount: 0,
        errorMessage: 'مهلت استفاده از این کد تخفیف به پایان رسیده است.',
      };
    }

    if (coupon.usageLimit !== null && coupon.usageLimit !== undefined && coupon.usedCount >= coupon.usageLimit) {
      return {
        valid: false,
        coupon: null,
        discountAmount: 0,
        errorMessage: 'ظرفیت کل استفاده از این کد تخفیف تکمیل شده است.',
      };
    }

    if (params.payableSubtotal <= 0) {
      return {
        valid: false,
        coupon: null,
        discountAmount: 0,
        errorMessage: 'سبد خرید شما رایگان است و نیازی به کد تخفیف ندارد.',
      };
    }

    if (coupon.minOrderAmount > 0 && params.payableSubtotal < coupon.minOrderAmount) {
      return {
        valid: false,
        coupon: null,
        discountAmount: 0,
        errorMessage: `حداقل مبلغ سبد خرید برای استفاده از این کد تخفیف ${coupon.minOrderAmount.toLocaleString('en-US')} تومان است.`,
      };
    }

    const userUsageCount = await OrderModel.countDocuments({
      userId: new Types.ObjectId(params.userId),
      couponId: coupon._id,
      status: 'paid',
    });

    if (userUsageCount >= (coupon.perUserLimit || 1)) {
      return {
        valid: false,
        coupon: null,
        discountAmount: 0,
        errorMessage: 'سقف دفعات مجاز استفاده از این کد تخفیف برای حساب شما تکمیل شده است.',
      };
    }

    const { hasEligibleItem, discountAmount } = calculateCouponDiscount({
      coupon,
      items: params.items,
    });

    if (!hasEligibleItem || discountAmount <= 0) {
      return {
        valid: false,
        coupon: null,
        discountAmount: 0,
        errorMessage: 'این کد تخفیف شامل هیچ‌یک از دوره‌های موجود در سبد خرید شما نمی‌شود.',
      };
    }

    return {
      valid: true,
      coupon,
      discountAmount,
      errorMessage: null,
    };
  }

  /**
   * Atomically increments coupon usage count while respecting usageLimit.
   */
  public async consumeUsageAtomically(couponId: Types.ObjectId | string): Promise<boolean> {
    const id = typeof couponId === 'string' ? new Types.ObjectId(couponId) : couponId;
    const updated = await CouponModel.findOneAndUpdate(
      {
        _id: id,
        $or: [
          { usageLimit: null },
          { usageLimit: { $exists: false } },
          { $expr: { $lt: ['$usedCount', '$usageLimit'] } },
        ],
      },
      { $inc: { usedCount: 1 } },
      { returnDocument: 'after' }
    );
    return Boolean(updated);
  }

  // ===========================================================================
  // Admin CRUD Operations
  // ===========================================================================

  public async listAdminCoupons(query: AdminCouponListQuery) {
    const filter: Record<string, unknown> = {};
    if (query.isActive !== undefined) {
      filter.isActive = query.isActive;
    }
    if (query.type) {
      filter.type = query.type;
    }
    if (query.q && query.q.trim()) {
      const regex = new RegExp(escapeRegex(query.q.trim()), 'i');
      filter.$or = [{ code: { $regex: regex } }, { description: { $regex: regex } }];
    }

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const [total, docs] = await Promise.all([
      CouponModel.countDocuments(filter),
      CouponModel.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean<CouponRaw[]>(),
    ]);

    return {
      items: (docs || []).map(toCouponDto),
      total: total || 0,
      page,
      limit,
      totalPages: Math.ceil((total || 0) / limit) || 1,
    };
  }

  public async getAdminCouponById(couponId: string): Promise<CouponDto> {
    if (!Types.ObjectId.isValid(couponId)) {
      throw new NotFoundError('کد تخفیف مورد نظر یافت نشد.');
    }
    const doc = await CouponModel.findById(couponId).lean<CouponRaw>();
    if (!doc) {
      throw new NotFoundError('کد تخفیف مورد نظر یافت نشد.');
    }
    return toCouponDto(doc);
  }

  private async assertApplicableCoursesExist(courseIds: string[]): Promise<Types.ObjectId[]> {
    if (!courseIds || courseIds.length === 0) return [];
    const uniqueIds = Array.from(new Set(courseIds));
    const objectIds = uniqueIds.map((id) => new Types.ObjectId(id));
    const count = await CourseModel.countDocuments({ _id: { $in: objectIds } });
    if (count !== objectIds.length) {
      throw new BadRequestError('یک یا چند دوره انتخاب‌شده برای کد تخفیف وجود ندارد.');
    }
    return objectIds;
  }

  public async createAdminCoupon(
    dto: AdminCreateCouponDto,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<CouponDto> {
    const normalizedCode = dto.code.trim().toUpperCase();
    const existing = await CouponModel.findOne({ code: normalizedCode }).select({ _id: 1 }).lean();
    if (existing) {
      throw new ConflictError(`کد تخفیف "${normalizedCode}" از قبل ثبت شده است.`);
    }

    const applicableCourseIds = await this.assertApplicableCoursesExist(
      dto.applicableCourseIds || []
    );

    const created = await CouponModel.create({
      code: normalizedCode,
      description: dto.description || '',
      type: dto.type,
      value: dto.value,
      maxDiscountAmount: dto.type === 'percent' ? (dto.maxDiscountAmount ?? null) : null,
      minOrderAmount: dto.minOrderAmount ?? 0,
      usageLimit: dto.usageLimit ?? null,
      usedCount: 0,
      perUserLimit: dto.perUserLimit ?? 1,
      applicableCourseIds,
      startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
      isActive: dto.isActive ?? true,
      createdBy: actor.objectId,
      updatedBy: actor.objectId,
    });

    await adminAuditService.record({
      actorUserId: actor.objectId,
      actorRole: actor.primaryRole,
      action: 'create',
      resourceType: 'coupon',
      resourceId: created._id.toString(),
      result: 'success',
      requestId: ctx.requestId,
      changedFields: ['code', 'type', 'value', 'isActive'],
      changeSummary: `ایجاد کد تخفیف "${created.code}"`,
      ipHash: ctx.ipHash,
      userAgent: ctx.userAgent,
    });

    return toCouponDto(created);
  }

  public async updateAdminCoupon(
    couponId: string,
    dto: AdminUpdateCouponDto,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<CouponDto> {
    if (!Types.ObjectId.isValid(couponId)) {
      throw new NotFoundError('کد تخفیف مورد نظر یافت نشد.');
    }

    const existing = await CouponModel.findById(couponId);
    if (!existing) {
      throw new NotFoundError('کد تخفیف مورد نظر یافت نشد.');
    }

    const nextType = dto.type ?? existing.type;
    const nextValue = dto.value ?? existing.value;
    if (nextType === 'percent' && (nextValue < 1 || nextValue > 100)) {
      throw new BadRequestError('درصد تخفیف باید بین ۱ تا ۱۰۰ باشد.');
    }

    const nextStartsAt =
      dto.startsAt !== undefined ? (dto.startsAt ? new Date(dto.startsAt) : null) : existing.startsAt;
    const nextExpiresAt =
      dto.expiresAt !== undefined
        ? dto.expiresAt
          ? new Date(dto.expiresAt)
          : null
        : existing.expiresAt;

    if (nextStartsAt && nextExpiresAt && nextExpiresAt <= nextStartsAt) {
      throw new BadRequestError('تاریخ انقضا باید بعد از تاریخ شروع باشد.');
    }

    const updateSet: Record<string, unknown> = {
      updatedBy: actor.objectId,
    };
    const changedFields: string[] = [];

    if (dto.code !== undefined) {
      const normalizedCode = dto.code.trim().toUpperCase();
      if (normalizedCode !== existing.code) {
        const taken = await CouponModel.findOne({
          code: normalizedCode,
          _id: { $ne: existing._id },
        })
          .select({ _id: 1 })
          .lean();
        if (taken) {
          throw new ConflictError(`کد تخفیف "${normalizedCode}" از قبل ثبت شده است.`);
        }
        updateSet.code = normalizedCode;
        changedFields.push('code');
      }
    }

    if (dto.description !== undefined) {
      updateSet.description = dto.description;
      changedFields.push('description');
    }
    if (dto.type !== undefined) {
      updateSet.type = dto.type;
      changedFields.push('type');
      if (dto.type === 'fixed') {
        updateSet.maxDiscountAmount = null;
      }
    }
    if (dto.value !== undefined) {
      updateSet.value = dto.value;
      changedFields.push('value');
    }
    if (dto.maxDiscountAmount !== undefined) {
      updateSet.maxDiscountAmount = nextType === 'percent' ? dto.maxDiscountAmount : null;
      changedFields.push('maxDiscountAmount');
    }
    if (dto.minOrderAmount !== undefined) {
      updateSet.minOrderAmount = dto.minOrderAmount;
      changedFields.push('minOrderAmount');
    }
    if (dto.usageLimit !== undefined) {
      updateSet.usageLimit = dto.usageLimit;
      changedFields.push('usageLimit');
    }
    if (dto.perUserLimit !== undefined) {
      updateSet.perUserLimit = dto.perUserLimit;
      changedFields.push('perUserLimit');
    }
    if (dto.applicableCourseIds !== undefined) {
      updateSet.applicableCourseIds = await this.assertApplicableCoursesExist(dto.applicableCourseIds);
      changedFields.push('applicableCourseIds');
    }
    if (dto.startsAt !== undefined) {
      updateSet.startsAt = nextStartsAt;
      changedFields.push('startsAt');
    }
    if (dto.expiresAt !== undefined) {
      updateSet.expiresAt = nextExpiresAt;
      changedFields.push('expiresAt');
    }
    if (dto.isActive !== undefined) {
      updateSet.isActive = dto.isActive;
      changedFields.push('isActive');
    }

    const updated = await CouponModel.findByIdAndUpdate(
      existing._id,
      { $set: updateSet },
      { returnDocument: 'after', runValidators: true }
    );

    if (!updated) {
      throw new NotFoundError('کد تخفیف مورد نظر یافت نشد.');
    }

    await adminAuditService.record({
      actorUserId: actor.objectId,
      actorRole: actor.primaryRole,
      action: 'update',
      resourceType: 'coupon',
      resourceId: updated._id.toString(),
      result: 'success',
      requestId: ctx.requestId,
      changedFields,
      changeSummary: `ویرایش کد تخفیف "${updated.code}"`,
      ipHash: ctx.ipHash,
      userAgent: ctx.userAgent,
    });

    return toCouponDto(updated);
  }

  public async toggleAdminCoupon(
    couponId: string,
    explicitIsActive: boolean | undefined,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<CouponDto> {
    if (!Types.ObjectId.isValid(couponId)) {
      throw new NotFoundError('کد تخفیف مورد نظر یافت نشد.');
    }
    const existing = await CouponModel.findById(couponId);
    if (!existing) {
      throw new NotFoundError('کد تخفیف مورد نظر یافت نشد.');
    }

    const nextActive = explicitIsActive !== undefined ? explicitIsActive : !existing.isActive;
    existing.isActive = nextActive;
    existing.updatedBy = actor.objectId;
    await existing.save();

    await adminAuditService.record({
      actorUserId: actor.objectId,
      actorRole: actor.primaryRole,
      action: 'update',
      resourceType: 'coupon',
      resourceId: existing._id.toString(),
      result: 'success',
      requestId: ctx.requestId,
      changedFields: ['isActive'],
      changeSummary: `${nextActive ? 'فعال‌سازی' : 'غیرفعال‌سازی'} کد تخفیف "${existing.code}"`,
      ipHash: ctx.ipHash,
      userAgent: ctx.userAgent,
    });

    return toCouponDto(existing);
  }

  public async deleteAdminCoupon(
    couponId: string,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<{ deletedId: string; code: string }> {
    if (!Types.ObjectId.isValid(couponId)) {
      throw new NotFoundError('کد تخفیف مورد نظر یافت نشد.');
    }
    const existing = await CouponModel.findById(couponId);
    if (!existing) {
      throw new NotFoundError('کد تخفیف مورد نظر یافت نشد.');
    }

    if (existing.usedCount > 0) {
      throw new ConflictError(
        'این کد تخفیف در سفارش‌های پرداخت‌شده استفاده شده است و برای حفظ تاریخچه مالی قابل حذف نیست؛ می‌توانید آن را غیرفعال کنید.'
      );
    }

    await CouponModel.deleteOne({ _id: existing._id });

    await adminAuditService.record({
      actorUserId: actor.objectId,
      actorRole: actor.primaryRole,
      action: 'delete',
      resourceType: 'coupon',
      resourceId: existing._id.toString(),
      result: 'success',
      requestId: ctx.requestId,
      changedFields: ['deleted'],
      changeSummary: `حذف کد تخفیف "${existing.code}"`,
      ipHash: ctx.ipHash,
      userAgent: ctx.userAgent,
    });

    return { deletedId: existing._id.toString(), code: existing.code };
  }
}

export const couponService = new CouponService();
