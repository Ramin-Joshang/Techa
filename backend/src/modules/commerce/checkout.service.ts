import crypto from 'node:crypto';
import { Types } from 'mongoose';
import {
  CheckoutPreviewDto,
  GatewayRedirectDto,
  OrderDto,
  PaymentAttemptSummaryDto,
  computeCoursePricing,
} from '@techa/shared';
import { CourseModel, CourseRaw } from '../../models/course.model';
import { OrderModel, OrderRaw } from '../../models/order.model';
import { PaymentModel, PaymentRaw } from '../../models/payment.model';
import { UserModel } from '../../models/user.model';
import { env } from '../../core/config/env';
import {
  AppError,
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../../core/errors/app-error';
import { logger } from '../../core/logger/logger';
import { enrollmentService } from '../learning/enrollment.service';
import { cartService } from './cart.service';
import { couponService } from './coupon.service';
import {
  paymentGatewayService,
  tomanToRial,
  translateSepState,
} from './payment-gateway.service';
import { distributeCouponAcrossItems } from './pricing.helper';
import { notificationService } from '../notifications/notification.service';

async function notifyOrderPaid(order: {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  orderNumber: string;
  items: Array<{ courseTitle: string }>;
}): Promise<void> {
  const courseTitles = (order.items || [])
    .map((item) => item.courseTitle)
    .filter(Boolean)
    .slice(0, 3)
    .join('، ');
  const extraCount = Math.max(0, (order.items || []).length - 3);
  const coursesLabel = courseTitles
    ? extraCount > 0
      ? `${courseTitles} و ${extraCount} دوره دیگر`
      : courseTitles
    : 'دوره‌های انتخاب‌شده';

  await notificationService.createForUser({
    userId: order.userId,
    type: 'order',
    title: `سفارش ${order.orderNumber} با موفقیت فعال شد`,
    message: `دسترسی شما به ${coursesLabel} هم‌اکنون فعال است و می‌توانید یادگیری را شروع کنید.`,
    actionUrl: '/account/courses',
    actionLabel: 'مشاهده دوره‌های من',
    metadata: {
      orderId: order._id,
    },
  });
}

function generateOrderNumber(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `TCH-${y}${m}${d}-${rand}`;
}

function generateResNum(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(5).toString('hex').toUpperCase();
  return `SEP${ts}${rand}`;
}

export function toPaymentSummaryDto(doc: PaymentRaw | any): PaymentAttemptSummaryDto {
  return {
    id: doc._id.toString(),
    gateway: doc.gateway || 'sep',
    amountToman: doc.amountToman,
    amountRial: doc.amountRial,
    resNum: doc.resNum,
    refNum: doc.refNum || null,
    rrn: doc.rrn || null,
    traceNo: doc.traceNo || null,
    maskedCardPan: doc.maskedCardPan || null,
    status: doc.status,
    gatewayStatusCode: doc.gatewayStatusCode || null,
    gatewayState: doc.gatewayState || null,
    gatewayMessage: doc.gatewayMessage || null,
    verifiedAt: doc.verifiedAt ? new Date(doc.verifiedAt).toISOString() : null,
    reversedAt: doc.reversedAt ? new Date(doc.reversedAt).toISOString() : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
  };
}

export function toOrderDto(doc: OrderRaw | any, latestPayment?: PaymentRaw | null): OrderDto {
  return {
    id: doc._id.toString(),
    orderNumber: doc.orderNumber,
    userId: doc.userId.toString(),
    items: (doc.items || []).map((item: any) => ({
      courseId: item.courseId.toString(),
      courseSlug: item.courseSlug,
      courseTitle: item.courseTitle,
      originalPrice: item.originalPrice,
      paidPrice: item.paidPrice,
    })),
    subtotalAmount: doc.subtotalAmount,
    courseDiscountAmount: doc.courseDiscountAmount ?? 0,
    couponCode: doc.couponCode ?? null,
    couponDiscountAmount: doc.couponDiscountAmount ?? 0,
    finalAmount: doc.finalAmount,
    status: doc.status,
    paidAt: doc.paidAt ? new Date(doc.paidAt).toISOString() : null,
    cancelledAt: doc.cancelledAt ? new Date(doc.cancelledAt).toISOString() : null,
    refundedAt: doc.refundedAt ? new Date(doc.refundedAt).toISOString() : null,
    latestPayment: latestPayment ? toPaymentSummaryDto(latestPayment) : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
  };
}

function getSafeFrontendOrigin(): string {
  const raw = (process.env.FRONTEND_ORIGIN || env.FRONTEND_ORIGIN || 'https://techa.ir').trim();
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    // Fallback below
  }
  return 'https://techa.ir';
}

