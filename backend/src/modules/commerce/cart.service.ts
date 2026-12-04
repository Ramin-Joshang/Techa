import { Types } from 'mongoose';
import { CartDto, CartItemDto, computeCoursePricing } from '@techa/shared';
import { CartModel } from '../../models/cart.model';
import { CourseModel, CourseRaw } from '../../models/course.model';
import { CourseEnrollmentModel } from '../../models/course-enrollment.model';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../../core/errors/app-error';
import { enrollmentService } from '../learning/enrollment.service';

export class CartService {
  /**
   * Returns user's live cart with server-computed prices directly from the Course collection.
   * Never trusts client-provided prices.
   */
  public async getCart(userId: string): Promise<CartDto> {
    if (!Types.ObjectId.isValid(userId)) {
      throw new BadRequestError('شناسه کاربر نامعتبر است.');
    }

    const userObjectId = new Types.ObjectId(userId);
    const cart = await CartModel.findOne({ userId: userObjectId }).lean();

    if (!cart || !cart.items || cart.items.length === 0) {
      return {
        items: [],
        itemCount: 0,
        subtotalAmount: 0,
        courseDiscountAmount: 0,
        payableAmount: 0,
        updatedAt: cart?.updatedAt ? new Date(cart.updatedAt).toISOString() : null,
      };
    }

    const courseIds = cart.items.map((i) => i.courseId);

    const [courses, activeEnrollments] = await Promise.all([
      CourseModel.find({
        _id: { $in: courseIds },
        status: 'published',
      })
        .select({
          _id: 1,
          slug: 1,
          title: 1,
          summary: 1,
          coverStorageKey: 1,
          level: 1,
          price: 1,
          discountPrice: 1,
          isFree: 1,
        })
        .lean<CourseRaw[]>(),
      CourseEnrollmentModel.find({
        userId: userObjectId,
        courseId: { $in: courseIds },
        status: 'active',
      })
        .select({ courseId: 1 })
        .lean(),
    ]);

    const courseById = new Map<string, CourseRaw>();
    for (const course of courses || []) {
      courseById.set(course._id.toString(), course);
    }

    const enrolledSet = new Set<string>(
      (activeEnrollments || []).map((e) => e.courseId.toString())
    );

    const hydratedItems: CartItemDto[] = [];
    let subtotalAmount = 0;
    let courseDiscountAmount = 0;
    let payableAmount = 0;

    for (const rawItem of cart.items) {
      const cId = rawItem.courseId.toString();
      const course = courseById.get(cId);
      if (!course) {
        // Course was unpublished or removed; skip it from checkout
        continue;
      }

      const pricing = computeCoursePricing({
        price: course.price,
        discountPrice: course.discountPrice,
        isFree: course.isFree,
      });

      const alreadyEnrolled = enrolledSet.has(cId);

      hydratedItems.push({
        courseId: cId,
        slug: course.slug,
        title: course.title,
        summary: course.summary,
        coverStorageKey: course.coverStorageKey ?? null,
        level: course.level,
        price: pricing.price,
        discountPrice: pricing.discountPrice,
        isFree: pricing.isFree,
        effectivePrice: pricing.effectivePrice,
        discountPercent: pricing.discountPercent,
        alreadyEnrolled,
        addedAt: rawItem.addedAt ? new Date(rawItem.addedAt).toISOString() : new Date().toISOString(),
      });

      if (!alreadyEnrolled) {
        subtotalAmount += pricing.price;
        courseDiscountAmount += Math.max(0, pricing.price - pricing.effectivePrice);
        payableAmount += pricing.effectivePrice;
      }
    }

    return {
      items: hydratedItems,
      itemCount: hydratedItems.length,
      subtotalAmount,
      courseDiscountAmount,
      payableAmount,
      updatedAt: cart.updatedAt ? new Date(cart.updatedAt).toISOString() : null,
    };
  }

  public async addItem(
    userId: string,
    courseId: string
  ): Promise<{ cart: CartDto; alreadyInCart: boolean }> {
    if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(courseId)) {
      throw new BadRequestError('شناسه دوره یا کاربر نامعتبر است.');
    }

    const course = await CourseModel.findOne({
      _id: new Types.ObjectId(courseId),
      status: 'published',
    })
      .select({ _id: 1, title: 1 })
      .lean();

    if (!course) {
      throw new NotFoundError('دوره مورد نظر یافت نشد یا هنوز منتشر نشده است.');
    }

    const alreadyPurchased = await enrollmentService.hasActiveCoursePurchase(userId, courseId);
    if (alreadyPurchased) {
      throw new ConflictError(
        'شما قبلاً در این دوره ثبت‌نام کرده‌اید و می‌توانید مستقیماً به دروس آن دسترسی داشته باشید.',
        { code: 'ALREADY_ENROLLED', courseId }
      );
    }

    const userObjectId = new Types.ObjectId(userId);
    const courseObjectId = new Types.ObjectId(courseId);

    const existingCart = await CartModel.findOne({ userId: userObjectId });
    if (!existingCart) {
      await CartModel.create({
        userId: userObjectId,
        items: [{ courseId: courseObjectId, addedAt: new Date() }],
      });
      const cart = await this.getCart(userId);
      return { cart, alreadyInCart: false };
    }

    const existsInCart = existingCart.items.some(
      (item) => item.courseId.toString() === courseId
    );
    if (existsInCart) {
      const cart = await this.getCart(userId);
      return { cart, alreadyInCart: true };
    }

    existingCart.items.push({ courseId: courseObjectId, addedAt: new Date() });
    await existingCart.save();

    const cart = await this.getCart(userId);
    return { cart, alreadyInCart: false };
  }

  public async removeItem(userId: string, courseId: string): Promise<CartDto> {
    if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(courseId)) {
      throw new BadRequestError('شناسه دوره یا کاربر نامعتبر است.');
    }

    await CartModel.updateOne(
      { userId: new Types.ObjectId(userId) },
      { $pull: { items: { courseId: new Types.ObjectId(courseId) } } }
    );

    return this.getCart(userId);
  }

  public async clearCart(userId: string): Promise<CartDto> {
    if (!Types.ObjectId.isValid(userId)) {
      throw new BadRequestError('شناسه کاربر نامعتبر است.');
    }

    await CartModel.updateOne(
      { userId: new Types.ObjectId(userId) },
      { $set: { items: [] } }
    );

    return {
      items: [],
      itemCount: 0,
      subtotalAmount: 0,
      courseDiscountAmount: 0,
      payableAmount: 0,
      updatedAt: new Date().toISOString(),
    };
  }
}

export const cartService = new CartService();
