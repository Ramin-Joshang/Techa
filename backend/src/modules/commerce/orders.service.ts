import { Types } from 'mongoose';
import {
  AccountOrderListQuery,
  AdminOrderListQuery,
  AdminSalesStatsDto,
  AdminUpdateOrderStatusRequest,
  PaymentAttemptAdminDto,
} from '@techa/shared';
import { OrderModel, OrderRaw } from '../../models/order.model';
import { PaymentModel, PaymentRaw } from '../../models/payment.model';
import { UserModel } from '../../models/user.model';
import { CourseEnrollmentModel } from '../../models/course-enrollment.model';
import { NotFoundError } from '../../core/errors/app-error';
import { escapeRegex } from '../../core/utils/regex';
import { enrollmentService } from '../learning/enrollment.service';
import { AuthenticatedAdminActor } from '../admin/authz/permissions.middleware';
import { adminAuditService } from '../admin/audit/audit.service';
import { RequestAuditContext } from '../admin/media/media.service';
import { toOrderDto, toPaymentSummaryDto } from './checkout.service';
import { notificationService } from '../notifications/notification.service';

function toAdminPaymentDto(doc: PaymentRaw | any): PaymentAttemptAdminDto {
  return {
    ...toPaymentSummaryDto(doc),
    token: doc.token ?? null,
    gatewayUrl: doc.gatewayUrl ?? null,
    rawCallbackPayload:
      doc.rawCallbackPayload && typeof doc.rawCallbackPayload === 'object'
        ? (doc.rawCallbackPayload as Record<string, unknown>)
        : null,
    rawVerifyResponse:
      doc.rawVerifyResponse && typeof doc.rawVerifyResponse === 'object'
        ? (doc.rawVerifyResponse as Record<string, unknown>)
        : null,
    rawReverseResponse:
      doc.rawReverseResponse && typeof doc.rawReverseResponse === 'object'
        ? (doc.rawReverseResponse as Record<string, unknown>)
        : null,
  };
}

/**
 * Computes the start of the current calendar month (UTC / Gregorian start of month,
 * or 30-day window fallback) cleanly without external date dependencies.
 */
function getStartOfCurrentMonthDate(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
}

export class OrdersService {
  // ===========================================================================
  // Student Account Orders (Strict Anti-IDOR userId ownership)
  // ===========================================================================

  public async listStudentOrders(userId: string, query: AccountOrderListQuery) {
    const filter: Record<string, unknown> = {
      userId: new Types.ObjectId(userId),
    };
    if (query.status) {
      filter.status = query.status;
    }

    const page = query.page || 1;
    const limit = query.limit || 15;
    const skip = (page - 1) * limit;

    const [total, orders] = await Promise.all([
      OrderModel.countDocuments(filter),
      OrderModel.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean<OrderRaw[]>(),
    ]);

    const orderIds = (orders || []).map((o) => o._id);
    const payments =
      orderIds.length > 0
        ? await PaymentModel.find({ orderId: { $in: orderIds } })
            .sort({ createdAt: -1 })
            .lean<PaymentRaw[]>()
        : [];

    const latestPaymentByOrder = new Map<string, PaymentRaw>();
    for (const p of payments) {
      const oId = p.orderId.toString();
      if (!latestPaymentByOrder.has(oId)) {
        latestPaymentByOrder.set(oId, p);
      }
    }

    return {
      items: (orders || []).map((order) =>
        toOrderDto(order, latestPaymentByOrder.get(order._id.toString()) || null)
      ),
      total: total || 0,
      page,
      limit,
      totalPages: Math.ceil((total || 0) / limit) || 1,
    };
  }

