import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import { UserRole, computeCoursePricing } from '@techa/shared';
import { app } from '../../src/app';
import { validateEnv } from '../../src/core/config/env';
import { authRepository } from '../../src/modules/auth/auth.repository';
import { signAccessToken } from '../../src/modules/auth/auth.security';
import {
  CartModel,
  CouponModel,
  CourseEnrollmentModel,
  CourseModel,
  OrderModel,
  PaymentModel,
  UserModel,
} from '../../src/models';
import { adminAuditService } from '../../src/modules/admin/audit/audit.service';
import { notificationService } from '../../src/modules/notifications/notification.service';
import { enrollmentService } from '../../src/modules/learning/enrollment.service';
import {
  formatSepCellNumber,
  paymentGatewayService,
  tomanToRial,
  translateSepState,
  translateSepVerifyResultCode,
} from '../../src/modules/commerce/payment-gateway.service';
import {
  calculateCouponDiscount,
  distributeCouponAcrossItems,
  normalizeAdminCoursePricing,
} from '../../src/modules/commerce/pricing.helper';

const CSRF_TOKEN = 'c'.repeat(64);

function makeAuthSession(
  overrides: {
    userId?: Types.ObjectId;
    sessionId?: Types.ObjectId;
    roles?: UserRole[];
    firstName?: string;
    lastName?: string;
    phoneE164?: string;
  } = {}
) {
  const userId = overrides.userId || new Types.ObjectId();
  const sessionId = overrides.sessionId || new Types.ObjectId();
  const roles: UserRole[] = overrides.roles || ['student'];

  const userDoc: any = {
    _id: userId,
    phoneE164: overrides.phoneE164 ?? '+989121234567',
    firstName: overrides.firstName ?? 'علی',
    lastName: overrides.lastName ?? 'رضایی',
    roles,
    status: 'active' as const,
    authVersion: 1,
    createdAt: new Date('2026-01-01T00:00:00Z'),
  };

  const sessionDoc: any = {
    _id: sessionId,
    userId,
    revokedAt: null,
    expiresAt: new Date(Date.now() + 3600_000),
    lastUsedAt: new Date(),
  };

  const accessToken = signAccessToken({
    userId: userId.toString(),
    sessionId: sessionId.toString(),
    roles,
  });

  return {
    userId,
    sessionId,
    userDoc,
    sessionDoc,
    cookies: [`techa_at=${accessToken}`, `techa_csrf=${CSRF_TOKEN}`],
    csrfHeader: CSRF_TOKEN,
  };
}

function mockSessions(sessions: Array<ReturnType<typeof makeAuthSession>>) {
  vi.spyOn(authRepository, 'findSessionById').mockImplementation(async (id: any) => {
    const match = sessions.find((s) => s.sessionId.toString() === String(id));
    return match ? match.sessionDoc : null;
  });
  vi.spyOn(authRepository, 'findUserById').mockImplementation(async (id: any) => {
    const match = sessions.find((s) => s.userId.toString() === String(id));
    return match ? match.userDoc : null;
  });
}

function chainableLean<T>(value: T) {
  return {
    select: vi.fn().mockReturnThis(),
    sort: vi.fn().mockReturnThis(),
    skip: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(value),
  } as any;
}

