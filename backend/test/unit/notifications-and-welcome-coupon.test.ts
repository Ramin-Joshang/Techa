import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import { isSafeNotificationActionUrl } from '@techa/shared';
import { app } from '../../src/app';
import { NotificationModel } from '../../src/models/notification.model';
import { UserModel } from '../../src/models/user.model';
import { CouponModel } from '../../src/models/coupon.model';
import { OrderModel } from '../../src/models/order.model';
import { CourseModel } from '../../src/models/course.model';
import { authRepository } from '../../src/modules/auth/auth.repository';
import { signAccessToken } from '../../src/modules/auth/auth.security';
import { notificationService } from '../../src/modules/notifications/notification.service';
import { hydratePlacementRewardCoupons } from '../../src/modules/roadmaps-placement/placement.service';
import { NotFoundError } from '../../src/core/errors/app-error';

function chainableLean<T>(value: T) {
  return {
    select: vi.fn().mockReturnThis(),
    sort: vi.fn().mockReturnThis(),
    skip: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(value),
  } as any;
}

describe('Notifications & Placement Welcome Coupon Safeguards', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('validates notification action URLs safely (blocks javascript:, data:, and protocol-relative)', () => {
    expect(isSafeNotificationActionUrl('/roadmaps/frontend')).toBe(true);
    expect(isSafeNotificationActionUrl('/cart?coupon=WELCOME15')).toBe(true);
    expect(isSafeNotificationActionUrl('https://techa.ir/docs/js')).toBe(true);
    expect(isSafeNotificationActionUrl('http://localhost:3000/account')).toBe(false);

    expect(isSafeNotificationActionUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeNotificationActionUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeNotificationActionUrl('//evil.example/phish')).toBe(false);
    expect(isSafeNotificationActionUrl('vbscript:msgbox(1)')).toBe(false);
  });

  it('sanitizes unsafe actionUrl and fails non-blockingly in notificationService.createForUser', async () => {
    const userId = new Types.ObjectId();
    const createdId = new Types.ObjectId();
    const createSpy = vi.spyOn(NotificationModel, 'create').mockResolvedValue({
      toObject: () => ({
        _id: createdId,
        userId,
        type: 'system',
        title: 'تست',
        message: 'پیام تست',
        actionUrl: null,
        actionLabel: null,
        metadata: null,
        isRead: false,
        readAt: null,
        broadcastId: null,
        createdAt: new Date(),
      }),
    } as any);

    const dto = await notificationService.createForUser({
      userId,
      type: 'system',
      title: 'تست',
      message: 'پیام تست',
      actionUrl: 'javascript:alert(1)',
    });

    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(createSpy.mock.calls[0][0].actionUrl).toBeNull();
    expect(dto?.id).toBe(createdId.toString());

    createSpy.mockRejectedValueOnce(new Error('DB temporarily down'));
    const fallback = await notificationService.createForUser({
      userId,
      type: 'order',
      title: 'سفارش',
      message: 'پیام سفارش',
    });
    expect(fallback).toBeNull();
  });

  it('escapes regex metacharacters and normalizes Iranian mobile numbers in admin user search', async () => {
    const findSpy = vi.spyOn(UserModel, 'find').mockReturnValue(chainableLean([]));

    await notificationService.searchUsersForTarget('0912.*+?()');

    expect(findSpy).toHaveBeenCalledTimes(1);
    const filter = findSpy.mock.calls[0][0] as any;
    expect(Array.isArray(filter.$or)).toBe(true);
    const firstPattern = filter.$or[0].firstName.$regex as RegExp;
    expect(firstPattern.source).toContain('\\.\\*\\+\\?\\(\\)');
  });

  it('enforces userId ownership (anti-IDOR) when marking or deleting notifications', async () => {
    const ownerId = new Types.ObjectId().toString();
    const otherNotificationId = new Types.ObjectId().toString();

    const findOneSpy = vi
      .spyOn(NotificationModel, 'findOne')
      .mockResolvedValue(null as any);
    await expect(notificationService.markRead(ownerId, otherNotificationId)).rejects.toThrow(
      NotFoundError
    );
    expect(findOneSpy.mock.calls[0][0]).toEqual({
      _id: new Types.ObjectId(otherNotificationId),
      userId: new Types.ObjectId(ownerId),
    });

    const deleteSpy = vi
      .spyOn(NotificationModel, 'findOneAndDelete')
      .mockReturnValue(chainableLean(null));
    await expect(notificationService.deleteForUser(ownerId, otherNotificationId)).rejects.toThrow(
      NotFoundError
    );
    expect(deleteSpy.mock.calls[0][0]).toEqual({
      _id: new Types.ObjectId(otherNotificationId),
      userId: new Types.ObjectId(ownerId),
    });
  });

  it('hydrates welcome reward coupons with live isUsed / isExpired and roadmap-wide fallback', async () => {
    const userId = new Types.ObjectId();
    const attemptId = new Types.ObjectId();
    const couponId = new Types.ObjectId();
    const testId = new Types.ObjectId();
    const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);

    vi.spyOn(CouponModel, 'find').mockReturnValue(
      chainableLean([
        {
          _id: couponId,
          code: 'TECHA-WLC-999',
          value: 20,
          maxDiscountAmount: 200000,
          usageLimit: 1,
          usedCount: 0,
          validUntil: futureDate,
          applicableCourseIds: [],
        },
      ])
    );
    vi.spyOn(OrderModel, 'find').mockReturnValue(chainableLean([]));
    vi.spyOn(CourseModel, 'find').mockReturnValue(chainableLean([]));

    const map = await hydratePlacementRewardCoupons(
      [
        {
          _id: attemptId,
          placementTestId: testId,
          recommendedCourseId: null,
          rewardCouponId: couponId,
          rewardCouponCode: 'TECHA-WLC-999',
          rewardCouponExpiresAt: futureDate,
          rewardCouponSnapshot: {
            code: 'TECHA-WLC-999',
            discountPercent: 20,
            maxDiscountAmount: 200000,
            expiresAt: futureDate,
            courseId: null,
            courseSlug: null,
            courseTitle: 'تمام دوره‌های پولی نقشه راه',
            isRoadmapWide: true,
          },
        } as any,
      ],
      userId.toString(),
      new Map([[testId.toString(), { title: 'تعیین سطح فرانت‌اند', discountPercent: 20, maxDiscountAmount: 200000 }]])
    );

    const hydrated = map.get(attemptId.toString());
    expect(hydrated).toBeDefined();
    expect(hydrated?.code).toBe('TECHA-WLC-999');
    expect(hydrated?.isRoadmapWide).toBe(true);
    expect(hydrated?.isUsed).toBe(false);
    expect(hydrated?.isExpired).toBe(false);
    expect(hydrated?.courseTitle).toBe('تمام دوره‌های پولی نقشه راه');
    expect(hydrated?.placementTestTitle).toBe('تعیین سطح فرانت‌اند');
  });

  it('protects user and admin notification endpoints with auth and RBAC', async () => {
    const unauthUserRes = await request(app).get('/api/v1/notifications');
    expect(unauthUserRes.status).toBe(401);

    const studentId = new Types.ObjectId();
    const sessionId = new Types.ObjectId();
    vi.spyOn(authRepository, 'findSessionById').mockResolvedValue({
      _id: sessionId,
      userId: studentId,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 3600_000),
      lastUsedAt: new Date(),
    } as any);
    vi.spyOn(authRepository, 'findUserById').mockResolvedValue({
      _id: studentId,
      phoneE164: '+989120000000',
      firstName: 'سارا',
      lastName: 'تست',
      roles: ['student'],
      status: 'active',
      authVersion: 1,
      createdAt: new Date(),
    } as any);

    const token = signAccessToken({
      userId: studentId.toString(),
      sessionId: sessionId.toString(),
      roles: ['student'],
    });

    const forbiddenAdminRes = await request(app)
      .get('/api/v1/admin/notifications/broadcasts')
      .set('Cookie', [`techa_at=${token}`]);
    expect(forbiddenAdminRes.status).toBe(403);
  });
});
