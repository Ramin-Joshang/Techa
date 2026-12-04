import type {
  AccountOrderListQuery,
  CartDto,
  CheckoutPreviewDto,
  GatewayRedirectDto,
  OrderDto,
  OrderStatus,
  PaymentAttemptSummaryDto,
  PaymentStatus,
} from '@techa/shared';
import { fetchWithAuth } from './auth-client';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '';

// ---------------------------------------------------------------------------
// Response DTOs matching backend commerce.controller.ts & orders.service.ts
// ---------------------------------------------------------------------------

export interface CheckoutCreateResult {
  mode: 'free' | 'gateway';
  order: OrderDto;
  payment: PaymentAttemptSummaryDto | null;
  redirect: GatewayRedirectDto | null;
}

export interface StudentOrderBuyerDto {
  fullName: string;
  phone: string | null;
}

export interface StudentOrderDetailDto {
  order: OrderDto;
  payments: PaymentAttemptSummaryDto[];
  buyer: StudentOrderBuyerDto | null;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedOrdersResult {
  items: OrderDto[];
  pagination: PaginationMeta;
}

// ---------------------------------------------------------------------------
// Currency & Status Formatting Helpers (Tabular Persian Digits)
// ---------------------------------------------------------------------------

export function formatToman(
  amount: number | null | undefined,
  options?: { freeLabel?: string; showUnit?: boolean }
): string {
  const freeLabel = options?.freeLabel ?? 'رایگان';
  const showUnit = options?.showUnit ?? true;
  const safeAmount =
    typeof amount === 'number' && Number.isFinite(amount) && amount >= 0
      ? Math.round(amount)
      : 0;

  if (safeAmount === 0 && freeLabel !== '') {
    return freeLabel;
  }

  const formatted = safeAmount.toLocaleString('fa-IR');
  return showUnit ? `${formatted} تومان` : formatted;
}

export function formatRial(amount: number | null | undefined): string {
  const safeAmount =
    typeof amount === 'number' && Number.isFinite(amount) && amount >= 0
      ? Math.round(amount)
      : 0;
  return `${safeAmount.toLocaleString('fa-IR')} ریال`;
}

export interface StatusDisplayMeta {
  label: string;
  textClass: string;
  bgClass: string;
  borderClass: string;
  dotClass: string;
}

export const ORDER_STATUS_META: Record<OrderStatus, StatusDisplayMeta> = {
  paid: {
    label: 'پرداخت‌شده',
    textClass: 'text-emerald-800',
    bgClass: 'bg-emerald-50',
    borderClass: 'border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  pending: {
    label: 'در انتظار پرداخت',
    textClass: 'text-amber-800',
    bgClass: 'bg-amber-50',
    borderClass: 'border-amber-200',
    dotClass: 'bg-amber-500',
  },
  failed: {
    label: 'ناموفق',
    textClass: 'text-rose-800',
    bgClass: 'bg-rose-50',
    borderClass: 'border-rose-200',
    dotClass: 'bg-rose-500',
  },
  cancelled: {
    label: 'لغوشده',
    textClass: 'text-slate-700',
    bgClass: 'bg-slate-100',
    borderClass: 'border-slate-200',
    dotClass: 'bg-slate-400',
  },
  refunded: {
    label: 'بازگشت وجه',
    textClass: 'text-sky-800',
    bgClass: 'bg-sky-50',
    borderClass: 'border-sky-200',
    dotClass: 'bg-sky-500',
  },
  under_review: {
    label: 'در حال بررسی بانکی',
    textClass: 'text-indigo-800',
    bgClass: 'bg-indigo-50',
    borderClass: 'border-indigo-200',
    dotClass: 'bg-indigo-500',
  },
};

export const PAYMENT_STATUS_META: Record<PaymentStatus, StatusDisplayMeta> = {
  paid: {
    label: 'تأیید و تسویه‌شده',
    textClass: 'text-emerald-800',
    bgClass: 'bg-emerald-50',
    borderClass: 'border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  pending: {
    label: 'منتظر بازگشت از درگاه',
    textClass: 'text-amber-800',
    bgClass: 'bg-amber-50',
    borderClass: 'border-amber-200',
    dotClass: 'bg-amber-500',
  },
  verifying: {
    label: 'در حال استعلام بانکی',
    textClass: 'text-indigo-800',
    bgClass: 'bg-indigo-50',
    borderClass: 'border-indigo-200',
    dotClass: 'bg-indigo-500',
  },
  failed: {
    label: 'ناموفق',
    textClass: 'text-rose-800',
    bgClass: 'bg-rose-50',
    borderClass: 'border-rose-200',
    dotClass: 'bg-rose-500',
  },
  reversed: {
    label: 'برگشت‌خورده به کارت',
    textClass: 'text-sky-800',
    bgClass: 'bg-sky-50',
    borderClass: 'border-sky-200',
    dotClass: 'bg-sky-500',
  },
  expired: {
    label: 'منقضی‌شده',
    textClass: 'text-slate-700',
    bgClass: 'bg-slate-100',
    borderClass: 'border-slate-200',
    dotClass: 'bg-slate-400',
  },
};

export function getOrderStatusMeta(status: string): StatusDisplayMeta {
  return (
    ORDER_STATUS_META[status as OrderStatus] || {
      label: status,
      textClass: 'text-slate-700',
      bgClass: 'bg-slate-100',
      borderClass: 'border-slate-200',
      dotClass: 'bg-slate-400',
    }
  );
}

export function getPaymentStatusMeta(status: string): StatusDisplayMeta {
  return (
    PAYMENT_STATUS_META[status as PaymentStatus] || {
      label: status,
      textClass: 'text-slate-700',
      bgClass: 'bg-slate-100',
      borderClass: 'border-slate-200',
      dotClass: 'bg-slate-400',
    }
  );
}

// ---------------------------------------------------------------------------
// Safe SEP Payment Gateway Browser Redirect Helper
// ---------------------------------------------------------------------------

const ALLOWED_SEP_HOSTNAME_SUFFIXES = ['.sep.ir', '.shaparak.ir'];
const ALLOWED_SEP_EXACT_HOSTS = new Set(['sep.shaparak.ir', 'sep.ir']);

export function isSafeGatewayRedirectUrl(
  rawUrl: string | null | undefined,
  isSandbox: boolean
): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;