  public async getStudentOrderById(userId: string, orderId: string) {
    if (!Types.ObjectId.isValid(orderId)) {
      throw new NotFoundError('سفارش مورد نظر یافت نشد.');
    }

    const order = await OrderModel.findOne({
      _id: new Types.ObjectId(orderId),
      userId: new Types.ObjectId(userId),
    }).lean<OrderRaw>();

    if (!order) {
      throw new NotFoundError('سفارش مورد نظر یافت نشد.');
    }

    const [payments, user] = await Promise.all([
      PaymentModel.find({ orderId: order._id }).sort({ createdAt: -1 }).lean<PaymentRaw[]>(),
      UserModel.findById(order.userId)
        .select({ firstName: 1, lastName: 1, phoneE164: 1 })
        .lean(),
    ]);

    const latestPayment = payments[0] || null;
    return {
      order: toOrderDto(order, latestPayment),
      payments: payments.map(toPaymentSummaryDto),
      buyer: user
        ? {
            fullName:
              [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || 'کاربر تکا',
            phone: user.phoneE164 || null,
          }
        : null,
    };
  }

  // ===========================================================================
  // Admin Orders & Sales Analytics
  // ===========================================================================

  public async getSalesStats(): Promise<AdminSalesStatsDto> {
    const monthStart = getStartOfCurrentMonthDate();

    const [paidAgg, monthAgg, statusCounts] = await Promise.all([
      OrderModel.aggregate([
        { $match: { status: 'paid' } },
        {
          $group: {
            _id: null,
            totalRevenueToman: { $sum: '$finalAmount' },
            paidOrdersCount: { $sum: 1 },
            totalCourseDiscount: { $sum: '$courseDiscountAmount' },
            totalCouponDiscount: { $sum: '$couponDiscountAmount' },
          },
        },
      ]),
      OrderModel.aggregate([
        {
          $match: {
            status: 'paid',
            $or: [{ paidAt: { $gte: monthStart } }, { createdAt: { $gte: monthStart } }],
          },
        },
        {
          $group: {
            _id: null,
            currentMonthRevenueToman: { $sum: '$finalAmount' },
          },
        },
      ]),
      OrderModel.aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const countByStatus = new Map<string, number>();
    for (const row of statusCounts || []) {
      countByStatus.set(String(row._id), Number(row.count) || 0);
    }

    const paid = paidAgg?.[0] || {};
    const month = monthAgg?.[0] || {};
    const totalCourseDiscount = Number(paid.totalCourseDiscount) || 0;
    const totalCouponDiscount = Number(paid.totalCouponDiscount) || 0;

    return {
      totalRevenueToman: Number(paid.totalRevenueToman) || 0,
      currentMonthRevenueToman: Number(month.currentMonthRevenueToman) || 0,
      paidOrdersCount: Number(paid.paidOrdersCount) || 0,
      pendingOrdersCount: countByStatus.get('pending') || 0,
      failedOrdersCount: countByStatus.get('failed') || 0,
      underReviewOrdersCount: countByStatus.get('under_review') || 0,
      totalDiscountToman: totalCourseDiscount + totalCouponDiscount,
      totalCouponDiscountToman: totalCouponDiscount,
    };
  }

  public async listAdminOrders(query: AdminOrderListQuery) {
    const filter: Record<string, unknown> = {};

    if (query.status) {
      filter.status = query.status;
    }

    if (query.dateFrom || query.dateTo) {
      const createdAtFilter: Record<string, Date> = {};
      if (query.dateFrom) {
        const from = new Date(query.dateFrom);
        if (!Number.isNaN(from.getTime())) {
          createdAtFilter.$gte = from;
        }
      }
      if (query.dateTo) {
        const to = new Date(query.dateTo);
        if (!Number.isNaN(to.getTime())) {
          // Include end of day if date-only string provided
          if (query.dateTo.length <= 10) {
            to.setUTCHours(23, 59, 59, 999);
          }
          createdAtFilter.$lte = to;
        }
      }
      if (Object.keys(createdAtFilter).length > 0) {
        filter.createdAt = createdAtFilter;
      }
    }

    if (query.q && query.q.trim()) {
      const term = query.q.trim();
      const regex = new RegExp(escapeRegex(term), 'i');
      const digitsOnly = term.replace(/\D/g, '');
      const e164Search =
        digitsOnly.startsWith('09') && digitsOnly.length >= 4
          ? `+98${digitsOnly.slice(1)}`
          : null;

      const userOrConditions: Record<string, unknown>[] = [
        { phoneE164: { $regex: regex } },
        { firstName: { $regex: regex } },
        { lastName: { $regex: regex } },
      ];
      if (e164Search) {
        userOrConditions.push({ phoneE164: { $regex: new RegExp(escapeRegex(e164Search), 'i') } });
      }

      const [matchedUsers, matchedPayments] = await Promise.all([
        UserModel.find({ $or: userOrConditions })
          .select({ _id: 1 })
          .limit(200)
          .lean(),
        PaymentModel.find({
          $or: [
            { refNum: { $regex: regex } },
            { resNum: { $regex: regex } },
            { rrn: { $regex: regex } },
            { traceNo: { $regex: regex } },
          ],
        })
          .select({ orderId: 1 })
          .limit(200)
          .lean(),
      ]);

      const orConditions: Record<string, unknown>[] = [
        { orderNumber: { $regex: regex } },
        { couponCode: { $regex: regex } },
        { 'items.courseTitle': { $regex: regex } },
      ];

      if (matchedUsers.length > 0) {
        orConditions.push({ userId: { $in: matchedUsers.map((u) => u._id) } });
      }
      if (matchedPayments.length > 0) {
        orConditions.push({ _id: { $in: matchedPayments.map((p) => p.orderId) } });
      }

      filter.$or = orConditions;
    }

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const [total, orders, stats] = await Promise.all([
      OrderModel.countDocuments(filter),
      OrderModel.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean<OrderRaw[]>(),
      this.getSalesStats(),
    ]);

    const orderIds = (orders || []).map((o) => o._id);
    const userIds = Array.from(new Set((orders || []).map((o) => o.userId.toString()))).map(
      (id) => new Types.ObjectId(id)
    );

    const [users, payments] = await Promise.all([
      userIds.length > 0
        ? UserModel.find({ _id: { $in: userIds } })
            .select({ _id: 1, firstName: 1, lastName: 1, phoneE164: 1 })
            .lean()
        : [],
      orderIds.length > 0
        ? PaymentModel.find({ orderId: { $in: orderIds } })
            .sort({ createdAt: -1 })
            .lean<PaymentRaw[]>()
        : [],
    ]);

    const userById = new Map<string, any>();
    for (const u of users || []) {
      userById.set(u._id.toString(), u);
    }

    const latestPaymentByOrder = new Map<string, PaymentRaw>();
    for (const p of payments || []) {
      const oId = p.orderId.toString();
      if (!latestPaymentByOrder.has(oId)) {
        latestPaymentByOrder.set(oId, p);
      }
    }

    const items = (orders || []).map((order) => {
      const user = userById.get(order.userId.toString());
      return {
        ...toOrderDto(order, latestPaymentByOrder.get(order._id.toString()) || null),
        adminNote: order.adminNote ?? null,
        customer: user
          ? {
              id: user._id.toString(),
              fullName:
                [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || 'کاربر تکا',
              phone: user.phoneE164 || null,
            }
          : null,
      };
    });

    return {
      items,
      stats,
      total: total || 0,
      page,
      limit,
      totalPages: Math.ceil((total || 0) / limit) || 1,
    };
  }

  public async getAdminOrderById(orderId: string) {
    if (!Types.ObjectId.isValid(orderId)) {
      throw new NotFoundError('سفارش مورد نظر یافت نشد.');
    }

    const order = await OrderModel.findById(orderId).lean<OrderRaw>();
    if (!order) {
      throw new NotFoundError('سفارش مورد نظر یافت نشد.');
    }

    const [user, payments, enrollments] = await Promise.all([
      UserModel.findById(order.userId)
        .select({ _id: 1, firstName: 1, lastName: 1, phoneE164: 1, status: 1 })
        .lean(),
      PaymentModel.find({ orderId: order._id }).sort({ createdAt: -1 }).lean<PaymentRaw[]>(),
      CourseEnrollmentModel.find({
        userId: order.userId,
        courseId: { $in: order.items.map((i) => i.courseId) },
      })
        .select({ courseId: 1, status: 1, enrolledAt: 1, source: 1 })
        .lean(),
    ]);

    return {
      order: {
        ...toOrderDto(order, payments[0] || null),
        adminNote: order.adminNote ?? null,
      },
      customer: user
        ? {
            id: user._id.toString(),
            fullName:
              [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || 'کاربر تکا',
            phone: user.phoneE164 || null,
            status: user.status,
          }
        : null,
      payments: payments.map(toAdminPaymentDto),
      enrollments: (enrollments || []).map((e) => ({
        courseId: e.courseId.toString(),
        status: e.status,
        source: e.source,
        enrolledAt: e.enrolledAt ? new Date(e.enrolledAt).toISOString() : null,
      })),
    };
  }

  public async updateAdminOrderStatus(
    orderId: string,
    dto: AdminUpdateOrderStatusRequest,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ) {
    if (!Types.ObjectId.isValid(orderId)) {
      throw new NotFoundError('سفارش مورد نظر یافت نشد.');
    }

    const order = await OrderModel.findById(orderId);
    if (!order) {
      throw new NotFoundError('سفارش مورد نظر یافت نشد.');
    }

    const previousStatus = order.status;
    const nextStatus = dto.status;
    const now = new Date();

    order.status = nextStatus;
    if (dto.adminNote !== undefined) {
      order.adminNote = dto.adminNote.trim() || null;
    }

    if (nextStatus === 'paid' && !order.paidAt) {
      order.paidAt = now;
    } else if (nextStatus === 'cancelled') {
      order.cancelledAt = now;
    } else if (nextStatus === 'refunded') {
      order.refundedAt = now;
    }

    await order.save();

    // Sync CourseEnrollments strictly with new order status
    if (nextStatus === 'paid') {
      for (const item of order.items) {
        await enrollmentService.grantEnrollment({
          userId: order.userId.toString(),
          courseId: item.courseId.toString(),
          source: 'admin_grant',
          orderId: order._id.toString(),
          paidAmount: item.paidPrice,
          grantedBy: actor.objectId,
        });
      }

      if (previousStatus !== 'paid') {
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
          title: `سفارش ${order.orderNumber} تایید و فعال شد`,
          message: `دسترسی شما به ${coursesLabel} فعال شده است و می‌توانید یادگیری را آغاز کنید.`,
          actionUrl: '/account/courses',
          actionLabel: 'مشاهده دوره‌های من',
          metadata: {
            orderId: order._id,
          },
        });
      }
    } else if (nextStatus === 'cancelled' || nextStatus === 'refunded') {
      const courseIds = order.items.map((item) => item.courseId);
      await CourseEnrollmentModel.updateMany(
        {
          userId: order.userId,
          courseId: { $in: courseIds },
          status: 'active',
        },
        {
          $set: { status: 'revoked', revokedAt: now },
        }
      );
    }

    await adminAuditService.record({
      actorUserId: actor.objectId,
      actorRole: actor.primaryRole,
      action: 'update',
      resourceType: 'order',
      resourceId: order._id.toString(),
      result: 'success',
      requestId: ctx.requestId,
      changedFields: ['status', ...(dto.adminNote !== undefined ? ['adminNote'] : [])],
      changeSummary: `تغییر وضعیت سفارش ${order.orderNumber} از ${previousStatus} به ${nextStatus}${dto.adminNote ? ` (${dto.adminNote})` : ''}`,
      ipHash: ctx.ipHash,
      userAgent: ctx.userAgent,
    });

    return this.getAdminOrderById(order._id.toString());
  }
}

export const ordersService = new OrdersService();
