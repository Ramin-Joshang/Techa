import { z } from 'zod';
import { ObjectIdSchema, SlugSchema } from './primitives.schema';

// =============================================================================
// 1. Money & Pricing Primitives (Toman — Strict Safe Non-Negative Integers)
// =============================================================================

export const MAX_TOMAN_AMOUNT = 1_000_000_000;

export const SafeTomanAmountSchema = z
  .number('مبلغ باید عدد باشد')
  .int('مبلغ باید عدد صحیح باشد')
  .min(0, 'مبلغ نمی‌تواند منفی باشد')
  .max(MAX_TOMAN_AMOUNT, 'مبلغ بیش از حد مجاز است')
  .refine((val) => Number.isSafeInteger(val), 'مبلغ عددی معتبر نیست');

export interface CoursePricingInput {
  price?: number | null;
  discountPrice?: number | null;
  isFree?: boolean | null;
}

export interface ComputedCoursePricing {
  price: number;
  discountPrice: number | null;
  isFree: boolean;
  effectivePrice: number;
  discountPercent: number;
}

export function computeCoursePricing(input: CoursePricingInput | undefined | null): ComputedCoursePricing {
  const rawPrice =
    typeof input?.price === 'number' && Number.isSafeInteger(input.price) && input.price > 0
      ? input.price
      : 0;
  const isFree = input?.isFree === true || rawPrice === 0;
  const price = isFree ? 0 : rawPrice;

  const rawDiscount =
    !isFree &&
    typeof input?.discountPrice === 'number' &&
    Number.isSafeInteger(input.discountPrice) &&
    input.discountPrice >= 0 &&
    input.discountPrice < price
      ? input.discountPrice
      : null;

  const effectivePrice = isFree ? 0 : rawDiscount !== null ? rawDiscount : price;
  const discountPercent =
    !isFree && rawDiscount !== null && price > 0
      ? Math.round(((price - rawDiscount) / price) * 100)
      : 0;

  return {
    price,
    discountPrice: rawDiscount,
    isFree,
    effectivePrice,
    discountPercent,
  };
}

// =============================================================================
// 2. Constants & Enums
// =============================================================================

export const COUPON_TYPES = ['percent', 'fixed'] as const;
export type CouponType = (typeof COUPON_TYPES)[number];
export const CouponTypeSchema = z.enum(COUPON_TYPES);

export const ORDER_STATUSES = [
  'pending',
  'paid',
  'failed',
  'cancelled',
  'refunded',
  'under_review',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const OrderStatusSchema = z.enum(ORDER_STATUSES);

export const PAYMENT_STATUSES = [
  'pending',
  'verifying',
  'paid',
  'failed',
  'reversed',
  'expired',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export const PaymentStatusSchema = z.enum(PAYMENT_STATUSES);

export const PAYMENT_GATEWAYS = ['sep'] as const;
export type PaymentGateway = (typeof PAYMENT_GATEWAYS)[number];
export const PaymentGatewaySchema = z.enum(PAYMENT_GATEWAYS);

// =============================================================================
// 3. Cart Schemas
// =============================================================================

export const AddCartItemRequestSchema = z
  .object({
    courseId: ObjectIdSchema,
  })
  .strict();

export const CartCourseIdParamSchema = z
  .object({
    courseId: ObjectIdSchema,
  })
  .strict();

export const CartItemDtoSchema = z.object({
  courseId: ObjectIdSchema,
  slug: SlugSchema,
  title: z.string(),
  summary: z.string().optional(),
  coverStorageKey: z.string().nullable().optional(),
  level: z.string(),
  price: SafeTomanAmountSchema,
  discountPrice: SafeTomanAmountSchema.nullable(),
  isFree: z.boolean(),
  effectivePrice: SafeTomanAmountSchema,
  discountPercent: z.number().int().min(0).max(100),
  alreadyEnrolled: z.boolean(),
  addedAt: z.string().datetime(),
});

export const CartDtoSchema = z.object({
  items: z.array(CartItemDtoSchema),
  itemCount: z.number().int().nonnegative(),
  subtotalAmount: SafeTomanAmountSchema,
  courseDiscountAmount: SafeTomanAmountSchema,
  payableAmount: SafeTomanAmountSchema,
  updatedAt: z.string().datetime().nullable(),
});

// =============================================================================
// 4. Coupon Schemas
// =============================================================================

export const CouponCodeSchema = z
  .string()
  .trim()
  .min(3, 'کد تخفیف باید حداقل ۳ کاراکتر باشد')
  .max(40, 'کد تخفیف نمی‌تواند بیشتر از ۴۰ کاراکتر باشد')
  .transform((val) => val.toUpperCase())
  .refine(
    (val) => /^[A-Z0-9_-]+$/.test(val),
    'کد تخفیف فقط می‌تواند شامل حروف انگلیسی، اعداد، خط تیره و زیرخط باشد'
  );

export const CouponIdParamSchema = z.object({ couponId: ObjectIdSchema }).strict();

const CouponBaseFieldsSchema = z.object({
  code: CouponCodeSchema,
  description: z.string().trim().max(300).optional().default(''),
  type: CouponTypeSchema,
  value: z
    .number('مقدار تخفیف باید عدد باشد')
    .int('مقدار تخفیف باید عدد صحیح باشد')
    .positive('مقدار تخفیف باید بیشتر از صفر باشد')
    .max(MAX_TOMAN_AMOUNT),
  maxDiscountAmount: SafeTomanAmountSchema.nullable().optional().default(null),
  minOrderAmount: SafeTomanAmountSchema.optional().default(0),
  usageLimit: z.number().int().positive().nullable().optional().default(null),
  perUserLimit: z.number().int().positive().max(100).optional().default(1),
  applicableCourseIds: z.array(ObjectIdSchema).max(100).optional().default([]),
  startsAt: z.string().datetime().nullable().optional().default(null),
  expiresAt: z.string().datetime().nullable().optional().default(null),
  isActive: z.boolean().optional().default(true),
});

export const AdminCreateCouponDtoSchema = CouponBaseFieldsSchema.superRefine((data, ctx) => {
  if (data.type === 'percent' && (data.value < 1 || data.value > 100)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['value'],
      message: 'درصد تخفیف باید بین ۱ تا ۱۰۰ باشد',
    });
  }
  if (data.type === 'fixed' && data.maxDiscountAmount !== null && data.maxDiscountAmount !== undefined) {
    // Allow null/ignored for fixed coupons, no error needed, service normalizes to null
  }
  if (data.startsAt && data.expiresAt && new Date(data.expiresAt) <= new Date(data.startsAt)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['expiresAt'],
      message: 'تاریخ انقضا باید بعد از تاریخ شروع باشد',
    });
  }
});