function buildPaymentResultRedirectUrl(params: {
  status: 'success' | 'failed' | 'canceled' | 'under_review' | 'processing';
  orderId?: string;
  orderNumber?: string;
  refNum?: string;
  code?: string;
  message?: string;
}): string {
  const url = new URL('/payment/result', getSafeFrontendOrigin());
  url.searchParams.set('status', params.status);
  if (params.orderId) url.searchParams.set('orderId', params.orderId);
  if (params.orderNumber) url.searchParams.set('orderNumber', params.orderNumber);
  if (params.refNum) url.searchParams.set('refNum', params.refNum);
  if (params.code) url.searchParams.set('code', params.code);
  if (params.message) url.searchParams.set('message', params.message.slice(0, 220));
  return url.toString();
}

function pickFieldCaseInsensitive(
  source: Record<string, unknown>,
  keys: string[]
): string | undefined {
  const lowerMap = new Map<string, unknown>();
  for (const [k, v] of Object.entries(source)) {
    lowerMap.set(k.toLowerCase(), v);
  }
  for (const key of keys) {
    const val = lowerMap.get(key.toLowerCase());
    if (val !== undefined && val !== null) {
      const str = String(val).trim();
      if (str.length > 0) return str;
    }
  }
  return undefined;
}

function sanitizeCallbackPayload(raw: Record<string, unknown>): Record<string, unknown> {
  const safe: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(raw || {})) {
    if (typeof key !== 'string' || key.length > 80) continue;
    if (val === null || val === undefined) continue;
    if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
      safe[key] = typeof val === 'string' ? val.slice(0, 500) : val;
    }
  }
  return safe;
}

export interface CheckoutCreateOutcome {
  mode: 'free' | 'gateway';
  order: OrderDto;
  payment: PaymentAttemptSummaryDto | null;
  redirect: GatewayRedirectDto | null;
}

export interface SepCallbackOutcome {
  status: 'success' | 'failed' | 'canceled' | 'under_review' | 'processing';
  redirectUrl: string;
  orderId?: string;
  orderNumber?: string;
  refNum?: string;
  code?: string;
  message: string;
}

export class CheckoutService {
  /**
   * Server-side checkout preview: calculates exact DB prices + validates optional coupon.
   */
  public async previewCheckout(
    userId: string,
    couponCode?: string | null
  ): Promise<CheckoutPreviewDto> {
    const cart = await cartService.getCart(userId);
    const purchasableItems = cart.items.filter((item) => !item.alreadyEnrolled);

    const subtotalAmount = purchasableItems.reduce((sum, i) => sum + i.price, 0);
    const courseDiscountAmount = purchasableItems.reduce(
      (sum, i) => sum + Math.max(0, i.price - i.effectivePrice),
      0
    );
    const payableBeforeCoupon = purchasableItems.reduce((sum, i) => sum + i.effectivePrice, 0);

    let appliedCoupon: CheckoutPreviewDto['appliedCoupon'] = null;
    let couponDiscountAmount = 0;
    let couponError: string | null = null;

    const trimmedCode = (couponCode || '').trim();
    if (trimmedCode) {
      if (purchasableItems.length === 0) {
        couponError = 'دوره‌ای برای اعمال کد تخفیف در سبد خرید وجود ندارد.';
      } else {
        const validation = await couponService.validateCouponForCart({
          userId,
          couponCode: trimmedCode,
          items: purchasableItems.map((i) => ({
            courseId: i.courseId,
            price: i.price,
            discountPrice: i.discountPrice,
            effectivePrice: i.effectivePrice,
          })),
          payableSubtotal: payableBeforeCoupon,
        });

        if (validation.valid && validation.coupon) {
          couponDiscountAmount = validation.discountAmount;
          appliedCoupon = {
            id: validation.coupon._id.toString(),
            code: validation.coupon.code,
            type: validation.coupon.type,
            value: validation.coupon.value,
            discountAmount: validation.discountAmount,
          };
        } else {
          couponError = validation.errorMessage;
        }
      }
    }

    const finalAmount = Math.max(0, payableBeforeCoupon - couponDiscountAmount);

    return {
      items: purchasableItems,
      itemCount: purchasableItems.length,
      subtotalAmount,
      courseDiscountAmount,
      couponDiscountAmount,
      finalAmount,
      appliedCoupon,
      couponError,
      isFreeCheckout: purchasableItems.length > 0 && finalAmount === 0,
    };
  }

  private async grantEnrollmentsForOrder(order: OrderRaw): Promise<void> {
    const source = order.subtotalAmount === 0 ? 'free_enrollment' : 'purchase';
    for (const item of order.items) {
      await enrollmentService.grantEnrollment({
        userId: order.userId.toString(),
        courseId: item.courseId.toString(),
        source,
        orderId: order._id.toString(),
        paidAmount: item.paidPrice,
      });
    }
  }

