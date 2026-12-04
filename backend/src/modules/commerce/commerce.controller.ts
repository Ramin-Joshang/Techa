import crypto from 'node:crypto';
import { Request, Response } from 'express';
import {
  AccountOrderListQuerySchema,
  AddCartItemRequestSchema,
  AdminCouponListQuerySchema,
  AdminCreateCouponDtoSchema,
  AdminOrderListQuerySchema,
  AdminToggleCouponDtoSchema,
  AdminUpdateCouponDtoSchema,
  AdminUpdateOrderStatusRequestSchema,
  CartCourseIdParamSchema,
  CheckoutCreateRequestSchema,
  CheckoutPreviewRequestSchema,
  CouponIdParamSchema,
  OrderIdParamSchema,
} from '@techa/shared';
import { sendSuccess } from '../../core/utils/api-response';
import { NotFoundError } from '../../core/errors/app-error';
import { hashIpAddress } from '../auth/auth.security';
import { extractAdminActor } from '../admin/authz/permissions.middleware';
import { RequestAuditContext } from '../admin/media/media.service';
import { PaymentModel } from '../../models/payment.model';
import { cartService } from './cart.service';
import { couponService } from './coupon.service';
import { checkoutService } from './checkout.service';
import { ordersService } from './orders.service';
import { paymentGatewayService } from './payment-gateway.service';