export const AdminUpdateCouponDtoSchema = CouponBaseFieldsSchema.partial().superRefine(
  (data, ctx) => {
    if (data.type === 'percent' && data.value !== undefined && (data.value < 1 || data.value > 100)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['value'],
        message: 'درصد تخفیف باید بین ۱ تا ۱۰۰ باشد',
      });
    }
    if (data.startsAt && data.expiresAt && new Date(data.expiresAt) <= new Date(data.startsAt)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['expiresAt'],
        message: 'تاریخ انقضا باید بعد از تاریخ شروع باشد',
      });
    }
  }
);

export const AdminToggleCouponDtoSchema = z
  .object({
    isActive: z.boolean().optional(),
  })
  .strict();

export const AdminCouponListQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  q: z.string().trim().max(100).optional(),
  isActive: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => (v === true || v === 'true' ? true : v === false || v === 'false' ? false : undefined))
    .optional(),
  type: CouponTypeSchema.optional(),
});

export const CouponDtoSchema = z.object({
  id: ObjectIdSchema,
  code: z.string(),
  description: z.string(),
  type: CouponTypeSchema,
  value: z.number().int().positive(),
  maxDiscountAmount: SafeTomanAmountSchema.nullable(),
  minOrderAmount: SafeTomanAmountSchema,
  usageLimit: z.number().int().positive().nullable(),
  usedCount: z.number().int().nonnegative(),
  perUserLimit: z.number().int().positive(),
  applicableCourseIds: z.array(ObjectIdSchema),
  restrictedUserId: ObjectIdSchema.nullable().optional(),
  startsAt: z.string().datetime().nullable(),
  expiresAt: z.string().datetime().nullable(),
  isActive: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

// =============================================================================
// 5. Checkout Schemas
// =============================================================================

export const CheckoutPreviewRequestSchema = z.object({
  couponCode: z.string().trim().max(50).optional().nullable(),
});

export const CheckoutCreateRequestSchema = z.object({
  couponCode: z.string().trim().max(50).optional().nullable(),
});

export const AppliedCouponSummarySchema = z.object({
  id: ObjectIdSchema,
  code: z.string(),
  type: CouponTypeSchema,
  value: z.number().int().positive(),
  discountAmount: SafeTomanAmountSchema,
});

export const CheckoutPreviewDtoSchema = z.object({
  items: z.array(CartItemDtoSchema),
  itemCount: z.number().int().nonnegative(),
  subtotalAmount: SafeTomanAmountSchema,
  courseDiscountAmount: SafeTomanAmountSchema,
  couponDiscountAmount: SafeTomanAmountSchema,
  finalAmount: SafeTomanAmountSchema,
  appliedCoupon: AppliedCouponSummarySchema.nullable(),
  couponError: z.string().nullable(),
  isFreeCheckout: z.boolean(),
});

export const GatewayRedirectDtoSchema = z.object({
  gateway: PaymentGatewaySchema,
  method: z.enum(['POST', 'GET']),
  gatewayUrl: z.string().url(),
  formFields: z.record(z.string(), z.string()),
  redirectGetUrl: z.string().url(),
  token: z.string(),
  resNum: z.string(),
  amountRial: z.number().int().nonnegative(),
  sandbox: z.boolean(),
});

// =============================================================================
// 6. Order & Payment Schemas
// =============================================================================

export const OrderIdParamSchema = z.object({ orderId: ObjectIdSchema }).strict();

export const OrderItemSnapshotDtoSchema = z.object({
  courseId: ObjectIdSchema,
  courseSlug: z.string(),
  courseTitle: z.string(),
  originalPrice: SafeTomanAmountSchema,
  paidPrice: SafeTomanAmountSchema,
});

export const PaymentAttemptSummaryDtoSchema = z.object({
  id: ObjectIdSchema,
  gateway: PaymentGatewaySchema,
  amountToman: SafeTomanAmountSchema,
  amountRial: z.number().int().nonnegative(),
  resNum: z.string(),
  refNum: z.string().nullable(),
  rrn: z.string().nullable(),
  traceNo: z.string().nullable(),
  maskedCardPan: z.string().nullable(),
  status: PaymentStatusSchema,
  gatewayStatusCode: z.string().nullable(),
  gatewayState: z.string().nullable(),
  gatewayMessage: z.string().nullable(),
  verifiedAt: z.string().datetime().nullable(),
  reversedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});

export const PaymentAttemptAdminDtoSchema = PaymentAttemptSummaryDtoSchema.extend({
  token: z.string().nullable(),
  gatewayUrl: z.string().nullable(),
  rawCallbackPayload: z.record(z.string(), z.unknown()).nullable(),
  rawVerifyResponse: z.record(z.string(), z.unknown()).nullable(),
  rawReverseResponse: z.record(z.string(), z.unknown()).nullable(),
});

export const OrderDtoSchema = z.object({
  id: ObjectIdSchema,
  orderNumber: z.string(),
  userId: ObjectIdSchema,
  items: z.array(OrderItemSnapshotDtoSchema),
  subtotalAmount: SafeTomanAmountSchema,
  courseDiscountAmount: SafeTomanAmountSchema,
  couponCode: z.string().nullable(),
  couponDiscountAmount: SafeTomanAmountSchema,
  finalAmount: SafeTomanAmountSchema,
  status: OrderStatusSchema,
  paidAt: z.string().datetime().nullable(),
  cancelledAt: z.string().datetime().nullable(),
  refundedAt: z.string().datetime().nullable(),
  latestPayment: PaymentAttemptSummaryDtoSchema.nullable().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const AccountOrderListQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(15),
  status: OrderStatusSchema.optional(),
});

export const AdminOrderListQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  q: z.string().trim().max(120).optional(),
  status: OrderStatusSchema.optional(),
  dateFrom: z.string().trim().max(40).optional(),
  dateTo: z.string().trim().max(40).optional(),
});