  /**
   * Creates an order strictly from DB course prices & validated coupon.
   * - If finalAmount === 0: marks paid immediately, grants CourseEnrollments, increments coupon, clears cart.
   * - If finalAmount > 0: creates Payment with unique resNum, calls SEP requestToken, returns redirect details.
   */
  public async createOrderAndStartPayment(
    userId: string,
    couponCode?: string | null
  ): Promise<CheckoutCreateOutcome> {
    const cart = await cartService.getCart(userId);
    const purchasableItems = cart.items.filter((item) => !item.alreadyEnrolled);

    if (purchasableItems.length === 0) {
      throw new BadRequestError(
        'سبد خرید شما خالی است یا تمام دوره‌های انتخاب‌شده قبلاً خریداری شده‌اند.'
      );
    }

    const subtotalAmount = purchasableItems.reduce((sum, i) => sum + i.price, 0);
    const courseDiscountAmount = purchasableItems.reduce(
      (sum, i) => sum + Math.max(0, i.price - i.effectivePrice),
      0
    );
    const payableBeforeCoupon = purchasableItems.reduce((sum, i) => sum + i.effectivePrice, 0);

    let appliedCouponDoc = null;
    let couponDiscountAmount = 0;

    const trimmedCode = (couponCode || '').trim();
    if (trimmedCode) {
      const validation = await couponService.validateCouponForCart({
        userId,
        couponCode: trimmedCode,
        items: purchasableItems.map((i) => ({
          courseId: i.courseId,
          price: i.price,
          discountPrice: i.discountPrice,
          effectivePrice: i.effectivePrice,
        })),
        payableSubtotal: payableBeforeCoupon,
      });

      if (!validation.valid || !validation.coupon) {
        throw new BadRequestError(validation.errorMessage || 'کد تخفیف نامعتبر است.');
      }

      appliedCouponDoc = validation.coupon;
      couponDiscountAmount = validation.discountAmount;
    }

    const finalAmount = Math.max(0, payableBeforeCoupon - couponDiscountAmount);
    const distributedItems = distributeCouponAcrossItems({
      items: purchasableItems.map((i) => ({
        courseId: i.courseId,
        courseSlug: i.slug,
        courseTitle: i.title,
        price: i.price,
        discountPrice: i.discountPrice,
        effectivePrice: i.effectivePrice,
      })),
      coupon: appliedCouponDoc,
      couponDiscountAmount,
    });

    const orderItems = distributedItems.map((i) => ({
      courseId: new Types.ObjectId(i.courseId),
      courseSlug: i.courseSlug,
      courseTitle: i.courseTitle,
      originalPrice: i.price,
      paidPrice: i.paidPrice,
    }));

    const orderNumber = generateOrderNumber();
    const order = await OrderModel.create({
      orderNumber,
      userId: new Types.ObjectId(userId),
      items: orderItems,
      subtotalAmount,
      courseDiscountAmount,
      couponId: appliedCouponDoc ? appliedCouponDoc._id : null,
      couponCode: appliedCouponDoc ? appliedCouponDoc.code : null,
      couponDiscountAmount,
      finalAmount,
      status: 'pending',
    });

    // Case A: Free order or 100% discounted via coupon -> instant completion without gateway
    if (finalAmount === 0) {
      if (appliedCouponDoc) {
        const consumed = await couponService.consumeUsageAtomically(appliedCouponDoc._id);
        if (!consumed) {
          await OrderModel.updateOne(
            { _id: order._id },
            { $set: { status: 'cancelled', cancelledAt: new Date() } }
          );
          throw new ConflictError('ظرفیت استفاده از این کد تخفیف هم‌اکنون تکمیل شده است.');
        }
      }

      const paidAt = new Date();
      order.status = 'paid';
      order.paidAt = paidAt;
      await order.save();

      await this.grantEnrollmentsForOrder(order.toObject());
      await cartService.clearCart(userId);
      await notifyOrderPaid(order);

      return {
        mode: 'free',
        order: toOrderDto(order),
        payment: null,
        redirect: null,
      };
    }

    // Case B: Paid order -> Create Payment attempt & request SEP token
    return this.initiateGatewayAttemptForOrder(order, userId);
  }