describe('Phase 9 — E-Commerce, SEP Payment Gateway v3.6 & Security Safeguards', () => {
  const originalEnvSnapshot = {
    NODE_ENV: process.env.NODE_ENV,
    SEP_TERMINAL_ID: process.env.SEP_TERMINAL_ID,
    SEP_SANDBOX_ENABLED: process.env.SEP_SANDBOX_ENABLED,
    FRONTEND_ORIGIN: process.env.FRONTEND_ORIGIN,
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.SEP_TERMINAL_ID = '12345678';
    process.env.SEP_SANDBOX_ENABLED = 'false';
    process.env.FRONTEND_ORIGIN = 'https://techa.ir';
    vi.spyOn(adminAuditService, 'record').mockResolvedValue(undefined as any);
    vi.spyOn(notificationService, 'createForUser').mockResolvedValue(null);
  });

  afterEach(() => {
    process.env.NODE_ENV = originalEnvSnapshot.NODE_ENV;
    if (originalEnvSnapshot.SEP_TERMINAL_ID === undefined) {
      delete process.env.SEP_TERMINAL_ID;
    } else {
      process.env.SEP_TERMINAL_ID = originalEnvSnapshot.SEP_TERMINAL_ID;
    }
    if (originalEnvSnapshot.SEP_SANDBOX_ENABLED === undefined) {
      delete process.env.SEP_SANDBOX_ENABLED;
    } else {
      process.env.SEP_SANDBOX_ENABLED = originalEnvSnapshot.SEP_SANDBOX_ENABLED;
    }
    if (originalEnvSnapshot.FRONTEND_ORIGIN === undefined) {
      delete process.env.FRONTEND_ORIGIN;
    } else {
      process.env.FRONTEND_ORIGIN = originalEnvSnapshot.FRONTEND_ORIGIN;
    }
  });

  // ===========================================================================
  // 1. Pricing Math, Currency Conversion & Production Sandbox Lock
  // ===========================================================================
  describe('1. Pricing, Toman-to-Rial Conversion & Production Sandbox Lock', () => {
    it('computes course pricing accurately and validates admin pricing constraints', () => {
      expect(computeCoursePricing({ price: 0, isFree: true })).toEqual({
        price: 0,
        discountPrice: null,
        isFree: true,
        effectivePrice: 0,
        discountPercent: 0,
      });

      expect(computeCoursePricing({ price: 500_000, discountPrice: 350_000, isFree: false })).toEqual({
        price: 500_000,
        discountPrice: 350_000,
        isFree: false,
        effectivePrice: 350_000,
        discountPercent: 30,
      });

      // Invalid discountPrice >= price must throw
      expect(() =>
        normalizeAdminCoursePricing({ price: 200_000, discountPrice: 200_000, isFree: false })
      ).toThrow();
      expect(() =>
        normalizeAdminCoursePricing({ price: 0, isFree: false })
      ).toThrow();

      // Free course clears price and discountPrice
      expect(normalizeAdminCoursePricing({ price: 400_000, discountPrice: 200_000, isFree: true })).toEqual({
        price: 0,
        discountPrice: null,
        isFree: true,
      });
    });

    it('converts Toman to Rial strictly (*10) and formats Iranian mobile numbers for SEP', () => {
      expect(tomanToRial(0)).toBe(0);
      expect(tomanToRial(250_000)).toBe(2_500_000);
      expect(() => tomanToRial(-100)).toThrow();
      expect(() => tomanToRial(12.5)).toThrow();

      expect(formatSepCellNumber('+989121234567')).toBe('9121234567');
      expect(formatSepCellNumber('09121234567')).toBe('9121234567');
      expect(formatSepCellNumber('9121234567')).toBe('9121234567');
      expect(formatSepCellNumber('invalid')).toBeUndefined();
    });

    it('strictly disables SEP_SANDBOX_ENABLED in production even if explicitly set to true', () => {
      const prodEnv = validateEnv({
        NODE_ENV: 'production',
        MONGODB_URI: 'mongodb://localhost:27017/techa_test',
        SEP_SANDBOX_ENABLED: 'true',
      });
      expect(prodEnv.SEP_SANDBOX_ENABLED).toBe(false);
    });

    it('distributes percent/fixed coupon discounts across items without rounding drift', () => {
      const courseA = new Types.ObjectId().toString();
      const courseB = new Types.ObjectId().toString();
      const coupon: any = {
        type: 'percent',
        value: 25,
        maxDiscountAmount: 100_000,
        applicableCourseIds: [],
      };
      const items = [
        { courseId: courseA, price: 300_000, discountPrice: null, effectivePrice: 300_000 },
        { courseId: courseB, price: 200_000, discountPrice: null, effectivePrice: 200_000 },
      ];
      const { discountAmount } = calculateCouponDiscount({ coupon, items });
      // 25% of 500,000 = 125,000 -> capped at 100,000
      expect(discountAmount).toBe(100_000);

      const distributed = distributeCouponAcrossItems({
        items,
        coupon,
        couponDiscountAmount: discountAmount,
      });
      const totalPaid = distributed.reduce((s, i) => s + i.paidPrice, 0);
      expect(totalPaid).toBe(400_000);
    });

    it('returns 404 on sandbox simulator route when sandbox is disabled', async () => {
      process.env.SEP_SANDBOX_ENABLED = 'false';
      const res = await request(app).get('/api/v1/payments/sandbox/pay?resNum=TEST1');
      expect(res.status).toBe(404);
    });
  });

  // ===========================================================================
  // 2. SEP Gateway Service Protocol (Token, neo-pg X-IPG-Url, Verify, Reverse)
  // ===========================================================================
  describe('2. SEP PaymentGatewayService Protocol v3.6 + neo-pg', () => {
    it('sends exact SEP v3.6 token request JSON and honors trusted X-IPG-Url header', async () => {
      const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(JSON.stringify({ status: 1, token: 'SEP_TOK_XYZ' }), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'X-IPG-Url': 'https://neo-pg.sep.ir/onlinepg/onlinepg',
          },
        })
      );

      const result = await paymentGatewayService.requestToken({
        amountRial: 1_500_000,
        resNum: 'SEP_RES_001',
        redirectUrl: 'https://techa.ir/api/v1/payments/callback',
        cellNumber: '+989123456789',
      });

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [, init] = fetchMock.mock.calls[0];
      const sentBody = JSON.parse(String(init?.body));
      expect(sentBody).toEqual({
        action: 'token',
        TerminalId: '12345678',
        Amount: 1_500_000,
        ResNum: 'SEP_RES_001',
        RedirectUrl: 'https://techa.ir/api/v1/payments/callback',
        TokenExpiryInMin: 20,
        CellNumber: '9123456789',
      });

      expect(result.token).toBe('SEP_TOK_XYZ');
      expect(result.gatewayUrl).toBe('https://neo-pg.sep.ir/onlinepg/onlinepg');
      expect(result.redirect.formFields).toEqual({ Token: 'SEP_TOK_XYZ' });
    });

    it('ignores untrusted X-IPG-Url header to prevent open-redirect injection', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(JSON.stringify({ status: 1, token: 'SEP_TOK_SAFE' }), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'X-IPG-Url': 'https://evil.example.com/phish',
          },
        })
      );

      const result = await paymentGatewayService.requestToken({
        amountRial: 100_000,
        resNum: 'SEP_RES_002',
        redirectUrl: 'https://techa.ir/api/v1/payments/callback',
      });

      expect(result.gatewayUrl).toBe('https://sep.shaparak.ir/OnlinePG/OnlinePG');
    });

    it('retries VerifyTransaction ONLY on network errors and detects OrginalAmount mismatch', async () => {
      const netErr = new TypeError('fetch failed');
      const fetchMock = vi
        .spyOn(globalThis, 'fetch')
        .mockRejectedValueOnce(netErr)
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              Success: true,
              ResultCode: 0,
              ResultDescription: 'عملیات با موفقیت انجام شد',
              TransactionDetail: {
                OrginalAmount: 1_000_000,
                AffectiveAmount: 1_000_000,
                TerminalNumber: 12345678,
                RRN: '14226761817',
                StraceNo: '100428',
                MaskedPan: '621986******8080',
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );

      const mismatchResult = await paymentGatewayService.verifyTransaction({
        refNum: 'REF_MISMATCH_1',
        expectedAmountRial: 2_000_000, // expects 2M Rial, bank returned 1M Rial
      });

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(mismatchResult.ok).toBe(false);
      expect(mismatchResult.amountMismatch).toBe(true);
      expect(mismatchResult.verifiedAmountRial).toBe(1_000_000);
    });

    it('does NOT retry VerifyTransaction on SEP business error (ResultCode < 0)', async () => {
      const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            Success: false,
            ResultCode: -2,
            ResultDescription: 'تراکنش یافت نشد',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

      const res = await paymentGatewayService.verifyTransaction({
        refNum: 'REF_NOT_FOUND',
        expectedAmountRial: 500_000,
      });

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(res.ok).toBe(false);
      expect(res.resultCode).toBe(-2);
      expect(translateSepState('CanceledByUser', '1')).toContain('لغو');
      expect(translateSepVerifyResultCode(-6)).toContain('۳۰');
    });
  });

  // ===========================================================================
  // 3. Cart API & Free / 100%-Discounted Checkout -> Immediate Enrollment
  // ===========================================================================
  describe('3. Cart & Free Checkout Flow', () => {
    it('blocks adding an already-enrolled course to cart with 409', async () => {
      const student = makeAuthSession();
      mockSessions([student]);
      const courseId = new Types.ObjectId();

      vi.spyOn(CourseModel, 'findOne').mockReturnValueOnce(
        chainableLean({ _id: courseId, title: 'دوره پایتون' })
      );
      vi.spyOn(enrollmentService, 'hasActiveCoursePurchase').mockResolvedValueOnce(true);

      const res = await request(app)
        .post('/api/v1/cart/items')
        .set('Cookie', student.cookies)
        .set('x-csrf-token', student.csrfHeader)
        .send({ courseId: courseId.toString() });

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
    });

    it('completes a 0-Toman (100% coupon) checkout immediately, grants enrollment, and clears cart', async () => {
      const student = makeAuthSession();
      mockSessions([student]);
      const courseId = new Types.ObjectId();
      const couponId = new Types.ObjectId();
      const orderId = new Types.ObjectId();

      vi.spyOn(CartModel, 'findOne').mockReturnValue(
        chainableLean({
          userId: student.userId,
          items: [{ courseId, addedAt: new Date() }],
          updatedAt: new Date(),
        })
      );
      vi.spyOn(CourseModel, 'find').mockReturnValue(
        chainableLean([
          {
            _id: courseId,
            slug: 'js-mastery',
            title: 'دوره جامع جاوااسکریپت',
            summary: 'خلاصه',
            level: 'intermediate',
            price: 400_000,
            discountPrice: 300_000,
            isFree: false,
          },
        ])
      );
      vi.spyOn(CourseEnrollmentModel, 'find').mockReturnValue(chainableLean([]));

      vi.spyOn(CouponModel, 'findOne').mockReturnValue(
        chainableLean({
          _id: couponId,
          code: 'FREE100',
          type: 'percent',
          value: 100,
          maxDiscountAmount: null,
          minOrderAmount: 0,
          usageLimit: 10,
          usedCount: 0,
          perUserLimit: 1,
          applicableCourseIds: [],
          startsAt: null,
          expiresAt: null,
          isActive: true,
        })
      );
      vi.spyOn(OrderModel, 'countDocuments').mockResolvedValue(0);
      vi.spyOn(CouponModel, 'findOneAndUpdate').mockResolvedValue({ _id: couponId, usedCount: 1 } as any);

      const createdOrderDoc: any = {
        _id: orderId,
        orderNumber: 'TCH-20261204-ABCDEF',
        userId: student.userId,
        items: [
          {
            courseId,
            courseSlug: 'js-mastery',
            courseTitle: 'دوره جامع جاوااسکریپت',
            originalPrice: 400_000,
            paidPrice: 0,
          },
        ],
        subtotalAmount: 400_000,
        courseDiscountAmount: 100_000,
        couponId,
        couponCode: 'FREE100',
        couponDiscountAmount: 300_000,
        finalAmount: 0,
        status: 'pending',
        paidAt: null,
        save: vi.fn().mockResolvedValue(true),
        toObject() {
          return { ...this };
        },
      };
      vi.spyOn(OrderModel, 'create').mockResolvedValue(createdOrderDoc);
      const grantSpy = vi.spyOn(enrollmentService, 'grantEnrollment').mockResolvedValue({} as any);
      const clearSpy = vi.spyOn(CartModel, 'updateOne').mockResolvedValue({ modifiedCount: 1 } as any);

      const res = await request(app)
        .post('/api/v1/checkout/create')
        .set('Cookie', student.cookies)
        .set('x-csrf-token', student.csrfHeader)
        .send({ couponCode: 'free100' });

      expect(res.status).toBe(201);
      expect(res.body.data.mode).toBe('free');
      expect(res.body.data.order.status).toBe('paid');
      expect(res.body.data.order.finalAmount).toBe(0);
      expect(grantSpy).toHaveBeenCalledTimes(1);
      expect(grantSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: student.userId.toString(),
          courseId: courseId.toString(),
          orderId: orderId.toString(),
          paidAmount: 0,
        })
      );
      expect(clearSpy).toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // 4. Paid SEP Callback: Success, Cancel, Anti-Double-Spending, Race Lock, Auto-Reverse
  // ===========================================================================
  describe('4. SEP Callback Verification, Anti-Double-Spending, Race Lock & Auto-Reverse', () => {
    it('verifies valid SEP callback (form-urlencoded), activates enrollment, clears cart, and redirects 303', async () => {
      const userId = new Types.ObjectId();
      const courseId = new Types.ObjectId();
      const orderId = new Types.ObjectId();
      const paymentId = new Types.ObjectId();
      const resNum = 'SEP_RES_SUCCESS_1';
      const refNum = 'DIGITAL_RECEIPT_UNIQUE_1';

      const paymentDoc: any = {
        _id: paymentId,
        orderId,
        userId,
        gateway: 'sep',
        amountToman: 250_000,
        amountRial: 2_500_000,
        resNum,
        status: 'pending',
      };

      const orderDoc: any = {
        _id: orderId,
        orderNumber: 'TCH-20261204-111111',
        userId,
        items: [
          {
            courseId,
            courseSlug: 'node-pro',
            courseTitle: 'دوره حرفه‌ای Node.js',
            originalPrice: 250_000,
            paidPrice: 250_000,
          },
        ],
        subtotalAmount: 250_000,
        courseDiscountAmount: 0,
        couponId: null,
        couponCode: null,
        couponDiscountAmount: 0,
        finalAmount: 250_000,
        status: 'pending',
        save: vi.fn().mockResolvedValue(true),
        toObject() {
          return { ...this };
        },
      };

      // 1st findOne: by resNum; 2nd findOne: duplicate refNum check -> null
      vi.spyOn(PaymentModel, 'findOne')
        .mockResolvedValueOnce(paymentDoc)
        .mockReturnValueOnce(chainableLean(null));

      vi.spyOn(OrderModel, 'findById').mockResolvedValueOnce(orderDoc);
      vi.spyOn(PaymentModel, 'findOneAndUpdate').mockReturnValueOnce(
        chainableLean({ ...paymentDoc, status: 'verifying', refNum })
      );
      vi.spyOn(PaymentModel, 'updateOne').mockResolvedValue({ modifiedCount: 1 } as any);
      vi.spyOn(CartModel, 'updateOne').mockResolvedValue({ modifiedCount: 1 } as any);

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            Success: true,
            ResultCode: 0,
            ResultDescription: 'عملیات با موفقیت انجام شد',
            TransactionDetail: {
              OrginalAmount: 2_500_000,
              AffectiveAmount: 2_500_000,
              TerminalNumber: 12345678,
              RRN: '14226761817',
              StraceNo: '100428',
              MaskedPan: '621986******8080',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

      const grantSpy = vi.spyOn(enrollmentService, 'grantEnrollment').mockResolvedValue({} as any);

      const res = await request(app)
        .post('/api/v1/payments/callback')
        .type('form')
        .send({
          State: 'OK',
          Status: '2',
          ResNum: resNum,
          RefNum: refNum,
          TraceNo: '100428',
          RRN: '14226761817',
          SecurePan: '621986******8080',
        });

      expect(res.status).toBe(303);
      expect(res.headers.location).toContain('https://techa.ir/payment/result');
      expect(res.headers.location).toContain('status=success');
      expect(res.headers.location).toContain(`refNum=${refNum}`);
      expect(orderDoc.status).toBe('paid');
      expect(grantSpy).toHaveBeenCalledTimes(1);
    });

    it('blocks duplicate RefNum double-spending BEFORE calling VerifyTransaction', async () => {
      const paymentDoc: any = {
        _id: new Types.ObjectId(),
        orderId: new Types.ObjectId(),
        userId: new Types.ObjectId(),
        amountToman: 200_000,
        amountRial: 2_000_000,
        resNum: 'SEP_RES_DBL_2',
        status: 'pending',
      };
      const orderDoc: any = {
        _id: paymentDoc.orderId,
        orderNumber: 'TCH-20261204-222222',
        status: 'pending',
      };

      vi.spyOn(PaymentModel, 'findOne')
        .mockResolvedValueOnce(paymentDoc)
        .mockReturnValueOnce(chainableLean({ _id: new Types.ObjectId() })); // Duplicate RefNum found!

      vi.spyOn(OrderModel, 'findById').mockResolvedValueOnce(orderDoc);
      vi.spyOn(PaymentModel, 'updateOne').mockResolvedValue({ modifiedCount: 1 } as any);
      vi.spyOn(OrderModel, 'updateOne').mockResolvedValue({ modifiedCount: 1 } as any);
      const verifySpy = vi.spyOn(paymentGatewayService, 'verifyTransaction');
      const grantSpy = vi.spyOn(enrollmentService, 'grantEnrollment');

      const res = await request(app)
        .post('/api/v1/payments/callback?format=json')
        .type('form')
        .send({
          State: 'OK',
          Status: '2',
          ResNum: 'SEP_RES_DBL_2',
          RefNum: 'ALREADY_USED_REFNUM',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('failed');
      expect(res.body.data.code).toBe('DUPLICATE_REFNUM');
      expect(verifySpy).not.toHaveBeenCalled();
      expect(grantSpy).not.toHaveBeenCalled();
    });

    it('prevents concurrent race condition: executes VerifyTransaction ONLY ONCE for simultaneous callbacks', async () => {
      const userId = new Types.ObjectId();
      const courseId = new Types.ObjectId();
      const orderId = new Types.ObjectId();
      const paymentId = new Types.ObjectId();
      const resNum = 'SEP_RES_RACE_1';
      const refNum = 'REF_RACE_UNIQUE';

      let currentPaymentStatus: 'pending' | 'verifying' | 'paid' = 'pending';

      const basePayment = {
        _id: paymentId,
        orderId,
        userId,
        amountToman: 100_000,
        amountRial: 1_000_000,
        resNum,
        get status() {
          return currentPaymentStatus;
        },
      };

      const orderDoc: any = {
        _id: orderId,
        orderNumber: 'TCH-20261204-RACE',
        userId,
        items: [
          {
            courseId,
            courseSlug: 'ts-course',
            courseTitle: 'تایپ‌اسکریپت',
            originalPrice: 100_000,
            paidPrice: 100_000,
          },
        ],
        subtotalAmount: 100_000,
        courseDiscountAmount: 0,
        couponId: null,
        couponCode: null,
        couponDiscountAmount: 0,
        finalAmount: 100_000,
        status: 'pending',
        save: vi.fn().mockResolvedValue(true),
        toObject() {
          return { ...this };
        },
      };

      vi.spyOn(PaymentModel, 'findOne').mockImplementation(((query: any) => {
        if (query?.resNum === resNum) return Promise.resolve(basePayment) as any;
        return chainableLean(null);
      }) as any);
      vi.spyOn(OrderModel, 'findById').mockResolvedValue(orderDoc);
      vi.spyOn(PaymentModel, 'findById').mockImplementation(() =>
        chainableLean({ ...basePayment, status: currentPaymentStatus, refNum })
      );

      // Atomic lock simulation: ONLY the first caller sees status === 'pending'
      vi.spyOn(PaymentModel, 'findOneAndUpdate').mockImplementation((() => {
        if (currentPaymentStatus === 'pending') {
          currentPaymentStatus = 'verifying';
          return chainableLean({ ...basePayment, status: 'verifying', refNum });
        }
        return chainableLean(null);
      }) as any);

      vi.spyOn(PaymentModel, 'updateOne').mockImplementation((async (_f: any, upd: any) => {
        if (upd?.$set?.status) currentPaymentStatus = upd.$set.status;
        return { modifiedCount: 1 };
      }) as any);
      vi.spyOn(CartModel, 'updateOne').mockResolvedValue({ modifiedCount: 1 } as any);
      vi.spyOn(enrollmentService, 'grantEnrollment').mockResolvedValue({} as any);

      const verifySpy = vi.spyOn(paymentGatewayService, 'verifyTransaction').mockImplementation(
        async () => {
          await new Promise((r) => setTimeout(r, 30));
          return {
            ok: true,
            amountMismatch: false,
            terminalMismatch: false,
            resultCode: 0,
            resultDescription: 'موفق',
            verifiedAmountRial: 1_000_000,
            affectiveAmountRial: 1_000_000,
            rrn: '111',
            traceNo: '222',
            maskedCardPan: '621986******8080',
            hashedCardPan: null,
            rawResponse: { Success: true, ResultCode: 0 },
          };
        }
      );

      const [res1, res2] = await Promise.all([
        request(app)
          .post('/api/v1/payments/callback?format=json')
          .send({ State: 'OK', Status: '2', ResNum: resNum, RefNum: refNum }),
        request(app)
          .post('/api/v1/payments/callback?format=json')
          .send({ State: 'OK', Status: '2', ResNum: resNum, RefNum: refNum }),
      ]);

      expect(verifySpy).toHaveBeenCalledTimes(1);
      const statuses = [res1.body.data.status, res2.body.data.status].sort();
      expect(statuses).toEqual(['processing', 'success']);
    });

    it('triggers automatic ReverseTransaction and marks order under_review on amount mismatch', async () => {
      const paymentId = new Types.ObjectId();
      const orderId = new Types.ObjectId();
      const paymentDoc: any = {
        _id: paymentId,
        orderId,
        userId: new Types.ObjectId(),
        amountToman: 500_000,
        amountRial: 5_000_000,
        resNum: 'SEP_RES_MISMATCH',
        status: 'pending',
      };
      const orderDoc: any = {
        _id: orderId,
        orderNumber: 'TCH-20261204-MISMATCH',
        status: 'pending',
      };

      vi.spyOn(PaymentModel, 'findOne')
        .mockResolvedValueOnce(paymentDoc)
        .mockReturnValueOnce(chainableLean(null));
      vi.spyOn(OrderModel, 'findById').mockResolvedValueOnce(orderDoc);
      vi.spyOn(PaymentModel, 'findOneAndUpdate').mockReturnValueOnce(
        chainableLean({ ...paymentDoc, status: 'verifying', refNum: 'REF_TAMPERED' })
      );

      const paymentUpdateSpy = vi
        .spyOn(PaymentModel, 'updateOne')
        .mockResolvedValue({ modifiedCount: 1 } as any);
      const orderUpdateSpy = vi
        .spyOn(OrderModel, 'updateOne')
        .mockResolvedValue({ modifiedCount: 1 } as any);
      const grantSpy = vi.spyOn(enrollmentService, 'grantEnrollment');

      vi.spyOn(paymentGatewayService, 'verifyTransaction').mockResolvedValueOnce({
        ok: false,
        amountMismatch: true,
        terminalMismatch: false,
        resultCode: 0,
        resultDescription: 'مبلغ تاییدشده توسط بانک با مبلغ سفارش مطابقت ندارد.',
        verifiedAmountRial: 100_000,
        affectiveAmountRial: 100_000,
        rrn: null,
        traceNo: null,
        maskedCardPan: null,
        hashedCardPan: null,
        rawResponse: { Success: true, ResultCode: 0 },
      });

      const reverseSpy = vi.spyOn(paymentGatewayService, 'reverseTransaction').mockResolvedValueOnce({
        ok: true,
        resultCode: 0,
        resultDescription: 'برگشت داده شد',
        rawResponse: { Success: true, ResultCode: 0 },
      });

      const res = await request(app)
        .post('/api/v1/payments/callback?format=json')
        .send({
          State: 'OK',
          Status: '2',
          ResNum: 'SEP_RES_MISMATCH',
          RefNum: 'REF_TAMPERED',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('under_review');
      expect(res.body.data.code).toBe('AMOUNT_MISMATCH');
      expect(reverseSpy).toHaveBeenCalledWith({ refNum: 'REF_TAMPERED' });
      expect(paymentUpdateSpy).toHaveBeenCalledWith(
        { _id: paymentId },
        expect.objectContaining({ $set: expect.objectContaining({ status: 'reversed' }) })
      );
      expect(orderUpdateSpy).toHaveBeenCalledWith(
        { _id: orderId },
        expect.objectContaining({ $set: expect.objectContaining({ status: 'under_review' }) })
      );
      expect(grantSpy).not.toHaveBeenCalled();
    });

    it('marks order failed without enrollment when user cancels at bank gateway', async () => {
      const paymentDoc: any = {
        _id: new Types.ObjectId(),
        orderId: new Types.ObjectId(),
        userId: new Types.ObjectId(),
        amountToman: 300_000,
        amountRial: 3_000_000,
        resNum: 'SEP_RES_CANCEL',
        status: 'pending',
      };
      const orderDoc: any = {
        _id: paymentDoc.orderId,
        orderNumber: 'TCH-20261204-CANCEL',
        status: 'pending',
      };

      vi.spyOn(PaymentModel, 'findOne').mockResolvedValueOnce(paymentDoc);
      vi.spyOn(OrderModel, 'findById').mockResolvedValueOnce(orderDoc);
      vi.spyOn(PaymentModel, 'updateOne').mockResolvedValue({ modifiedCount: 1 } as any);
      vi.spyOn(OrderModel, 'updateOne').mockResolvedValue({ modifiedCount: 1 } as any);
      const verifySpy = vi.spyOn(paymentGatewayService, 'verifyTransaction');
      const grantSpy = vi.spyOn(enrollmentService, 'grantEnrollment');

      const res = await request(app)
        .post('/api/v1/payments/callback')
        .type('form')
        .send({
          State: 'CanceledByUser',
          Status: '1',
          ResNum: 'SEP_RES_CANCEL',
        });

      expect(res.status).toBe(303);
      expect(res.headers.location).toContain('status=canceled');
      expect(verifySpy).not.toHaveBeenCalled();
      expect(grantSpy).not.toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // 5. Anti-IDOR on Student Orders & Retry Payment + Admin RBAC & Status Sync
  // ===========================================================================
  describe('5. Anti-IDOR Student Orders, Retry Payment & Admin RBAC', () => {
    it('blocks cross-user access (Anti-IDOR) to order detail and retry-payment', async () => {
      const studentA = makeAuthSession();
      mockSessions([studentA]);
      const foreignOrderId = new Types.ObjectId();

      vi.spyOn(OrderModel, 'findOne').mockReturnValueOnce(chainableLean(null));
      const detailRes = await request(app)
        .get(`/api/v1/account/orders/${foreignOrderId.toString()}`)
        .set('Cookie', studentA.cookies);
      expect(detailRes.status).toBe(404);

      vi.spyOn(OrderModel, 'findOne').mockResolvedValueOnce(null);
      const retryRes = await request(app)
        .post(`/api/v1/orders/${foreignOrderId.toString()}/retry-payment`)
        .set('Cookie', studentA.cookies)
        .set('x-csrf-token', studentA.csrfHeader);
      expect(retryRes.status).toBe(404);
    });

    it('enforces RBAC on admin coupons/orders and syncs CourseEnrollment when admin updates order status', async () => {
      const student = makeAuthSession({ roles: ['student'] });
      const editor = makeAuthSession({ roles: ['content_editor'] });
      const admin = makeAuthSession({ roles: ['admin'] });
      mockSessions([student, editor, admin]);

      // Student -> 403
      const studentRes = await request(app)
        .get('/api/v1/admin/orders')
        .set('Cookie', student.cookies);
      expect(studentRes.status).toBe(403);

      // Content editor lacks orders:read -> 403
      const editorRes = await request(app)
        .get('/api/v1/admin/orders')
        .set('Cookie', editor.cookies);
      expect(editorRes.status).toBe(403);

      // Admin updates order to refunded -> revokes active enrollments
      const orderId = new Types.ObjectId();
      const buyerId = new Types.ObjectId();
      const courseId = new Types.ObjectId();
      const orderDoc: any = {
        _id: orderId,
        orderNumber: 'TCH-20261204-ADMIN1',
        userId: buyerId,
        items: [
          {
            courseId,
            courseSlug: 'react-pro',
            courseTitle: 'دوره ری‌اکت',
            originalPrice: 400_000,
            paidPrice: 400_000,
          },
        ],
        subtotalAmount: 400_000,
        courseDiscountAmount: 0,
        couponDiscountAmount: 0,
        finalAmount: 400_000,
        status: 'paid',
        paidAt: new Date(),
        save: vi.fn().mockResolvedValue(true),
      };

      vi.spyOn(OrderModel, 'findById')
        .mockResolvedValueOnce(orderDoc)
        .mockReturnValueOnce(chainableLean({ ...orderDoc, status: 'refunded' }));
      const revokeSpy = vi
        .spyOn(CourseEnrollmentModel, 'updateMany')
        .mockResolvedValueOnce({ modifiedCount: 1 } as any);
      vi.spyOn(UserModel, 'findById').mockReturnValueOnce(
        chainableLean({ _id: buyerId, firstName: 'مریم', lastName: 'کریمی', phoneE164: '+989121111111', status: 'active' })
      );
      vi.spyOn(PaymentModel, 'find').mockReturnValueOnce(chainableLean([]));
      vi.spyOn(CourseEnrollmentModel, 'find').mockReturnValueOnce(chainableLean([]));

      const adminPatch = await request(app)
        .patch(`/api/v1/admin/orders/${orderId.toString()}/status`)
        .set('Cookie', admin.cookies)
        .set('x-csrf-token', admin.csrfHeader)
        .send({ status: 'refunded', adminNote: 'بازگشت وجه به درخواست کاربر' });

      expect(adminPatch.status).toBe(200);
      expect(revokeSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: buyerId,
          courseId: { $in: [courseId] },
          status: 'active',
        }),
        { $set: { status: 'revoked', revokedAt: expect.any(Date) } }
      );
    });
  });
});