export const AdminUpdateOrderStatusRequestSchema = z
  .object({
    status: OrderStatusSchema,
    adminNote: z.string().trim().max(1000).optional(),
  })
  .strict();

export const AdminSalesStatsDtoSchema = z.object({
  totalRevenueToman: SafeTomanAmountSchema,
  currentMonthRevenueToman: SafeTomanAmountSchema,
  paidOrdersCount: z.number().int().nonnegative(),
  pendingOrdersCount: z.number().int().nonnegative(),
  failedOrdersCount: z.number().int().nonnegative(),
  underReviewOrdersCount: z.number().int().nonnegative(),
  totalDiscountToman: SafeTomanAmountSchema,
  totalCouponDiscountToman: SafeTomanAmountSchema,
});

// =============================================================================
// 7. Inferred Types
// =============================================================================

export type AddCartItemRequest = z.infer<typeof AddCartItemRequestSchema>;
export type CartItemDto = z.infer<typeof CartItemDtoSchema>;
export type CartDto = z.infer<typeof CartDtoSchema>;
export type AdminCreateCouponDto = z.input<typeof AdminCreateCouponDtoSchema>;
export type AdminUpdateCouponDto = z.input<typeof AdminUpdateCouponDtoSchema>;
export type AdminCouponListQuery = z.infer<typeof AdminCouponListQuerySchema>;
export type CouponDto = z.infer<typeof CouponDtoSchema>;
export type CheckoutPreviewRequest = z.infer<typeof CheckoutPreviewRequestSchema>;
export type CheckoutCreateRequest = z.infer<typeof CheckoutCreateRequestSchema>;
export type CheckoutPreviewDto = z.infer<typeof CheckoutPreviewDtoSchema>;
export type GatewayRedirectDto = z.infer<typeof GatewayRedirectDtoSchema>;
export type OrderItemSnapshotDto = z.infer<typeof OrderItemSnapshotDtoSchema>;
export type PaymentAttemptSummaryDto = z.infer<typeof PaymentAttemptSummaryDtoSchema>;
export type PaymentAttemptAdminDto = z.infer<typeof PaymentAttemptAdminDtoSchema>;
export type OrderDto = z.infer<typeof OrderDtoSchema>;
export type AccountOrderListQuery = z.infer<typeof AccountOrderListQuerySchema>;
export type AdminOrderListQuery = z.infer<typeof AdminOrderListQuerySchema>;
export type AdminUpdateOrderStatusRequest = z.infer<typeof AdminUpdateOrderStatusRequestSchema>;
export type AdminSalesStatsDto = z.infer<typeof AdminSalesStatsDtoSchema>;
