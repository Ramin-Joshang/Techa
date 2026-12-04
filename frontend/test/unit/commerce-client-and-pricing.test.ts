import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CoursePublicDto } from '@techa/shared';
import {
  commerceClient,
  formatRial,
  formatToman,
  getOrderStatusMeta,
  getPaymentStatusMeta,
  isSafeGatewayRedirectUrl,
} from '../../src/lib/commerce-client';
import DocCard from '../../src/components/docs/DocCard';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement('a', { href, ...rest }, children),
}));

vi.mock('next/image', () => ({
  default: (props: Record<string, unknown>) => React.createElement('img', props),
}));

describe('Phase 9 Storefront Commerce Client, SEP Redirect Guard & Pricing UI', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  describe('Currency & Status Helpers', () => {
    it('formats zero and positive Toman/Rial amounts accurately in Persian', () => {
      expect(formatToman(0)).toBe('رایگان');
      expect(formatToman(0, { freeLabel: '۰ تومان' })).toBe('۰ تومان');
      expect(formatToman(490000)).toBe(`${(490000).toLocaleString('fa-IR')} تومان`);
      expect(formatToman(490000, { showUnit: false })).toBe((490000).toLocaleString('fa-IR'));
      expect(formatRial(4900000)).toBe(`${(4900000).toLocaleString('fa-IR')} ریال`);
    });

    it('returns explicit Persian labels for order and payment statuses', () => {
      expect(getOrderStatusMeta('paid').label).toBe('پرداخت‌شده');
      expect(getOrderStatusMeta('under_review').label).toBe('در حال بررسی بانکی');
      expect(getPaymentStatusMeta('reversed').label).toBe('برگشت‌خورده به کارت');
    });
  });

  describe('SEP Gateway URL Allowlist Guard', () => {
    it('allows official HTTPS SEP / Shaparak endpoints in production mode', () => {
      expect(isSafeGatewayRedirectUrl('https://sep.shaparak.ir/OnlinePG/OnlinePG', false)).toBe(
        true
      );
      expect(
        isSafeGatewayRedirectUrl('https://sep.shaparak.ir/OnlinePG/SendToken?token=abc', false)
      ).toBe(true);
      expect(isSafeGatewayRedirectUrl('https://pay.sep.ir/pg', false)).toBe(true);
    });

    it('rejects untrusted domains, HTTP SEP URLs, and javascript: URIs', () => {
      expect(isSafeGatewayRedirectUrl('http://sep.shaparak.ir/OnlinePG/OnlinePG', false)).toBe(
        false
      );
      expect(isSafeGatewayRedirectUrl('https://evil.example.com/phish', false)).toBe(false);
      expect(isSafeGatewayRedirectUrl('javascript:alert(1)', false)).toBe(false);
      expect(isSafeGatewayRedirectUrl('/api/v1/payments/sandbox/pay?resNum=1', false)).toBe(false);
    });

    it('allows local sandbox endpoints strictly when sandbox flag is true', () => {
      expect(isSafeGatewayRedirectUrl('/api/v1/payments/sandbox/pay?resNum=1', true)).toBe(true);
      expect(
        isSafeGatewayRedirectUrl('http://localhost:3000/api/v1/payments/sandbox/pay?resNum=1', true)
      ).toBe(true);
      expect(isSafeGatewayRedirectUrl('https://evil.example.com/api/v1/payments/sandbox/pay', true)).toBe(
        false
      );
    });
  });

  describe('commerceClient API Calls', () => {
    it('sends CSRF token and credentials on addToCart & previewCheckout', async () => {
      const mockFetch = vi.fn(async (url: string, _init?: RequestInit) => {
        if (url === '/api/v1/auth/csrf') {
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: { csrfToken: 'csrf_cart_001' } }),
          } as unknown as Response;
        }
        if (url === '/api/v1/cart/items') {
          return {
            ok: true,
            status: 201,
            json: async () => ({
              success: true,
              data: {
                items: [],
                itemCount: 1,
                subtotalAmount: 500000,
                courseDiscountAmount: 0,
                payableAmount: 500000,
                updatedAt: '2026-12-04T00:00:00.000Z',
              },
            }),
          } as unknown as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              items: [],
              itemCount: 1,
              subtotalAmount: 500000,
              courseDiscountAmount: 0,
              couponDiscountAmount: 50000,
              finalAmount: 450000,
              appliedCoupon: {
                id: '507f1f77bcf86cd799439099',
                code: 'TECHA10',
                type: 'percent',
                value: 10,
                discountAmount: 50000,
              },
              couponError: null,
              isFreeCheckout: false,
            },
          }),
        } as unknown as Response;
      });

      global.fetch = mockFetch as unknown as typeof fetch;

      const cart = await commerceClient.addToCart('507f1f77bcf86cd799439022');
      expect(cart.itemCount).toBe(1);

      const addCall = mockFetch.mock.calls.find(([u]) => u === '/api/v1/cart/items');
      expect(addCall?.[1]?.credentials).toBe('include');
      expect(new Headers(addCall?.[1]?.headers).get('x-csrf-token')).toBe('csrf_cart_001');

      const preview = await commerceClient.previewCheckout('TECHA10');
      expect(preview.finalAmount).toBe(450000);
      expect(preview.appliedCoupon?.code).toBe('TECHA10');
    });

    it('preserves pagination metadata on listMyOrders', async () => {
      const mockFetch = vi.fn(async () => {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: [
              {
                id: '507f1f77bcf86cd799439055',
                orderNumber: 'TCH-20261204-ABC123',
                userId: '507f1f77bcf86cd799439001',
                items: [],
                subtotalAmount: 400000,
                courseDiscountAmount: 0,
                couponCode: null,
                couponDiscountAmount: 0,
                finalAmount: 400000,
                status: 'paid',
                paidAt: '2026-12-04T00:00:00.000Z',
                cancelledAt: null,
                refundedAt: null,
                latestPayment: null,
                createdAt: '2026-12-04T00:00:00.000Z',
                updatedAt: '2026-12-04T00:00:00.000Z',
              },
            ],
            meta: {
              pagination: {
                page: 2,
                limit: 10,
                totalItems: 14,
                totalPages: 2,
                hasNextPage: false,
                hasPreviousPage: true,
              },
            },
          }),
        } as unknown as Response;
      });

      global.fetch = mockFetch as unknown as typeof fetch;

      const res = await commerceClient.listMyOrders({ page: 2, limit: 10, status: 'paid' });
      expect(res.items).toHaveLength(1);
      expect(res.items[0].orderNumber).toBe('TCH-20261204-ABC123');
      expect(res.pagination.page).toBe(2);
      expect(res.pagination.totalItems).toBe(14);
      expect(res.pagination.hasPreviousPage).toBe(true);
    });
  });

  describe('DocCard Pricing Rendering', () => {
    const baseCourse: CoursePublicDto = {
      id: '507f1f77bcf86cd799439022',
      slug: 'nextjs-pro',
      title: 'معماری پیشرفته Next.js',
      summary: 'ساخت اپلیکیشن‌های پروداکشن‌ریدی با Next.js و TypeScript',
      description: 'شرح کامل دوره',
      level: 'advanced',
      tags: ['nextjs'],
      prerequisites: [],
      targetAudience: [],
      seo: {
        metaTitle: 'معماری پیشرفته Next.js',
        metaDescription: 'ساخت اپلیکیشن‌های پروداکشن‌ریدی با Next.js و TypeScript',
      },
      order: 1,
      price: 0,
      discountPrice: null,
      isFree: true,
      effectivePrice: 0,
      discountPercent: 0,
      stats: {
        totalChapters: 5,
        totalLessons: 20,
        estimatedReadingTimeMinutes: 120,
      },
    };

    it('renders رایگان label for free courses', () => {
      const html = renderToStaticMarkup(React.createElement(DocCard, { course: baseCourse }));
      expect(html).toContain('رایگان');
    });

    it('renders discounted effective price, struck-through original price, and discount percent', () => {
      const paidDiscounted: CoursePublicDto = {
        ...baseCourse,
        isFree: false,
        price: 800000,
        discountPrice: 600000,
        effectivePrice: 600000,
        discountPercent: 25,
      };

      const html = renderToStaticMarkup(React.createElement(DocCard, { course: paidDiscounted }));
      expect(html).toContain(formatToman(600000));
      expect(html).toContain(formatToman(800000, { showUnit: false }));
      expect(html).toContain('۲۵٪ تخفیف');
    });
  });
});
