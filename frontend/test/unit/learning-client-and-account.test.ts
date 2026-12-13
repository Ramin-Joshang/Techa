import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CourseProgressSummaryItemDto, CoursePublicDto } from '@techa/shared';
import {
  accountClient,
  isCourseNotPurchasedError,
  learningClient,
} from '../../src/lib/learning-client';
import DocCard from '../../src/components/docs/DocCard';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement('a', { href, ...rest }, children),
}));

vi.mock('next/image', () => ({
  default: (props: Record<string, unknown>) => React.createElement('img', props),
}));

describe('Phase 8 Learning Client & Course Progress Card', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('propagates 403 COURSE_NOT_PURCHASED from toggleLessonProgress cleanly', async () => {
    const mockFetch = vi.fn(async (url: string) => {
      if (url === '/api/v1/auth/csrf') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { csrfToken: 'csrf_learn_123' } }),
        } as unknown as Response;
      }
      return {
        ok: false,
        status: 403,
        json: async () => ({
          success: false,
          error: {
            code: 'COURSE_NOT_PURCHASED',
            message: 'ثبت پیشرفت یادگیری فقط برای دانشجویان ثبت‌نام‌شده در این دوره مجاز است',
          },
        }),
      } as unknown as Response;
    });

    global.fetch = mockFetch as unknown as typeof fetch;

    try {
      await learningClient.toggleLessonProgress('507f1f77bcf86cd799439011');
      expect.unreachable('Expected 403 COURSE_NOT_PURCHASED');
    } catch (err) {
      expect(isCourseNotPurchasedError(err)).toBe(true);
    }
  });

  it('uploads avatar via multipart FormData with credentials include and CSRF header', async () => {
    const mockFetch = vi.fn(async (url: string, _init?: RequestInit) => {
      if (url === '/api/v1/auth/csrf') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { csrfToken: 'csrf_avatar_999' } }),
        } as unknown as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: {
            avatarUrl: '/api/v1/public/avatars/avatars/2026/12/test.png',
            profile: {
              id: 'u1',
              phoneE164: '+989120000000',
              phoneMasked: '+98 912 *** 0000',
              firstName: 'Ali',
              lastName: null,
              bio: null,
              avatarUrl: '/api/v1/public/avatars/avatars/2026/12/test.png',
              roles: ['student'],
              status: 'active',
              phoneVerified: true,
              createdAt: '2026-12-01T00:00:00.000Z',
              lastLoginAt: null,
              passwordChangedAt: null,
            },
          },
        }),
      } as unknown as Response;
    });

    global.fetch = mockFetch as unknown as typeof fetch;

    const fakeFile = new File([new Uint8Array([137, 80, 78, 71])], 'avatar.png', {
      type: 'image/png',
    });
    const res = await accountClient.uploadAvatar(fakeFile);
    expect(res.avatarUrl).toBe('/api/v1/public/avatars/avatars/2026/12/test.png');

    const uploadCall = mockFetch.mock.calls.find(([u]) => u === '/api/v1/account/avatar');
    expect(uploadCall?.[1]?.credentials).toBe('include');
    expect(uploadCall?.[1]?.body).toBeInstanceOf(FormData);
    const headers = new Headers(uploadCall?.[1]?.headers);
    expect(headers.get('x-csrf-token')).toBe('csrf_avatar_999');
    expect(headers.get('content-type')).toBeNull();
  });

  const sampleCourse: CoursePublicDto = {
    id: '507f1f77bcf86cd799439022',
    slug: 'react-modern',
    title: 'آموزش جامع React 19',
    summary: 'یادگیری مدرن React با TypeScript و معماری کامپوننت‌ها',
    description: 'دوره کامل آموزش عملی React 19',
    level: 'intermediate',
    tags: ['react', 'typescript'],
    prerequisites: ['JavaScript'],
    targetAudience: ['توسعه‌دهندگان فرانت‌اند'],
    seo: {
      metaTitle: 'آموزش جامع React 19',
      metaDescription: 'یادگیری مدرن React با TypeScript',
    },
    order: 1,
    price: 0,
    discountPrice: null,
    isFree: true,
    effectivePrice: 0,
    discountPercent: 0,
    stats: {
      totalChapters: 4,
      totalLessons: 10,
      estimatedReadingTimeMinutes: 90,
    },
  };

  it('renders DocCard without progress bar when user is not enrolled', () => {
    const html = renderToStaticMarkup(React.createElement(DocCard, { course: sampleCourse }));
    expect(html).toContain('href="/docs/react-modern"');
    expect(html).toContain('مشاهده دوره');
    expect(html).not.toContain('ادامه یادگیری');
  });

  it('renders DocCard with progress meter and always links to course detail page when enrolled', () => {
    const progress: CourseProgressSummaryItemDto = {
      courseId: sampleCourse.id,
      progressPercent: 40,
      completedCount: 4,
      totalLessonsCount: 10,
      lastLessonId: '507f1f77bcf86cd799439033',
      lastLessonSlug: 'hooks-deep-dive',
      lastLessonTitle: 'آشنایی عمیق با هوک‌ها',
      lastAccessedAt: '2026-12-03T12:00:00.000Z',
      completedAt: null,
    };

    const html = renderToStaticMarkup(
      React.createElement(DocCard, {
        course: { ...sampleCourse, exercisesCount: 12 },
        progress,
      })
    );
    expect(html).toContain('href="/docs/react-modern"');
    expect(html).not.toContain('href="/docs/react-modern/hooks-deep-dive"');
    expect(html).toContain('مشاهده دوره');
    expect(html).not.toContain('ادامه یادگیری');
    expect(html).toContain('width:40%');
    expect(html).toContain('تمرین');
  });
});
