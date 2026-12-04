import { computeCoursePricing } from '@techa/shared';
import { BadRequestError } from '../../core/errors/app-error';
import { CouponRaw } from '../../models/coupon.model';

export interface CoursePricingMutationInput {
  price?: number;
  discountPrice?: number | null;
  isFree?: boolean;
}

export interface NormalizedCoursePricing {
  price: number;
  discountPrice: number | null;
  isFree: boolean;
}

/**
 * Validates and normalizes admin course pricing fields before saving to MongoDB.
 * Enforces safe non-negative integers and discountPrice < price.
 */
export function normalizeAdminCoursePricing(
  input: CoursePricingMutationInput,
  existing?: { price?: number; discountPrice?: number | null; isFree?: boolean }
): NormalizedCoursePricing {
  const hasExplicitPrice = input.price !== undefined;
  const hasExplicitDiscount = input.discountPrice !== undefined;
  const hasExplicitIsFree = input.isFree !== undefined;

  let price = hasExplicitPrice ? input.price! : existing?.price ?? 0;
  let discountPrice: number | null = hasExplicitDiscount
    ? input.discountPrice ?? null
    : existing?.discountPrice ?? null;
  let isFree: boolean;

  if (!Number.isSafeInteger(price) || price < 0) {
    throw new BadRequestError('قیمت دوره باید عدد صحیح غیرمنفی (به تومان) باشد.');
  }

  if (discountPrice !== null && (!Number.isSafeInteger(discountPrice) || discountPrice < 0)) {
    throw new BadRequestError('قیمت با تخفیف باید عدد صحیح غیرمنفی (به تومان) باشد.');
  }

  if (hasExplicitIsFree) {
    isFree = Boolean(input.isFree);
    if (isFree) {
      price = 0;
      discountPrice = null;
    } else if (price <= 0) {
      throw new BadRequestError('برای دوره غیررایگان، وارد کردن قیمت بزرگ‌تر از صفر الزامی است.');
    }
  } else {
    isFree = price === 0;
    if (isFree) {
      discountPrice = null;
    }
  }

  if (!isFree && discountPrice !== null && discountPrice >= price) {
    throw new BadRequestError('قیمت با تخفیف باید کمتر از قیمت اصلی دوره باشد.');
  }

  return {
    price,
    discountPrice,
    isFree,
  };
}

export interface PricedCourseLineItem {
  courseId: string;
  price: number;
  discountPrice: number | null;
  effectivePrice: number;
}

export function calculateCouponDiscount(params: {
  coupon: CouponRaw;
  items: PricedCourseLineItem[];
}): { eligibleAmount: number; discountAmount: number; hasEligibleItem: boolean } {
  const { coupon, items } = params;
  const restrictedIds = (coupon.applicableCourseIds || []).map((id) => id.toString());
  const hasRestrictions = restrictedIds.length > 0;
  const restrictedSet = new Set(restrictedIds);

  let eligibleAmount = 0;
  let hasEligibleItem = false;

  for (const item of items) {
    if (!hasRestrictions || restrictedSet.has(item.courseId)) {
      hasEligibleItem = true;
      eligibleAmount += item.effectivePrice;
    }
  }

  if (!hasEligibleItem || eligibleAmount <= 0) {
    return {
      eligibleAmount,
      discountAmount: 0,
      hasEligibleItem,
    };
  }

  let discountAmount = 0;
  if (coupon.type === 'percent') {
    const rawPercentDiscount = Math.floor((eligibleAmount * coupon.value) / 100);
    discountAmount =
      typeof coupon.maxDiscountAmount === 'number' && coupon.maxDiscountAmount >= 0
        ? Math.min(rawPercentDiscount, coupon.maxDiscountAmount)
        : rawPercentDiscount;
  } else {
    discountAmount = coupon.value;
  }

  discountAmount = Math.max(0, Math.min(discountAmount, eligibleAmount));

  return {
    eligibleAmount,
    discountAmount,
    hasEligibleItem,
  };
}

/**
 * Distributes a cart-level coupon discount proportionally across eligible items
 * so that sum(item.paidPrice) === finalAmount exactly (zero rounding drift).
 */
export function distributeCouponAcrossItems<T extends PricedCourseLineItem>(params: {
  items: T[];
  coupon: CouponRaw | null;
  couponDiscountAmount: number;
}): Array<T & { paidPrice: number }> {
  const { items, coupon, couponDiscountAmount } = params;
  if (!coupon || couponDiscountAmount <= 0) {
    return items.map((item) => ({
      ...item,
      paidPrice: item.effectivePrice,
    }));
  }

  const restrictedIds = (coupon.applicableCourseIds || []).map((id) => id.toString());
  const restrictedSet = new Set(restrictedIds);
  const hasRestrictions = restrictedIds.length > 0;

  const eligibleIndexes: number[] = [];
  let eligibleTotal = 0;

  items.forEach((item, index) => {
    if ((!hasRestrictions || restrictedSet.has(item.courseId)) && item.effectivePrice > 0) {
      eligibleIndexes.push(index);
      eligibleTotal += item.effectivePrice;
    }
  });

  if (eligibleIndexes.length === 0 || eligibleTotal <= 0) {
    return items.map((item) => ({
      ...item,
      paidPrice: item.effectivePrice,
    }));
  }

  const itemDiscounts = new Array<number>(items.length).fill(0);
  let remainingDiscount = couponDiscountAmount;

  for (let i = 0; i < eligibleIndexes.length; i++) {
    const idx = eligibleIndexes[i];
    const item = items[idx];
    const isLast = i === eligibleIndexes.length - 1;

    const share = isLast
      ? remainingDiscount
      : Math.floor((item.effectivePrice * couponDiscountAmount) / eligibleTotal);
    const clampedShare = Math.min(share, item.effectivePrice, remainingDiscount);
    itemDiscounts[idx] = clampedShare;
    remainingDiscount -= clampedShare;
  }

  // Spread any leftover 1-Toman remainder if last item hit cap
  if (remainingDiscount > 0) {
    for (const idx of eligibleIndexes) {
      if (remainingDiscount <= 0) break;
      const room = items[idx].effectivePrice - itemDiscounts[idx];
      if (room > 0) {
        const extra = Math.min(room, remainingDiscount);
        itemDiscounts[idx] += extra;
        remainingDiscount -= extra;
      }
    }
  }

  return items.map((item, idx) => ({
    ...item,
    paidPrice: Math.max(0, item.effectivePrice - itemDiscounts[idx]),
  }));
}

export { computeCoursePricing };