  // Same-origin relative sandbox endpoint
  if (trimmed.startsWith('/api/v1/payments/sandbox/')) {
    return isSandbox;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  const protocol = parsed.protocol.toLowerCase();
  const host = parsed.hostname.toLowerCase();

  // Official SEP / Shaparak HTTPS endpoints
  if (protocol === 'https:') {
    if (
      ALLOWED_SEP_EXACT_HOSTS.has(host) ||
      ALLOWED_SEP_HOSTNAME_SUFFIXES.some((suffix) => host.endsWith(suffix))
    ) {
      return true;
    }
  }

  // Non-production local / same-origin sandbox simulator URL
  if (isSandbox && (protocol === 'http:' || protocol === 'https:')) {
    const isSandboxPath = parsed.pathname.startsWith('/api/v1/payments/sandbox/');
    if (isSandboxPath) {
      if (host === 'localhost' || host === '127.0.0.1') {
        return true;
      }
      if (typeof window !== 'undefined' && parsed.origin === window.location.origin) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Safely hands off the user's browser to the Saman Electronic Payment (SEP)
 * gateway using an auto-submitted POST form so the HTTP Referer header and
 * Token form field strictly conform to SEP v3.6 / neo-pg merchant guidelines.
 */
export function submitSepGatewayRedirect(redirect: GatewayRedirectDto): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    throw new Error('انتقال به درگاه پرداخت فقط در مرورگر امکان‌پذیر است.');
  }

  if (redirect.method === 'GET' && redirect.redirectGetUrl) {
    if (!isSafeGatewayRedirectUrl(redirect.redirectGetUrl, redirect.sandbox)) {
      throw new Error('آدرس درگاه پرداخت معتبر نیست.');
    }
    window.location.assign(redirect.redirectGetUrl);
    return;
  }

  if (!isSafeGatewayRedirectUrl(redirect.gatewayUrl, redirect.sandbox)) {
    throw new Error('آدرس درگاه پرداخت سامان نامعتبر است و انتقال متوقف شد.');
  }

  const form = document.createElement('form');
  form.method = 'POST';
  form.action = redirect.gatewayUrl;
  form.acceptCharset = 'UTF-8';
  form.style.display = 'none';

  const fields = redirect.formFields || {};
  for (const [key, value] of Object.entries(fields)) {
    if (typeof value !== 'string') continue;
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = key;
    input.value = value;
    form.appendChild(input);
  }

  document.body.appendChild(form);
  form.submit();
}

// ---------------------------------------------------------------------------
// Authenticated Envelope Fetch (preserves `meta.pagination`)
// ---------------------------------------------------------------------------

function buildQueryString(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      search.set(key, String(value).trim());
    }
  }
  const serialized = search.toString();
  return serialized ? `?${serialized}` : '';
}

