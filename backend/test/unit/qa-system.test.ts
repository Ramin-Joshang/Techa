import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Types } from 'mongoose';
import {
  QaAttachmentSchema,
  QaCreateAnswerSchema,
  QaCreateQuestionSchema,
  hasAdminPermission,
  isSafeQaImageUrl,
  normalizeQaTag,
} from '@techa/shared';
import {
  buildQaExcerpt,
  extractSimilarKeywords,
  generateQaSlug,
  isStaffRoles,
  qaService,
} from '../../src/modules/qa/qa.service';
import {
  resolveAllowedQaImageSpec,
  resolveQaImageMimeByExt,
} from '../../src/modules/qa/qa-image-storage.service';
import { verifyMagicBytes } from '../../src/modules/admin/media/media-validation';
import { QaQuestionModel } from '../../src/models/qa-question.model';
import { QaAnswerModel } from '../../src/models/qa-answer.model';
import { QaVoteModel } from '../../src/models/qa-vote.model';
import { CourseModel } from '../../src/models/course.model';
import { LessonModel } from '../../src/models/lesson.model';
import { CourseEnrollmentModel } from '../../src/models/course-enrollment.model';
import { UserModel } from '../../src/models/user.model';
import * as dbStatus from '../../src/core/database/database-status';
import { notificationService } from '../../src/modules/notifications/notification.service';
import { CourseNotPurchasedError } from '../../src/modules/learning/enrollment.service';