  private async initiateGatewayAttemptForOrder(
    order: OrderRaw | any,
    userId: string
  ): Promise<CheckoutCreateOutcome> {
    const amountToman = order.finalAmount;
    const amountRial = tomanToRial(amountToman);
    const resNum = generateResNum();
    const gatewayConfig = paymentGatewayService.getConfig();

    const [payment, user] = await Promise.all([
      PaymentModel.create({
        orderId: order._id,
        userId: new Types.ObjectId(userId),
        gateway: 'sep',
        amountToman,
        amountRial,
        resNum,
        status: 'pending',
      }),
      UserModel.findById(userId).select({ phoneE164: 1 }).lean(),
    ]);

    try {
      const tokenResult = await paymentGatewayService.requestToken({
        amountRial,
        resNum,
        redirectUrl: gatewayConfig.callbackUrl,
        cellNumber: user?.phoneE164 || null,
      });

      payment.token = tokenResult.token;
      payment.gatewayUrl = tokenResult.gatewayUrl;
      await payment.save();

      return {
        mode: 'gateway',
        order: toOrderDto(order, payment.toObject()),
        payment: toPaymentSummaryDto(payment),
        redirect: tokenResult.redirect,
      };
    } catch (err) {
      const message =
        err instanceof AppError
          ? err.message
          : 'دریافت توکن از درگاه پرداخت با خطا مواجه شد.';

      await Promise.all([
        PaymentModel.updateOne(
          { _id: payment._id },
          {
            $set: {
              status: 'failed',
              gatewayMessage: message,
            },
          }
        ),
        OrderModel.updateOne(
          { _id: order._id, status: 'pending' },
          { $set: { status: 'failed' } }
        ),
      ]);

      throw err;
    }
  }

  /**
   * Retries payment for an existing pending/failed order owned by userId.
   * Re-validates live course prices & coupon from DB and always generates a NEW unique ResNum.
   */
  public async retryOrderPayment(userId: string, orderId: string): Promise<CheckoutCreateOutcome> {
    if (!Types.ObjectId.isValid(orderId)) {
      throw new NotFoundError('سفارش مورد نظر یافت نشد.');
    }

    const order = await OrderModel.findOne({
      _id: new Types.ObjectId(orderId),
      userId: new Types.ObjectId(userId),
    });

    if (!order) {
      throw new NotFoundError('سفارش مورد نظر یافت نشد.');
    }

    if (order.status === 'paid') {
      throw new ConflictError('این سفارش قبلاً با موفقیت پرداخت شده است.');
    }

    if (order.status !== 'pending' && order.status !== 'failed') {
      throw new BadRequestError('امکان پرداخت مجدد برای وضعیت فعلی این سفارش وجود ندارد.');
    }

    // Re-validate courses & live pricing from DB (Zero Client Trust)
    const courseIds = order.items.map((item) => item.courseId);
    const courses = await CourseModel.find({
      _id: { $in: courseIds },
      status: 'published',
    })
      .select({ _id: 1, slug: 1, title: 1, price: 1, discountPrice: 1, isFree: 1 })
      .lean<CourseRaw[]>();

    if (!courses || courses.length !== courseIds.length) {
      throw new BadRequestError('یک یا چند دوره موجود در این سفارش دیگر در دسترس نیست.');
    }

    const courseById = new Map(courses.map((c) => [c._id.toString(), c]));
    const liveItems: Array<{
      courseId: string;
      courseSlug: string;
      courseTitle: string;
      price: number;
      discountPrice: number | null;
      effectivePrice: number;
    }> = [];

    for (const oldItem of order.items) {
      const cId = oldItem.courseId.toString();
      const alreadyOwned = await enrollmentService.hasActiveCoursePurchase(userId, cId);
      if (alreadyOwned) {
        throw new ConflictError(`شما هم‌اکنون در دوره «${oldItem.courseTitle}» ثبت‌نام کرده‌اید.`);
      }
      const course = courseById.get(cId)!;
      const pricing = computeCoursePricing({
        price: course.price,
        discountPrice: course.discountPrice,
        isFree: course.isFree,
      });
      liveItems.push({
        courseId: cId,
        courseSlug: course.slug,
        courseTitle: course.title,
        price: pricing.price,
        discountPrice: pricing.discountPrice,
        effectivePrice: pricing.effectivePrice,
      });
    }

    const subtotalAmount = liveItems.reduce((sum, i) => sum + i.price, 0);
    const courseDiscountAmount = liveItems.reduce(
      (sum, i) => sum + Math.max(0, i.price - i.effectivePrice),
      0
    );
    const payableBeforeCoupon = liveItems.reduce((sum, i) => sum + i.effectivePrice, 0);

    let appliedCouponDoc = null;
    let couponDiscountAmount = 0;

    if (order.couponCode) {
      const validation = await couponService.validateCouponForCart({
        userId,
        couponCode: order.couponCode,
        items: liveItems,
        payableSubtotal: payableBeforeCoupon,
      });
      if (validation.valid && validation.coupon) {
        appliedCouponDoc = validation.coupon;
        couponDiscountAmount = validation.discountAmount;
      } else {
        order.couponId = null;
        order.couponCode = null;
      }
    }

    const finalAmount = Math.max(0, payableBeforeCoupon - couponDiscountAmount);
    const distributed = distributeCouponAcrossItems({
      items: liveItems,
      coupon: appliedCouponDoc,
      couponDiscountAmount,
    });

    order.items = distributed.map((i) => ({
      courseId: new Types.ObjectId(i.courseId),
      courseSlug: i.courseSlug,
      courseTitle: i.courseTitle,
      originalPrice: i.price,
      paidPrice: i.paidPrice,
    }));
    order.subtotalAmount = subtotalAmount;
    order.courseDiscountAmount = courseDiscountAmount;
    order.couponDiscountAmount = couponDiscountAmount;
    order.finalAmount = finalAmount;
    order.status = 'pending';
    await order.save();

    // Expire any lingering pending payment attempts for this order
    await PaymentModel.updateMany(
      { orderId: order._id, status: 'pending' },
      { $set: { status: 'expired', gatewayMessage: 'با ایجاد تلاش پرداخت جدید منقضی شد.' } }
    );

    if (finalAmount === 0) {
      if (appliedCouponDoc) {
        const consumed = await couponService.consumeUsageAtomically(appliedCouponDoc._id);
        if (!consumed) {
          throw new ConflictError('ظرفیت کد تخفیف تکمیل شده است.');
        }
      }
      order.status = 'paid';
      order.paidAt = new Date();
      await order.save();
      await this.grantEnrollmentsForOrder(order.toObject());
      await cartService.clearCart(userId);
      await notifyOrderPaid(order);
      return {
        mode: 'free',
        order: toOrderDto(order),
        payment: null,
        redirect: null,
      };
    }

    return this.initiateGatewayAttemptForOrder(order, userId);
  }