async function fetchPaginatedWithAuth<T>(
  endpoint: string
): Promise<{ items: T[]; pagination: PaginationMeta }> {
  const url = `${API_BASE_URL}${endpoint}`;
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    });
  } catch {
    const error = new Error('خطا در برقراری ارتباط با سرور. لطفاً اتصال اینترنت را بررسی کنید.');
    (error as any).status = 0;
    (error as any).code = 'NETWORK_ERROR';
    throw error;
  }

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const error = new Error(payload?.error?.message || `خطای سرور (${response.status})`);
    (error as any).status = response.status;
    (error as any).code = payload?.error?.code;
    throw error;
  }

  const items: T[] = Array.isArray(payload?.data) ? payload.data : [];
  const rawPagination = payload?.meta?.pagination;
  const pagination: PaginationMeta = {
    page: Number(rawPagination?.page) || 1,
    limit: Number(rawPagination?.limit) || 15,
    totalItems: Number(rawPagination?.totalItems) ?? items.length,
    totalPages: Number(rawPagination?.totalPages) || 1,
    hasNextPage: Boolean(rawPagination?.hasNextPage),
    hasPreviousPage: Boolean(rawPagination?.hasPreviousPage),
  };

  return { items, pagination };
}

// ---------------------------------------------------------------------------
// Commerce API Client (Cart, Checkout, Orders)
// ---------------------------------------------------------------------------

export const commerceClient = {
  // Cart
  async getCart(): Promise<CartDto> {
    return (await fetchWithAuth('/api/v1/cart', { method: 'GET' })) as CartDto;
  },

  async addToCart(courseId: string): Promise<CartDto> {
    return (await fetchWithAuth('/api/v1/cart/items', {
      method: 'POST',
      body: JSON.stringify({ courseId }),
    })) as CartDto;
  },

  async removeFromCart(courseId: string): Promise<CartDto> {
    return (await fetchWithAuth(`/api/v1/cart/items/${encodeURIComponent(courseId)}`, {
      method: 'DELETE',
    })) as CartDto;
  },

  async clearCart(): Promise<CartDto> {
    return (await fetchWithAuth('/api/v1/cart', { method: 'DELETE' })) as CartDto;
  },

  // Checkout
  async previewCheckout(couponCode?: string | null): Promise<CheckoutPreviewDto> {
    const trimmed = couponCode?.trim();
    return (await fetchWithAuth('/api/v1/checkout/preview', {
      method: 'POST',
      body: JSON.stringify(trimmed ? { couponCode: trimmed } : {}),
    })) as CheckoutPreviewDto;
  },

  async createCheckout(couponCode?: string | null): Promise<CheckoutCreateResult> {
    const trimmed = couponCode?.trim();
    return (await fetchWithAuth('/api/v1/checkout/create', {
      method: 'POST',
      body: JSON.stringify(trimmed ? { couponCode: trimmed } : {}),
    })) as CheckoutCreateResult;
  },

  async retryOrderPayment(orderId: string): Promise<CheckoutCreateResult> {
    return (await fetchWithAuth(`/api/v1/orders/${encodeURIComponent(orderId)}/retry-payment`, {
      method: 'POST',
      body: JSON.stringify({}),
    })) as CheckoutCreateResult;
  },

  // Student Account Orders
  async listMyOrders(query?: Partial<AccountOrderListQuery>): Promise<PaginatedOrdersResult> {
    const qs = buildQueryString({
      page: query?.page,
      limit: query?.limit,
      status: query?.status,
    });
    return fetchPaginatedWithAuth<OrderDto>(`/api/v1/account/orders${qs}`);
  },

  async getMyOrderDetail(orderId: string): Promise<StudentOrderDetailDto> {
    return (await fetchWithAuth(`/api/v1/account/orders/${encodeURIComponent(orderId)}`, {
      method: 'GET',
    })) as StudentOrderDetailDto;
  },
};