describe('Unified Hybrid Q&A System — Security, Schemas & Logic', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(dbStatus, 'isDatabaseConnected').mockReturnValue(true);
  });

  describe('Safe Image URL & Attachment Validation', () => {
    it('accepts safe uploaded qa-images paths and https URLs', () => {
      expect(isSafeQaImageUrl('/api/v1/public/qa-images/2026/12/abc-123.png')).toBe(true);
      expect(isSafeQaImageUrl('/api/v1/public/qa-images/2026/12/abc-123.jpg')).toBe(true);
      expect(isSafeQaImageUrl('/api/v1/public/qa-images/2026/12/abc-123.webp')).toBe(true);
      expect(isSafeQaImageUrl('https://cdn.example.com/shots/error.png')).toBe(true);
    });

    it('rejects XSS vectors, dangerous extensions, protocol-relative, http, and path traversal', () => {
      expect(isSafeQaImageUrl('javascript:alert(1)')).toBe(false);
      expect(isSafeQaImageUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
      expect(isSafeQaImageUrl('data:image/png;base64,iVBOR')).toBe(false);
      expect(isSafeQaImageUrl('//evil.example.com/a.png')).toBe(false);
      expect(isSafeQaImageUrl('http://insecure.example.com/a.png')).toBe(false);
      expect(isSafeQaImageUrl('/api/v1/public/qa-images/../avatars/secret.png')).toBe(false);
      expect(isSafeQaImageUrl('/api/v1/public/qa-images/2026/12/xss.svg')).toBe(false);
      expect(isSafeQaImageUrl('/api/v1/public/qa-images/2026/12/payload.html')).toBe(false);
      expect(isSafeQaImageUrl('https://cdn.example.com/vector.svg')).toBe(false);
      expect(isSafeQaImageUrl('https://cdn.example.com/file.php')).toBe(false);
      expect(QaAttachmentSchema.safeParse({ url: '/api/v1/public/qa-images/x.svg' }).success).toBe(false);
    });

    it('allows only jpg/png/webp upload specs and verifies real magic bytes', () => {
      expect(resolveAllowedQaImageSpec('image/jpeg', '.jpg')?.canonicalExt).toBe('jpg');
      expect(resolveAllowedQaImageSpec('image/png', '.png')?.canonicalExt).toBe('png');
      expect(resolveAllowedQaImageSpec('image/webp', '.webp')?.canonicalExt).toBe('webp');
      expect(resolveAllowedQaImageSpec('image/svg+xml', '.svg')).toBeNull();
      expect(resolveAllowedQaImageSpec('text/html', '.html')).toBeNull();
      expect(resolveAllowedQaImageSpec('image/gif', '.gif')).toBeNull();

      expect(resolveQaImageMimeByExt('qa-images/2026/12/a.jpg')).toBe('image/jpeg');
      expect(resolveQaImageMimeByExt('qa-images/2026/12/a.png')).toBe('image/png');
      expect(resolveQaImageMimeByExt('qa-images/2026/12/a.webp')).toBe('image/webp');
      expect(resolveQaImageMimeByExt('qa-images/2026/12/a.svg')).toBeNull();

      // JPEG magic bytes
      expect(verifyMagicBytes(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]), 'image/jpeg')).toBe(true);
      // PNG magic bytes
      expect(
        verifyMagicBytes(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'image/png')
      ).toBe(true);
      // WebP magic bytes
      expect(verifyMagicBytes(Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'latin1'), 'image/webp')).toBe(true);
      // Spoofed SVG/HTML claiming image/png must fail
      expect(verifyMagicBytes(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg">'), 'image/png')).toBe(false);
      expect(verifyMagicBytes(Buffer.from('<html><script>alert(1)</script></html>'), 'image/jpeg')).toBe(false);
    });
  });

  describe('Zod Schema & Tag Normalization', () => {
    it('normalizes and deduplicates tags and enforces scope requirements', () => {
      expect(normalizeQaTag('  React JS  ')).toBe('react-js');
      expect(normalizeQaTag('هوک‌های ری‌اکت')).toBe('هوک‌های-ری‌اکت');

      const missingCourse = QaCreateQuestionSchema.safeParse({
        title: 'مشکل در استفاده از هوک useEffect',
        body: 'وقتی این هوک را در کامپوننت صدا می‌زنم دوبار اجرا می‌شود.',
        scope: 'course',
      });
      expect(missingCourse.success).toBe(false);

      const missingLesson = QaCreateQuestionSchema.safeParse({
        title: 'خطا در تمرین بخش دوم دوره',
        body: 'کد من روی خط ۱۲ خطای undefined می‌دهد و متوجه دلیلش نمی‌شوم.',
        scope: 'lesson',
        courseId: new Types.ObjectId().toString(),
      });
      expect(missingLesson.success).toBe(false);

      const validGeneral = QaCreateQuestionSchema.safeParse({
        title: 'تفاوت interface و type در TypeScript',
        body: 'در چه مواقعی بهتر است از interface و در چه مواقعی از type استفاده کنیم؟',
        scope: 'general',
        tags: ['TypeScript', 'typescript', 'Frontend'],
      });
      expect(validGeneral.success).toBe(true);
      if (validGeneral.success) {
        expect(validGeneral.data.tags).toEqual(['typescript', 'frontend']);
      }
    });

    it('rejects more than 2 image attachments on answers and questions', () => {
      const tooMany = QaCreateAnswerSchema.safeParse({
        body: 'این راه‌حل را امتحان کنید تا مشکل حل شود.',
        attachments: [
          { url: '/api/v1/public/qa-images/2026/12/a.png' },
          { url: '/api/v1/public/qa-images/2026/12/b.png' },
          { url: '/api/v1/public/qa-images/2026/12/c.png' },
        ],
      });
      expect(tooMany.success).toBe(false);
    });
  });

  describe('RBAC, Slugs & Text Helpers', () => {
    it('grants qa:read and qa:manage to staff roles only', () => {
      expect(hasAdminPermission(['student'], 'qa:read')).toBe(false);
      expect(hasAdminPermission(['student'], 'qa:manage')).toBe(false);
      expect(hasAdminPermission(['content_editor'], 'qa:read')).toBe(true);
      expect(hasAdminPermission(['content_editor'], 'qa:manage')).toBe(true);
      expect(hasAdminPermission(['admin'], 'qa:read')).toBe(true);
      expect(hasAdminPermission(['super_admin'], 'qa:manage')).toBe(true);

      expect(isStaffRoles(['student'])).toBe(false);
      expect(isStaffRoles(['content_editor'])).toBe(true);
      expect(isStaffRoles(['content_manager'])).toBe(true);
      expect(isStaffRoles(['admin'])).toBe(true);
      expect(isStaffRoles(['super_admin'])).toBe(true);
    });

    it('generates clean slugs for mixed and Persian-only titles', () => {
      expect(generateQaSlug('How to fix React useEffect loop?', 'abcd1234')).toBe(
        'how-to-fix-react-useeffect-loop-abcd1234'
      );
      expect(generateQaSlug('چطور خطای رندر در نکست جی اس را حل کنم؟', 'ef901234')).toBe(
        'q-ef901234'
      );
    });

    it('extracts meaningful keywords and clean excerpts', () => {
      const kws = extractSimilarKeywords('چطور خطای useEffect در React را حل کنم؟');
      expect(kws).toContain('useeffect');
      expect(kws).toContain('react');
      expect(kws).not.toContain('در');

      const excerpt = buildQaExcerpt('متن اولیه ```js\nconst x = 1;\n``` متن پایانی');
      expect(excerpt).toContain('[کد]');
      expect(excerpt).not.toContain('const x = 1');
    });
  });

  describe('Enrolled-Only Privacy & Access Control', () => {
    it('blocks guests and non-enrolled students with COURSE_NOT_PURCHASED on enrolled_only question', async () => {
      const qId = new Types.ObjectId();
      const courseId = new Types.ObjectId();
      const authorId = new Types.ObjectId();

      vi.spyOn(QaQuestionModel, 'findOne').mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          _id: qId,
          slug: 'paid-lesson-q-1234abcd',
          title: 'سوال مربوط به درس پولی دوره ری‌اکت',
          body: 'این سوال محتوای اختصاصی درس پولی را شامل می‌شود.',
          scope: 'lesson',
          visibility: 'enrolled_only',
          status: 'open',
          tags: [],
          attachments: [],
          authorId,
          isEnrolledAuthor: true,
          courseId,
          lessonId: new Types.ObjectId(),
          acceptedAnswerId: null,
          viewsCount: 5,
          upvotesCount: 1,
          answersCount: 0,
          isPinned: false,
          isHidden: false,
          hasInstructorReply: false,
          needsInstructorReply: true,
          lastActivityAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      } as never);

      // Guest -> 403 COURSE_NOT_PURCHASED
      await expect(qaService.getQuestionByIdOrSlug('paid-lesson-q-1234abcd', null)).rejects.toMatchObject({
        statusCode: 403,
        code: 'COURSE_NOT_PURCHASED',
      });

      // Non-enrolled student -> 403 COURSE_NOT_PURCHASED
      vi.spyOn(CourseEnrollmentModel, 'exists').mockResolvedValue(null as never);
      await expect(
        qaService.getQuestionByIdOrSlug('paid-lesson-q-1234abcd', {
          userId: new Types.ObjectId().toString(),
          roles: ['student'],
        })
      ).rejects.toBeInstanceOf(CourseNotPurchasedError);

      // Active enrolled student -> succeeds
      vi.spyOn(CourseEnrollmentModel, 'exists').mockResolvedValue({ _id: new Types.ObjectId() } as never);
      vi.spyOn(QaQuestionModel, 'updateOne').mockResolvedValue({} as never);
      vi.spyOn(QaAnswerModel, 'find').mockReturnValue({
        sort: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }),
      } as never);
      vi.spyOn(UserModel, 'find').mockReturnValue({
        lean: vi.fn().mockResolvedValue([{ _id: authorId, firstName: 'علی', lastName: 'رضایی', roles: ['student'] }]),
      } as never);
      vi.spyOn(CourseModel, 'find').mockReturnValue({
        lean: vi.fn().mockResolvedValue([{ _id: courseId, slug: 'react', title: 'React Pro', price: 500000, isFree: false }]),
      } as never);
      vi.spyOn(LessonModel, 'find').mockReturnValue({
        lean: vi.fn().mockResolvedValue([]),
      } as never);
      vi.spyOn(QaVoteModel, 'find').mockReturnValue({
        lean: vi.fn().mockResolvedValue([]),
      } as never);

      const detail = await qaService.getQuestionByIdOrSlug('paid-lesson-q-1234abcd', {
        userId: new Types.ObjectId().toString(),
        roles: ['student'],
      });
      expect(detail.visibility).toBe('enrolled_only');
      expect(detail.author.displayName).toBe('علی رضایی');
    });

    it('prevents non-enrolled students from posting a question on a paid lesson', async () => {
      const courseId = new Types.ObjectId();
      const lessonId = new Types.ObjectId();

      vi.spyOn(CourseModel, 'findById').mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          _id: courseId,
          slug: 'nextjs-pro',
          title: 'Next.js Pro',
          price: 900000,
          discountPrice: null,
          isFree: false,
          status: 'published',
        }),
      } as never);
      vi.spyOn(CourseEnrollmentModel, 'exists').mockResolvedValue(null as never);
      vi.spyOn(LessonModel, 'findOne').mockReturnValue({
        lean: vi.fn().mockResolvedValue({ _id: lessonId, status: 'published' }),
      } as never);

      await expect(
        qaService.createQuestion(
          {
            title: 'سوال درباره کشینگ در اپ روتر',
            body: 'آیا در این درس کش کردن پاسخ fetch خودکار انجام می‌شود؟',
            scope: 'lesson',
            courseId: courseId.toString(),
            lessonId: lessonId.toString(),
            tags: ['nextjs'],
            attachments: [],
          },
          { userId: new Types.ObjectId().toString(), roles: ['student'] }
        )
      ).rejects.toMatchObject({
        statusCode: 403,
        code: 'COURSE_NOT_PURCHASED',
      });
    });
  });

  describe('Instructor Reply & Notification Hooks', () => {
    it('marks instructor reply, clears needsInstructorReply, and notifies question author (skipping self-reply)', async () => {
      const questionId = new Types.ObjectId();
      const questionAuthorId = new Types.ObjectId();
      const staffUserId = new Types.ObjectId();
      const answerId = new Types.ObjectId();

      vi.spyOn(QaQuestionModel, 'findById').mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          _id: questionId,
          slug: 'hook-question-1234',
          title: 'چرا useState فوراً آپدیت نمی‌شود؟',
          body: 'بعد از صدا زدن setState مقدار قبلی لاگ می‌شود.',
          scope: 'general',
          visibility: 'public',
          status: 'open',
          authorId: questionAuthorId,
          courseId: null,
        }),
      } as never);
      vi.spyOn(QaAnswerModel, 'create').mockResolvedValue({
        _id: answerId,
        questionId,
        authorId: staffUserId,
        body: 'تغییر state در ری‌اکت ناهمگام و در رندر بعدی اعمال می‌شود.',
        codeSnippet: null,
        attachments: [],
        isInstructorReply: true,
        isAccepted: false,
        upvotesCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as never);
      const qUpdateSpy = vi.spyOn(QaQuestionModel, 'updateOne').mockResolvedValue({} as never);
      const notifySpy = vi.spyOn(notificationService, 'createForUser').mockResolvedValue(null);
      vi.spyOn(UserModel, 'find').mockReturnValue({
        lean: vi.fn().mockResolvedValue([
          { _id: staffUserId, firstName: 'مدرس', lastName: 'تکا', roles: ['admin'] },
        ]),
      } as never);

      const ans = await qaService.createAnswer(
        questionId.toString(),
        {
          body: 'تغییر state در ری‌اکت ناهمگام و در رندر بعدی اعمال می‌شود.',
          attachments: [],
        },
        { userId: staffUserId.toString(), roles: ['admin'] }
      );

      expect(ans.isInstructorReply).toBe(true);
      expect(qUpdateSpy).toHaveBeenCalledWith(
        { _id: questionId },
        expect.objectContaining({
          $inc: { answersCount: 1 },
          $set: expect.objectContaining({
            hasInstructorReply: true,
            needsInstructorReply: false,
          }),
        })
      );
      expect(notifySpy).toHaveBeenCalledTimes(1);
      expect(notifySpy).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: questionAuthorId,
          actionUrl: '/qa/hook-question-1234',
        })
      );

      // Self-reply must NOT send notification
      notifySpy.mockClear();
      await qaService.createAnswer(
        questionId.toString(),
        {
          body: 'یک نکته تکمیلی از طرف خودم برای این سوال.',
          attachments: [],
        },
        { userId: questionAuthorId.toString(), roles: ['student'] }
      );
      expect(notifySpy).not.toHaveBeenCalled();
    });
  });
});