  /**
   * Handles SEP Gateway Callback (POST form-urlencoded, JSON, or GET query).
   * Enforces:
   *  - Strict State/Status & RefNum presence check
   *  - Anti-Double-Spending unique RefNum check (before calling Verify!)
   *  - Atomic `pending -> verifying` lock against Race Conditions
   *  - Server-to-Server VerifyTransaction with exact amount & terminal match
   *  - Automatic ReverseTransaction on amount mismatch or post-verify failure
   */
  public async handleSepCallback(rawPayload: Record<string, unknown>): Promise<SepCallbackOutcome> {
    const payload = sanitizeCallbackPayload(rawPayload);

    const resNum = pickFieldCaseInsensitive(payload, ['ResNum']);
    const refNum = pickFieldCaseInsensitive(payload, ['RefNum']);
    const state = pickFieldCaseInsensitive(payload, ['State']);
    const statusCode = pickFieldCaseInsensitive(payload, ['Status']);
    const traceNo = pickFieldCaseInsensitive(payload, ['TraceNo', 'StraceNo']);
    const rrn = pickFieldCaseInsensitive(payload, ['RRN', 'Rrn']);
    const securePan = pickFieldCaseInsensitive(payload, ['SecurePan', 'MaskedPan']);
    const hashedCardNumber = pickFieldCaseInsensitive(payload, ['HashedCardNumber', 'HashedPan']);

    if (!resNum) {
      const message = 'شناسه پیگیری سفارش (ResNum) در پاسخ درگاه موجود نیست.';
      return {
        status: 'failed',
        code: 'MISSING_RESNUM',
        message,
        redirectUrl: buildPaymentResultRedirectUrl({
          status: 'failed',
          code: 'MISSING_RESNUM',
          message,
        }),
      };
    }

    const payment = await PaymentModel.findOne({ resNum });
    if (!payment) {
      const message = 'اطلاعات تراکنش برای این شماره پیگیری یافت نشد.';
      return {
        status: 'failed',
        code: 'PAYMENT_NOT_FOUND',
        message,
        redirectUrl: buildPaymentResultRedirectUrl({
          status: 'failed',
          code: 'PAYMENT_NOT_FOUND',
          message,
        }),
      };
    }

    const order = await OrderModel.findById(payment.orderId);
    if (!order) {
      const message = 'سفارش مرتبط با این تراکنش یافت نشد.';
      return {
        status: 'failed',
        code: 'ORDER_NOT_FOUND',
        message,
        redirectUrl: buildPaymentResultRedirectUrl({
          status: 'failed',
          code: 'ORDER_NOT_FOUND',
          message,
        }),
      };
    }

    const orderIdStr = order._id.toString();

    // Idempotent handling if already verified and paid
    if (payment.status === 'paid' && order.status === 'paid') {
      const message = 'پرداخت شما با موفقیت تایید شده و دوره‌ها فعال هستند.';
      return {
        status: 'success',
        orderId: orderIdStr,
        orderNumber: order.orderNumber,
        refNum: payment.refNum,
        message,
        redirectUrl: buildPaymentResultRedirectUrl({
          status: 'success',
          orderId: orderIdStr,
          orderNumber: order.orderNumber,
          refNum: payment.refNum,
        }),
      };
    }

    const isCanceledByUser = state === 'CanceledByUser' || statusCode === '1';
    const isCallbackOk = (state === 'OK' || statusCode === '2') && Boolean(refNum);

    if (!isCallbackOk) {
      const message = translateSepState(state, statusCode);
      const resultStatus = isCanceledByUser ? 'canceled' : 'failed';
      const code = isCanceledByUser ? 'CANCELED_BY_USER' : state || 'GATEWAY_FAILED';

      await PaymentModel.updateOne(
        { _id: payment._id, status: 'pending' },
        {
          $set: {
            status: 'failed',
            gatewayState: state || null,
            gatewayStatusCode: statusCode || null,
            gatewayMessage: message,
            rawCallbackPayload: payload,
          },
        }
      );

      if (order.status === 'pending') {
        await OrderModel.updateOne(
          { _id: order._id, status: 'pending' },
          { $set: { status: 'failed' } }
        );
      }

      return {
        status: resultStatus,
        orderId: orderIdStr,
        orderNumber: order.orderNumber,
        code,
        message,
        redirectUrl: buildPaymentResultRedirectUrl({
          status: resultStatus,
          orderId: orderIdStr,
          orderNumber: order.orderNumber,
          code,
          message,
        }),
      };
    }

    // CRITICAL Anti-Double-Spending check BEFORE calling VerifyTransaction (SEP Doc p.15 & p.20)
    const duplicateRefPayment = await PaymentModel.findOne({
      refNum: refNum!,
      _id: { $ne: payment._id },
    })
      .select({ _id: 1 })
      .lean();

    if (duplicateRefPayment) {
      const message = 'رسید دیجیتال تکراری تشخیص داده شد و تراکنش رد شد.';
      logger.warn(
        { resNum, refNum, orderId: orderIdStr },
        'Blocked duplicate SEP RefNum double-spending attempt'
      );

      await PaymentModel.updateOne(
        { _id: payment._id, status: 'pending' },
        {
          $set: {
            status: 'failed',
            gatewayState: state || 'DUPLICATE_REFNUM',
            gatewayStatusCode: statusCode || null,
            gatewayMessage: message,
            rawCallbackPayload: payload,
          },
        }
      );

      if (order.status === 'pending') {
        await OrderModel.updateOne(
          { _id: order._id, status: 'pending' },
          { $set: { status: 'failed' } }
        );
      }

      return {
        status: 'failed',
        orderId: orderIdStr,
        orderNumber: order.orderNumber,
        code: 'DUPLICATE_REFNUM',
        message,
        redirectUrl: buildPaymentResultRedirectUrl({
          status: 'failed',
          orderId: orderIdStr,
          orderNumber: order.orderNumber,
          code: 'DUPLICATE_REFNUM',
          message,
        }),
      };
    }

    // Atomic Race-Condition Lock: ONLY ONE callback can transition `pending -> verifying`
    let lockedPayment: PaymentRaw | null = null;
    try {
      lockedPayment = await PaymentModel.findOneAndUpdate(
        { _id: payment._id, status: 'pending' },
        {
          $set: {
            status: 'verifying',
            refNum: refNum!,
            rrn: rrn || null,
            traceNo: traceNo || null,
            maskedCardPan: securePan || null,
            hashedCardPan: hashedCardNumber || null,
            gatewayState: state || 'OK',
            gatewayStatusCode: statusCode || '2',
            rawCallbackPayload: payload,
          },
        },
        { returnDocument: 'after' }
      ).lean<PaymentRaw>();
    } catch (err: any) {
      // Unique index violation on refNum (11000) catches simultaneous double-spending race!
      if (err?.code === 11000) {
        const message = 'رسید دیجیتال تکراری تشخیص داده شد و تراکنش رد شد.';
        await PaymentModel.updateOne(
          { _id: payment._id, status: 'pending' },
          {
            $set: {
              status: 'failed',
              gatewayMessage: message,
              rawCallbackPayload: payload,
            },
          }
        );
        return {
          status: 'failed',
          orderId: orderIdStr,
          orderNumber: order.orderNumber,
          code: 'DUPLICATE_REFNUM',
          message,
          redirectUrl: buildPaymentResultRedirectUrl({
            status: 'failed',
            orderId: orderIdStr,
            orderNumber: order.orderNumber,
            code: 'DUPLICATE_REFNUM',
            message,
          }),
        };
      }
      throw err;
    }

    if (!lockedPayment) {
      // Another concurrent callback already acquired the lock or finished verification
      const currentPayment = await PaymentModel.findById(payment._id).lean<PaymentRaw>();
      if (currentPayment?.status === 'paid') {
        const message = 'پرداخت شما قبلاً با موفقیت تایید شده است.';
        return {
          status: 'success',
          orderId: orderIdStr,
          orderNumber: order.orderNumber,
          refNum: currentPayment.refNum,
          message,
          redirectUrl: buildPaymentResultRedirectUrl({
            status: 'success',
            orderId: orderIdStr,
            orderNumber: order.orderNumber,
            refNum: currentPayment.refNum,
          }),
        };
      }

      const message = 'تراکنش در حال بررسی توسط سامانه بانکی است. لطفاً نتیجه را در پنل سفارش‌ها مشاهده کنید.';
      return {
        status: 'processing',
        orderId: orderIdStr,
        orderNumber: order.orderNumber,
        code: 'ALREADY_VERIFYING',
        message,
        redirectUrl: buildPaymentResultRedirectUrl({
          status: 'processing',
          orderId: orderIdStr,
          orderNumber: order.orderNumber,
          code: 'ALREADY_VERIFYING',
          message,
        }),
      };
    }

    // Server-to-Server VerifyTransaction (NO bypass on error!)
    let verifyResult;
    try {
      verifyResult = await paymentGatewayService.verifyTransaction({
        refNum: refNum!,
        expectedAmountRial: lockedPayment.amountRial,
      });
    } catch (err) {
      logger.error({ err, orderId: orderIdStr, resNum }, 'Unexpected error during SEP verifyTransaction');
      const message = 'تایید نهایی تراکنش با خطای سیستمی مواجه شد.';
      await PaymentModel.updateOne(
        { _id: payment._id },
        { $set: { status: 'failed', gatewayMessage: message } }
      );
      await OrderModel.updateOne(
        { _id: order._id, status: 'pending' },
        { $set: { status: 'under_review', adminNote: 'خطای غیرمنتظره هنگام تماس با VerifyTransaction' } }
      );
      return {
        status: 'under_review',
        orderId: orderIdStr,
        orderNumber: order.orderNumber,
        code: 'VERIFY_ERROR',
        message,
        redirectUrl: buildPaymentResultRedirectUrl({
          status: 'under_review',
          orderId: orderIdStr,
          orderNumber: order.orderNumber,
          code: 'VERIFY_ERROR',
          message,
        }),
      };
    }

    // Amount or Terminal Mismatch -> Immediate automatic ReverseTransaction + under_review
    if (verifyResult.amountMismatch || verifyResult.terminalMismatch) {
      logger.error(
        {
          orderId: orderIdStr,
          resNum,
          refNum,
          expectedAmountRial: lockedPayment.amountRial,
          verifiedAmountRial: verifyResult.verifiedAmountRial,
        },
        'SEP Verify amount/terminal mismatch — initiating ReverseTransaction'
      );

      const reverseResult = await paymentGatewayService.reverseTransaction({ refNum: refNum! });
      const now = new Date();

      await PaymentModel.updateOne(
        { _id: payment._id },
        {
          $set: {
            status: reverseResult.ok ? 'reversed' : 'failed',
            gatewayMessage: verifyResult.resultDescription,
            rawVerifyResponse: verifyResult.rawResponse,
            rawReverseResponse: reverseResult.rawResponse,
            reversedAt: reverseResult.ok ? now : null,
          },
        }
      );

      await OrderModel.updateOne(
        { _id: order._id },
        {
          $set: {
            status: 'under_review',
            adminNote: `عدم تطابق مبلغ/ترمینال تاییدشده (${verifyResult.verifiedAmountRial} ریال در برابر ${lockedPayment.amountRial} ریال). نتیجه برگشت خودکار: ${reverseResult.ok ? 'موفق' : 'نیازمند پیگیری'}`,
          },
        }
      );

      const message =
        'مبلغ تراکنش با مبلغ سفارش همخوانی نداشت؛ درخواست بازگشت وجه به صورت خودکار ارسال شد.';
      return {
        status: 'under_review',
        orderId: orderIdStr,
        orderNumber: order.orderNumber,
        refNum,
        code: 'AMOUNT_MISMATCH',
        message,
        redirectUrl: buildPaymentResultRedirectUrl({
          status: 'under_review',
          orderId: orderIdStr,
          orderNumber: order.orderNumber,
          refNum,
          code: 'AMOUNT_MISMATCH',
          message,
        }),
      };
    }

    if (!verifyResult.ok) {
      await PaymentModel.updateOne(
        { _id: payment._id },
        {
          $set: {
            status: 'failed',
            gatewayStatusCode:
              verifyResult.resultCode !== null
                ? String(verifyResult.resultCode)
                : lockedPayment.gatewayStatusCode,
            gatewayMessage: verifyResult.resultDescription,
            rawVerifyResponse: verifyResult.rawResponse,
          },
        }
      );

      if (order.status === 'pending') {
        await OrderModel.updateOne(
          { _id: order._id, status: 'pending' },
          { $set: { status: 'failed' } }
        );
      }

      return {
        status: 'failed',
        orderId: orderIdStr,
        orderNumber: order.orderNumber,
        code: 'VERIFY_FAILED',
        message: verifyResult.resultDescription,
        redirectUrl: buildPaymentResultRedirectUrl({
          status: 'failed',
          orderId: orderIdStr,
          orderNumber: order.orderNumber,
          code: 'VERIFY_FAILED',
          message: verifyResult.resultDescription,
        }),
      };
    }

    // Verified successfully! Fulfill order, grant enrollments, consume coupon, clear cart.
    // If fulfillment fails unexpectedly, automatically reverse transaction so user isn't charged without access.
    try {
      const paidAt = new Date();

      await PaymentModel.updateOne(
        { _id: payment._id },
        {
          $set: {
            status: 'paid',
            verifiedAt: paidAt,
            rrn: verifyResult.rrn || lockedPayment.rrn || null,
            traceNo: verifyResult.traceNo || lockedPayment.traceNo || null,
            maskedCardPan: verifyResult.maskedCardPan || lockedPayment.maskedCardPan || null,
            hashedCardPan: verifyResult.hashedCardPan || lockedPayment.hashedCardPan || null,
            gatewayStatusCode: '0',
            gatewayMessage: verifyResult.resultDescription,
            rawVerifyResponse: verifyResult.rawResponse,
          },
        }
      );

      order.status = 'paid';
      order.paidAt = paidAt;
      await order.save();

      await this.grantEnrollmentsForOrder(order.toObject());

      if (order.couponId) {
        const consumed = await couponService.consumeUsageAtomically(order.couponId);
        if (!consumed) {
          logger.warn(
            { orderId: orderIdStr, couponId: order.couponId.toString() },
            'Coupon usage limit reached during concurrent paid callback'
          );
        }
      }

      await cartService.clearCart(order.userId.toString()).catch((cartErr) => {
        logger.warn({ cartErr, orderId: orderIdStr }, 'Non-fatal error clearing cart after paid order');
      });

      await notifyOrderPaid(order);

      const message = 'پرداخت شما با موفقیت انجام و تایید شد. دسترسی شما به دوره‌ها فعال است.';
      return {
        status: 'success',
        orderId: orderIdStr,
        orderNumber: order.orderNumber,
        refNum,
        message,
        redirectUrl: buildPaymentResultRedirectUrl({
          status: 'success',
          orderId: orderIdStr,
          orderNumber: order.orderNumber,
          refNum,
        }),
      };
    } catch (fulfillErr) {
      logger.error(
        { err: fulfillErr, orderId: orderIdStr, refNum },
        'Post-verify fulfillment failed — triggering automatic ReverseTransaction'
      );

      const reverseResult = await paymentGatewayService.reverseTransaction({ refNum: refNum! });
      const now = new Date();

      await PaymentModel.updateOne(
        { _id: payment._id },
        {
          $set: {
            status: reverseResult.ok ? 'reversed' : 'failed',
            gatewayMessage: 'خطا در فعال‌سازی سفارش پس از تایید بانک — درخواست برگشت تراکنش ارسال شد.',
            rawVerifyResponse: verifyResult.rawResponse,
            rawReverseResponse: reverseResult.rawResponse,
            reversedAt: reverseResult.ok ? now : null,
          },
        }
      );

      await OrderModel.updateOne(
        { _id: order._id },
        {
          $set: {
            status: 'under_review',
            adminNote: `خطا در فعال‌سازی دوره‌ها پس از وریفای موفق. نتیجه برگشت خودکار: ${reverseResult.ok ? 'موفق' : 'نیازمند بررسی دستی'}`,
          },
        }
      );

      const message =
        'در ثبت نهایی سفارش خطایی رخ داد و درخواست بازگشت وجه ارسال شد. در صورت نیاز با پشتیبانی تماس بگیرید.';
      return {
        status: 'under_review',
        orderId: orderIdStr,
        orderNumber: order.orderNumber,
        refNum,
        code: 'FULFILLMENT_REVERSED',
        message,
        redirectUrl: buildPaymentResultRedirectUrl({
          status: 'under_review',
          orderId: orderIdStr,
          orderNumber: order.orderNumber,
          refNum,
          code: 'FULFILLMENT_REVERSED',
          message,
        }),
      };
    }
  }
}

export const checkoutService = new CheckoutService();