function buildAuditContext(req: Request): RequestAuditContext {
  return {
    requestId: req.id ? String(req.id) : 'unknown',
    ipHash: hashIpAddress(req.ip),
    userAgent: req.get('user-agent') || null,
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export class CommerceController {
  // ===========================================================================
  // 1. Student Cart
  // ===========================================================================

  public getCart = async (req: Request, res: Response): Promise<void> => {
    const cart = await cartService.getCart(req.user._id.toString());
    sendSuccess(res, cart, 200);
  };

  public addToCart = async (req: Request, res: Response): Promise<void> => {
    const { courseId } = AddCartItemRequestSchema.parse(req.body);
    const result = await cartService.addItem(req.user._id.toString(), courseId);
    sendSuccess(
      res,
      result.cart,
      result.alreadyInCart ? 200 : 201,
      result.alreadyInCart
        ? 'این دوره هم‌اکنون در سبد خرید شما موجود است.'
        : 'دوره با موفقیت به سبد خرید اضافه شد.'
    );
  };

  public removeFromCart = async (req: Request, res: Response): Promise<void> => {
    const { courseId } = CartCourseIdParamSchema.parse(req.params);
    const cart = await cartService.removeItem(req.user._id.toString(), courseId);
    sendSuccess(res, cart, 200, 'دوره از سبد خرید حذف شد.');
  };

  public clearCart = async (req: Request, res: Response): Promise<void> => {
    const cart = await cartService.clearCart(req.user._id.toString());
    sendSuccess(res, cart, 200, 'سبد خرید با موفقیت خالی شد.');
  };

  // ===========================================================================
  // 2. Checkout & Retry Payment
  // ===========================================================================

  public previewCheckout = async (req: Request, res: Response): Promise<void> => {
    const body = CheckoutPreviewRequestSchema.parse(req.body || {});
    const preview = await checkoutService.previewCheckout(
      req.user._id.toString(),
      body.couponCode
    );
    sendSuccess(res, preview, 200);
  };

  public createCheckout = async (req: Request, res: Response): Promise<void> => {
    const body = CheckoutCreateRequestSchema.parse(req.body || {});
    const result = await checkoutService.createOrderAndStartPayment(
      req.user._id.toString(),
      body.couponCode
    );
    sendSuccess(
      res,
      result,
      201,
      result.mode === 'free'
        ? 'ثبت‌نام شما با موفقیت انجام شد و دسترسی به دوره‌ها فعال گردید.'
        : 'سفارش ایجاد شد. در حال انتقال به درگاه پرداخت سامان...'
    );
  };

  public retryOrderPayment = async (req: Request, res: Response): Promise<void> => {
    const { orderId } = OrderIdParamSchema.parse(req.params);
    const result = await checkoutService.retryOrderPayment(req.user._id.toString(), orderId);
    sendSuccess(
      res,
      result,
      200,
      result.mode === 'free'
        ? 'سفارش با موفقیت تکمیل شد و دسترسی به دوره‌ها فعال گردید.'
        : 'تراکنش جدید ایجاد شد. در حال انتقال به درگاه پرداخت سامان...'
    );
  };

  // ===========================================================================
  // 3. SEP Gateway Callback (Public — POST form-urlencoded / JSON / GET query)
  // ===========================================================================

  public handleSepCallback = async (req: Request, res: Response): Promise<void> => {
    const combinedPayload: Record<string, unknown> = {
      ...(typeof req.query === 'object' && req.query ? (req.query as Record<string, unknown>) : {}),
      ...(typeof req.body === 'object' && req.body ? (req.body as Record<string, unknown>) : {}),
    };

    const outcome = await checkoutService.handleSepCallback(combinedPayload);

    const accept = (req.get('accept') || '').toLowerCase();
    const wantsJson =
      req.query.format === 'json' ||
      (accept.includes('application/json') && !accept.includes('text/html'));

    if (wantsJson) {
      sendSuccess(res, outcome, 200, outcome.message);
      return;
    }

    // 303 See Other ensures POST callback redirects cleanly to GET /payment/result
    res.redirect(303, outcome.redirectUrl);
  };

  /**
   * Non-production local SEP Sandbox simulator page.
   * Strictly disabled (returns 404) in production or whenever SEP_SANDBOX_ENABLED !== true.
   */
  public renderSandboxSimulator = async (req: Request, res: Response): Promise<void> => {
    if (!paymentGatewayService.isSandboxEnabled()) {
      throw new NotFoundError('صفحه مورد نظر یافت نشد.');
    }

    const resNum = String(req.body?.ResNum || req.query?.resNum || '').trim();
    const token = String(req.body?.Token || req.query?.token || '').trim();

    const payment = resNum
      ? await PaymentModel.findOne({ resNum }).lean()
      : token
        ? await PaymentModel.findOne({ token }).lean()
        : null;

    if (!payment) {
      throw new NotFoundError('تراکنش شبیه‌ساز یافت نشد.');
    }

    const refNum = `SBXREF_${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const callbackAction = '/api/v1/payments/callback';

    const html = `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>شبیه‌ساز محلی درگاه سامان (غیرتولیدی)</title>
  <style>
    body{font-family:tahoma,sans-serif;background:#0f172a;color:#e2e8f0;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:16px}
    .card{background:#1e293b;border:1px solid #334155;border-radius:16px;padding:24px;max-width:440px;width:100%;box-shadow:0 20px 50px rgba(0,0,0,.4)}
    h1{font-size:18px;margin:0 0 12px}
    .meta{background:#0f172a;border-radius:12px;padding:12px;font-size:13px;line-height:2;margin-bottom:20px}
    .actions{display:flex;gap:12px}
    button{flex:1;padding:12px;border:none;border-radius:10px;font-weight:bold;cursor:pointer;font-size:14px}
    .ok{background:#10b981;color:#fff}
    .cancel{background:#ef4444;color:#fff}
  </style>
</head>
<body>
  <div class="card">
    <h1>شبیه‌ساز محلی درگاه پرداخت سامان (SEP Sandbox)</h1>
    <div class="meta">
      <div><strong>شناسه پیگیری (ResNum):</strong> ${escapeHtml(payment.resNum)}</div>
      <div><strong>مبلغ:</strong> ${escapeHtml(payment.amountToman.toLocaleString('en-US'))} تومان (${escapeHtml(payment.amountRial.toLocaleString('en-US'))} ریال)</div>
    </div>
    <div class="actions">
      <form method="post" action="${callbackAction}" style="flex:1;display:flex">
        <input type="hidden" name="State" value="OK" />
        <input type="hidden" name="Status" value="2" />
        <input type="hidden" name="ResNum" value="${escapeHtml(payment.resNum)}" />
        <input type="hidden" name="RefNum" value="${escapeHtml(refNum)}" />
        <input type="hidden" name="TraceNo" value="100200" />
        <input type="hidden" name="RRN" value="9988776655" />
        <input type="hidden" name="SecurePan" value="621986******8080" />
        <button class="ok" type="submit">پرداخت موفق (تستی)</button>
      </form>
      <form method="post" action="${callbackAction}" style="flex:1;display:flex">
        <input type="hidden" name="State" value="CanceledByUser" />
        <input type="hidden" name="Status" value="1" />
        <input type="hidden" name="ResNum" value="${escapeHtml(payment.resNum)}" />
        <button class="cancel" type="submit">انصراف از پرداخت</button>
      </form>
    </div>
  </div>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.status(200).send(html);
  };

  // ===========================================================================
  // 4. Student Account Orders
  // ===========================================================================

  public listStudentOrders = async (req: Request, res: Response): Promise<void> => {
    const query = AccountOrderListQuerySchema.parse(req.query);
    const result = await ordersService.listStudentOrders(req.user._id.toString(), query);
    sendSuccess(res, result.items, 200, undefined, {
      pagination: {
        page: result.page,
        limit: result.limit,
        totalItems: result.total,
        totalPages: result.totalPages,
        hasNextPage: result.page < result.totalPages,
        hasPreviousPage: result.page > 1,
      },
    });
  };

  public getStudentOrderDetail = async (req: Request, res: Response): Promise<void> => {
    const { orderId } = OrderIdParamSchema.parse(req.params);
    const detail = await ordersService.getStudentOrderById(req.user._id.toString(), orderId);
    sendSuccess(res, detail, 200);
  };

  // ===========================================================================
  // 5. Admin Coupons Management
  // ===========================================================================

  public listAdminCoupons = async (req: Request, res: Response): Promise<void> => {
    const query = AdminCouponListQuerySchema.parse(req.query);
    const result = await couponService.listAdminCoupons(query);
    sendSuccess(res, result.items, 200, undefined, {
      pagination: {
        page: result.page,
        limit: result.limit,
        totalItems: result.total,
        totalPages: result.totalPages,
        hasNextPage: result.page < result.totalPages,
        hasPreviousPage: result.page > 1,
      },
    });
  };

  public getAdminCoupon = async (req: Request, res: Response): Promise<void> => {
    const { couponId } = CouponIdParamSchema.parse(req.params);
    const coupon = await couponService.getAdminCouponById(couponId);
    sendSuccess(res, coupon, 200);
  };

  public createAdminCoupon = async (req: Request, res: Response): Promise<void> => {
    const dto = AdminCreateCouponDtoSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const coupon = await couponService.createAdminCoupon(dto, actor, buildAuditContext(req));
    sendSuccess(res, coupon, 201, 'کد تخفیف با موفقیت ایجاد شد.');
  };

  public updateAdminCoupon = async (req: Request, res: Response): Promise<void> => {
    const { couponId } = CouponIdParamSchema.parse(req.params);
    const dto = AdminUpdateCouponDtoSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const coupon = await couponService.updateAdminCoupon(
      couponId,
      dto,
      actor,
      buildAuditContext(req)
    );
    sendSuccess(res, coupon, 200, 'کد تخفیف با موفقیت به‌روزرسانی شد.');
  };

  public toggleAdminCoupon = async (req: Request, res: Response): Promise<void> => {
    const { couponId } = CouponIdParamSchema.parse(req.params);
    const body = AdminToggleCouponDtoSchema.parse(req.body || {});
    const actor = extractAdminActor(req);
    const coupon = await couponService.toggleAdminCoupon(
      couponId,
      body.isActive,
      actor,
      buildAuditContext(req)
    );
    sendSuccess(
      res,
      coupon,
      200,
      coupon.isActive ? 'کد تخفیف فعال شد.' : 'کد تخفیف غیرفعال شد.'
    );
  };

  public deleteAdminCoupon = async (req: Request, res: Response): Promise<void> => {
    const { couponId } = CouponIdParamSchema.parse(req.params);
    const actor = extractAdminActor(req);
    const result = await couponService.deleteAdminCoupon(couponId, actor, buildAuditContext(req));
    sendSuccess(res, result, 200, 'کد تخفیف با موفقیت حذف شد.');
  };

  // ===========================================================================
  // 6. Admin Orders & Sales Stats
  // ===========================================================================

  public getAdminOrderStats = async (_req: Request, res: Response): Promise<void> => {
    const stats = await ordersService.getSalesStats();
    sendSuccess(res, stats, 200);
  };

  public listAdminOrders = async (req: Request, res: Response): Promise<void> => {
    const query = AdminOrderListQuerySchema.parse(req.query);
    const result = await ordersService.listAdminOrders(query);
    sendSuccess(
      res,
      {
        items: result.items,
        stats: result.stats,
      },
      200,
      undefined,
      {
        pagination: {
          page: result.page,
          limit: result.limit,
          totalItems: result.total,
          totalPages: result.totalPages,
          hasNextPage: result.page < result.totalPages,
          hasPreviousPage: result.page > 1,
        },
      }
    );
  };

  public getAdminOrderDetail = async (req: Request, res: Response): Promise<void> => {
    const { orderId } = OrderIdParamSchema.parse(req.params);
    const detail = await ordersService.getAdminOrderById(orderId);
    sendSuccess(res, detail, 200);
  };

  public updateAdminOrderStatus = async (req: Request, res: Response): Promise<void> => {
    const { orderId } = OrderIdParamSchema.parse(req.params);
    const dto = AdminUpdateOrderStatusRequestSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const updated = await ordersService.updateAdminOrderStatus(
      orderId,
      dto,
      actor,
      buildAuditContext(req)
    );
    sendSuccess(res, updated, 200, 'وضعیت سفارش و دسترسی دوره‌ها با موفقیت به‌روزرسانی شد.');
  };
}

export const commerceController = new CommerceController();
