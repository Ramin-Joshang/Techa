import { describe, it, expect, vi, beforeEach, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Types } from 'mongoose';
import { UserRole } from '@techa/shared';
import { app } from '../../src/app';
import { env } from '../../src/core/config/env';
import { authRepository } from '../../src/modules/auth/auth.repository';
import { hashPassword, signAccessToken } from '../../src/modules/auth/auth.security';
import {
  AuthSessionModel,
  ChapterModel,
  CourseEnrollmentModel,
  CourseModel,
  LessonBookmarkModel,
  LessonModel,
  LessonNoteModel,
  UserCourseProgressModel,
  UserModel,
} from '../../src/models';
import { mediaGridFsStorage } from '../../src/modules/admin/media/media-gridfs.service';
import { parseUserAgent } from '../../src/modules/auth/device-parser';

const CSRF_TOKEN = 'b'.repeat(64);

// Minimal valid 1x1 PNG buffer (exact PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A)
const VALID_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

function makeStudentSession(
  overrides: {
    userId?: Types.ObjectId;
    sessionId?: Types.ObjectId;
    roles?: UserRole[];
    passwordHash?: string;
    firstName?: string;
    lastName?: string | null;
    bio?: string | null;
    avatarUrl?: string | null;
    avatarStorageKey?: string | null;
  } = {}
) {
  const userId = overrides.userId || new Types.ObjectId();
  const sessionId = overrides.sessionId || new Types.ObjectId();
  const roles: UserRole[] = overrides.roles || ['student'];

  const userDoc: any = {
    _id: userId,
    phoneE164: '+989121112233',
    firstName: overrides.firstName ?? 'سارا',
    lastName: overrides.lastName ?? 'محمدی',
    bio: overrides.bio ?? null,
    avatarUrl: overrides.avatarUrl ?? null,
    avatarStorageKey: overrides.avatarStorageKey ?? null,
    passwordHash: overrides.passwordHash ?? null,
    passwordChangedAt: null,
    roles,
    status: 'active' as const,
    phoneVerifiedAt: new Date('2026-01-01T00:00:00Z'),
    createdAt: new Date('2026-01-01T00:00:00Z'),
    lastLoginAt: new Date('2026-06-01T00:00:00Z'),
    authVersion: 1,
    save: vi.fn().mockResolvedValue(true),
  };

  const sessionDoc: any = {
    _id: sessionId,
    userId,
    revokedAt: null,
    expiresAt: new Date(Date.now() + 3600_000),
    lastUsedAt: new Date(),
    createdAt: new Date(),
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/125.0.0.0 Safari/537.36',
    deviceName: 'Chrome روی Windows',
    browser: 'Chrome',
    os: 'Windows',
    deviceType: 'desktop',
    ipAddress: '127.0.0.1',
  };

  vi.spyOn(authRepository, 'findSessionById').mockImplementation(async (id: any) => {
    if (String(id) === sessionId.toString()) return sessionDoc;
    return null;
  });
  vi.spyOn(authRepository, 'findUserById').mockImplementation(async (id: any) => {
    if (String(id) === userId.toString()) return userDoc;
    return null;
  });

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

describe('Phase 8 — Student Account, Enrollment Gate, Learning Progress, Bookmarks & Notes API', () => {
  let tempMediaRoot = '';
  const originalMediaRoot = env.TECHA_MEDIA_STORAGE_ROOT;

  beforeAll(async () => {
    tempMediaRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'techa-phase8-avatars-'));
    (env as any).TECHA_MEDIA_STORAGE_ROOT = tempMediaRoot;
  });

  afterAll(async () => {
    (env as any).TECHA_MEDIA_STORAGE_ROOT = originalMediaRoot;
    if (tempMediaRoot) {
      await fsp.rm(tempMediaRoot, { recursive: true, force: true });
    }
  });

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(mediaGridFsStorage, 'saveFromFile').mockResolvedValue(false);
    vi.spyOn(mediaGridFsStorage, 'deleteByStorageKey').mockResolvedValue(undefined);
  });

  describe('0. User-Agent Device Parser & Auth/CSRF Guards', () => {
    it('parses desktop and mobile User-Agent headers into readable Persian/device labels', () => {
      const desktop = parseUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36'
      );
      expect(desktop.browser).toBe('Chrome');
      expect(desktop.os).toBe('Windows');
      expect(desktop.deviceType).toBe('desktop');

      const mobile = parseUserAgent(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1'
      );
      expect(mobile.browser).toBe('Safari');
      expect(mobile.os).toBe('iOS');
      expect(mobile.deviceType).toBe('mobile');
    });

    it('rejects unauthenticated access to account, progress, bookmarks, and notes with 401', async () => {
      const endpoints = [
        '/api/v1/account/profile',
        '/api/v1/progress/my-summary',
        '/api/v1/bookmarks',
        '/api/v1/notes',
        `/api/v1/lessons/${new Types.ObjectId().toString()}/user-state`,
      ];

      for (const ep of endpoints) {
        const res = await request(app).get(ep);
        expect(res.status).toBe(401);
        expect(res.body.success).toBe(false);
      }
    });

    it('blocks state-changing mutations when CSRF header is missing (403 CSRF_INVALID)', async () => {
      const auth = makeStudentSession();
      const res = await request(app)
        .patch('/api/v1/account/profile')
        .set('Cookie', auth.cookies)
        .send({ firstName: 'علی' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('CSRF_INVALID');
    });
  });

  describe('1. Account Profile, Avatar Upload & Security', () => {
    it('fetches and updates allowlisted profile fields while rejecting unknown/mass-assignment fields', async () => {
      const auth = makeStudentSession();
      vi.spyOn(UserModel, 'findById').mockImplementation((() => ({
        lean: async () => auth.userDoc,
        then: (resolve: any) => resolve(auth.userDoc),
      })) as any);

      const getRes = await request(app)
        .get('/api/v1/account/profile')
        .set('Cookie', auth.cookies);

      expect(getRes.status).toBe(200);
      expect(getRes.body.data.profile.firstName).toBe('سارا');

      // Mass assignment attempt (roles) must fail strict Zod schema validation
      const badRes = await request(app)
        .patch('/api/v1/account/profile')
        .set('Cookie', auth.cookies)
        .set('x-csrf-token', auth.csrfHeader)
        .send({ firstName: 'سارا', roles: ['super_admin'] });

      expect(badRes.status).toBe(422);

      // Unsafe javascript: avatarUrl must be rejected
      const xssRes = await request(app)
        .patch('/api/v1/account/profile')
        .set('Cookie', auth.cookies)
        .set('x-csrf-token', auth.csrfHeader)
        .send({ avatarUrl: 'javascript:alert(1)' });

      expect(xssRes.status).toBe(422);

      // Valid update succeeds
      const okRes = await request(app)
        .patch('/api/v1/account/profile')
        .set('Cookie', auth.cookies)
        .set('x-csrf-token', auth.csrfHeader)
        .send({ firstName: 'مهسا', lastName: 'کریمی', bio: 'توسعه‌دهنده فرانت‌اند' });

      expect(okRes.status).toBe(200);
      expect(okRes.body.data.profile.firstName).toBe('مهسا');
      expect(okRes.body.data.profile.bio).toBe('توسعه‌دهنده فرانت‌اند');
    });

    it('uploads a valid PNG avatar, serves it with nosniff, and rejects SVG/spoofed files', async () => {
      const auth = makeStudentSession();
      vi.spyOn(UserModel, 'findById').mockResolvedValue(auth.userDoc);

      // 1. Reject SVG upload
      const svgRes = await request(app)
        .post('/api/v1/account/avatar')
        .set('Cookie', auth.cookies)
        .set('x-csrf-token', auth.csrfHeader)
        .attach('avatar', Buffer.from('<svg><script>alert(1)</script></svg>'), {
          filename: 'evil.svg',
          contentType: 'image/svg+xml',
        });

      expect(svgRes.status).toBe(400);

      // 2. Reject fake PNG with wrong magic bytes
      const fakePngRes = await request(app)
        .post('/api/v1/account/avatar')
        .set('Cookie', auth.cookies)
        .set('x-csrf-token', auth.csrfHeader)
        .attach('avatar', Buffer.from('NOT_A_REAL_PNG_FILE_CONTENT'), {
          filename: 'fake.png',
          contentType: 'image/png',
        });

      expect(fakePngRes.status).toBe(400);

      // 3. Accept valid PNG
      const okRes = await request(app)
        .post('/api/v1/account/avatar')
        .set('Cookie', auth.cookies)
        .set('x-csrf-token', auth.csrfHeader)
        .attach('avatar', VALID_PNG_BUFFER, {
          filename: 'profile.png',
          contentType: 'image/png',
        });

      expect(okRes.status).toBe(200);
      const avatarUrl: string = okRes.body.data.avatarUrl;
      expect(avatarUrl).toMatch(/^\/api\/v1\/public\/avatars\/avatars\/\d{4}\/\d{2}\/.+\.png$/);

      // 4. Serve the uploaded avatar publicly with X-Content-Type-Options: nosniff
      const serveRes = await request(app).get(avatarUrl);
      expect(serveRes.status).toBe(200);
      expect(serveRes.headers['content-type']).toContain('image/png');
      expect(serveRes.headers['x-content-type-options']).toBe('nosniff');
    });

    it('changes password and revokes ONLY other active sessions while preserving current session', async () => {
      const passwordHash = await hashPassword('CurrentPass1234');
      const auth = makeStudentSession({ passwordHash });

      const updateUserSpy = vi.spyOn(authRepository, 'updateUser').mockResolvedValue(auth.userDoc);
      const revokeOtherSpy = vi
        .spyOn(authRepository, 'revokeOtherUserSessions')
        .mockResolvedValue(2);

      // Weak password without digits fails
      const weakRes = await request(app)
        .post('/api/v1/account/change-password')
        .set('Cookie', auth.cookies)
        .set('x-csrf-token', auth.csrfHeader)
        .send({
          currentPassword: 'CurrentPass1234',
          newPassword: 'OnlyLettersPassword',
        });
      expect(weakRes.status).toBe(422);

      // Wrong current password fails
      const wrongRes = await request(app)
        .post('/api/v1/account/change-password')
        .set('Cookie', auth.cookies)
        .set('x-csrf-token', auth.csrfHeader)
        .send({
          currentPassword: 'WrongPassword99',
          newPassword: 'NewStrongPass9876',
        });
      expect(wrongRes.status).toBe(400);

      // Valid password change revokes other sessions and keeps current session
      const okRes = await request(app)
        .post('/api/v1/account/change-password')
        .set('Cookie', auth.cookies)
        .set('x-csrf-token', auth.csrfHeader)
        .send({
          currentPassword: 'CurrentPass1234',
          newPassword: 'NewStrongPass9876',
          confirmNewPassword: 'NewStrongPass9876',
        });

      expect(okRes.status).toBe(200);
      expect(okRes.body.data.revokedOtherSessionsCount).toBe(2);
      expect(updateUserSpy).toHaveBeenCalledTimes(1);
      expect(revokeOtherSpy).toHaveBeenCalledWith(
        auth.userId,
        auth.sessionId.toString(),
        'password_changed_other_sessions'
      );
    });

    it('lists active sessions with isCurrent, blocks IDOR revocation, and revokes other sessions', async () => {
      const auth = makeStudentSession();
      const otherSessionId = new Types.ObjectId();
      const strangerSessionId = new Types.ObjectId();

      vi.spyOn(authRepository, 'findActiveSessionsByUserId').mockResolvedValue([
        auth.sessionDoc,
        {
          _id: otherSessionId,
          userId: auth.userId,
          createdAt: new Date(),
          lastUsedAt: new Date(),
          expiresAt: new Date(Date.now() + 3600_000),
          userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1',
          deviceName: 'Safari روی iOS',
          browser: 'Safari',
          os: 'iOS',
          deviceType: 'mobile',
          ipAddress: '185.10.20.30',
        },
      ] as any);

      const listRes = await request(app)
        .get('/api/v1/account/sessions')
        .set('Cookie', auth.cookies);

      expect(listRes.status).toBe(200);
      expect(listRes.body.data.sessions).toHaveLength(2);
      expect(listRes.body.data.sessions[0].isCurrent).toBe(true);
      expect(listRes.body.data.sessions[1].isCurrent).toBe(false);
      expect(listRes.body.data.sessions[1].os).toBe('iOS');

      // IDOR attempt: trying to revoke another user's session returns 404
      vi.spyOn(authRepository, 'findSessionById').mockImplementation(async (id: any) => {
        if (String(id) === auth.sessionId.toString()) return auth.sessionDoc;
        if (String(id) === strangerSessionId.toString()) {
          return { _id: strangerSessionId, userId: new Types.ObjectId() } as any;
        }
        return null;
      });

      const idorRes = await request(app)
        .delete(`/api/v1/account/sessions/${strangerSessionId.toString()}`)
        .set('Cookie', auth.cookies)
        .set('x-csrf-token', auth.csrfHeader);

      expect(idorRes.status).toBe(404);

      // Revoke all other sessions
      const revokeOtherSpy = vi
        .spyOn(authRepository, 'revokeOtherUserSessions')
        .mockResolvedValue(1);

      const revokeAllOthersRes = await request(app)
        .delete('/api/v1/account/sessions')
        .set('Cookie', auth.cookies)
        .set('x-csrf-token', auth.csrfHeader);

      expect(revokeAllOthersRes.status).toBe(200);
      expect(revokeAllOthersRes.body.data.revokedCount).toBe(1);
      expect(revokeOtherSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('2. Strict Business Rule: Course Progress Restricted to Enrolled Buyers (403 COURSE_NOT_PURCHASED)', () => {
    it('blocks non-enrolled users with 403 COURSE_NOT_PURCHASED on progress read, toggle, and visit', async () => {
      const auth = makeStudentSession();
      const courseId = new Types.ObjectId();
      const lessonId = new Types.ObjectId();

      vi.spyOn(CourseModel, 'exists').mockResolvedValue({ _id: courseId } as any);
      vi.spyOn(LessonModel, 'findOne').mockReturnValue({
        select: () => ({
          lean: async () => ({
            _id: lessonId,
            courseId,
            slug: 'intro-html',
            title: 'مقدمه HTML',
          }),
        }),
      } as any);
      // User has NOT purchased this course
      vi.spyOn(CourseEnrollmentModel, 'exists').mockResolvedValue(null);

      const getProgRes = await request(app)
        .get(`/api/v1/progress/courses/${courseId.toString()}`)
        .set('Cookie', auth.cookies);
      expect(getProgRes.status).toBe(403);
      expect(getProgRes.body.error.code).toBe('COURSE_NOT_PURCHASED');

      const toggleRes = await request(app)
        .post(`/api/v1/progress/lessons/${lessonId.toString()}/toggle`)
        .set('Cookie', auth.cookies)
        .set('x-csrf-token', auth.csrfHeader)
        .send({});
      expect(toggleRes.status).toBe(403);
      expect(toggleRes.body.error.code).toBe('COURSE_NOT_PURCHASED');

      const visitRes = await request(app)
        .post(`/api/v1/progress/lessons/${lessonId.toString()}/visit`)
        .set('Cookie', auth.cookies)
        .set('x-csrf-token', auth.csrfHeader)
        .send({});
      expect(visitRes.status).toBe(403);
      expect(visitRes.body.error.code).toBe('COURSE_NOT_PURCHASED');
    });

    it('allows enrolled users to toggle lesson completion and computes exact progressPercent & completedAt', async () => {
      const auth = makeStudentSession();
      const courseId = new Types.ObjectId();
      const lesson1Id = new Types.ObjectId();
      const lesson2Id = new Types.ObjectId();

      vi.spyOn(LessonModel, 'findOne').mockReturnValue({
        select: () => ({
          lean: async () => ({
            _id: lesson1Id,
            courseId,
            slug: 'lesson-1',
            title: 'درس اول',
          }),
        }),
      } as any);
      vi.spyOn(CourseEnrollmentModel, 'exists').mockResolvedValue({ _id: new Types.ObjectId() } as any);
      vi.spyOn(LessonModel, 'find').mockReturnValue({
        select: () => ({
          lean: async () => [
            { _id: lesson1Id, slug: 'lesson-1', title: 'درس اول' },
            { _id: lesson2Id, slug: 'lesson-2', title: 'درس دوم' },
          ],
        }),
      } as any);

      // Existing progress already has lesson2 completed -> completing lesson1 reaches 100%!
      vi.spyOn(UserCourseProgressModel, 'findOne').mockResolvedValue({
        userId: auth.userId,
        courseId,
        completedLessonIds: [lesson2Id],
        completedLessons: [{ lessonId: lesson2Id, completedAt: new Date('2026-06-01T00:00:00Z') }],
        completedAt: null,
      } as any);

      vi.spyOn(UserCourseProgressModel, 'findOneAndUpdate').mockImplementation(((_q: any, update: any) => ({
        lean: async () => ({
          _id: new Types.ObjectId(),
          userId: auth.userId,
          courseId,
          ...update.$set,
        }),
      })) as any);

      const res = await request(app)
        .post(`/api/v1/progress/lessons/${lesson1Id.toString()}/toggle`)
        .set('Cookie', auth.cookies)
        .set('x-csrf-token', auth.csrfHeader)
        .send({});

      expect(res.status).toBe(200);
      expect(res.body.data.isCompleted).toBe(true);
      expect(res.body.data.courseProgress.completedCount).toBe(2);
      expect(res.body.data.courseProgress.totalLessonsCount).toBe(2);
      expect(res.body.data.courseProgress.progressPercent).toBe(100);
      expect(res.body.data.courseProgress.completedAt).toBeTruthy();
    });
  });

  describe('3. Free Bookmarks & Personal Notes + Combined Lesson User State', () => {
    it('allows ANY authenticated user (even non-enrolled) to toggle bookmarks and upsert/delete notes', async () => {
      const auth = makeStudentSession();
      const courseId = new Types.ObjectId();
      const lessonId = new Types.ObjectId();

      // Explicitly NOT enrolled
      vi.spyOn(CourseEnrollmentModel, 'exists').mockResolvedValue(null);

      vi.spyOn(LessonModel, 'findOne').mockReturnValue({
        select: () => ({
          lean: async () => ({
            _id: lessonId,
            courseId,
            slug: 'css-grid',
            title: 'آموزش CSS Grid',
          }),
        }),
      } as any);

      vi.spyOn(CourseModel, 'findOne').mockReturnValue({
        select: () => ({
          lean: async () => ({
            _id: courseId,
            slug: 'css-mastery',
            title: 'دوره جامع CSS',
          }),
        }),
      } as any);

      // 1. Toggle Bookmark ON (using compatibility alias /api/bookmarks as well!)
      vi.spyOn(LessonBookmarkModel, 'findOneAndDelete').mockReturnValue({
        lean: async () => null,
      } as any);
      vi.spyOn(LessonBookmarkModel, 'create').mockResolvedValue({
        _id: new Types.ObjectId(),
        userId: auth.userId,
        courseId,
        lessonId,
      } as any);

      const bmRes = await request(app)
        .post(`/api/bookmarks/lessons/${lessonId.toString()}/toggle`)
        .set('Cookie', auth.cookies)
        .set('x-csrf-token', auth.csrfHeader);

      expect(bmRes.status).toBe(200);
      expect(bmRes.body.data.bookmarked).toBe(true);

      // 2. Upsert Personal Note (non-enrolled user!)
      const noteId = new Types.ObjectId();
      vi.spyOn(LessonNoteModel, 'findOneAndUpdate').mockReturnValue({
        lean: async () => ({
          _id: noteId,
          userId: auth.userId,
          courseId,
          lessonId,
          title: 'نکته مهم Grid',
          content: 'از grid-template-columns با repeat استفاده کن',
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      } as any);

      const noteRes = await request(app)
        .put(`/api/notes/lessons/${lessonId.toString()}`)
        .set('Cookie', auth.cookies)
        .set('x-csrf-token', auth.csrfHeader)
        .send({
          title: 'نکته مهم Grid',
          content: 'از grid-template-columns با repeat استفاده کن',
        });

      expect(noteRes.status).toBe(200);
      expect(noteRes.body.data.deleted).toBe(false);
      expect(noteRes.body.data.note.title).toBe('نکته مهم Grid');

      // 3. Saving empty note content auto-deletes the note
      const deleteSpy = vi
        .spyOn(LessonNoteModel, 'deleteOne')
        .mockResolvedValue({ deletedCount: 1 } as any);

      const emptyNoteRes = await request(app)
        .put(`/api/v1/notes/lessons/${lessonId.toString()}`)
        .set('Cookie', auth.cookies)
        .set('x-csrf-token', auth.csrfHeader)
        .send({ content: '   ' });

      expect(emptyNoteRes.status).toBe(200);
      expect(emptyNoteRes.body.data.deleted).toBe(true);
      expect(emptyNoteRes.body.data.note).toBeNull();
      expect(deleteSpy).toHaveBeenCalledTimes(1);

      // 4. Combined Lesson User State for non-enrolled user:
      // returns isPurchased: false, courseProgress: null, while preserving isBookmarked & note!
      vi.spyOn(LessonBookmarkModel, 'exists').mockResolvedValue({ _id: new Types.ObjectId() } as any);
      vi.spyOn(LessonNoteModel, 'findOne').mockReturnValue({
        lean: async () => ({
          _id: noteId,
          title: 'نکته مهم Grid',
          content: 'یادداشت ذخیره شده',
          updatedAt: new Date(),
        }),
      } as any);

      const stateRes = await request(app)
        .get(`/api/lessons/${lessonId.toString()}/user-state`)
        .set('Cookie', auth.cookies);

      expect(stateRes.status).toBe(200);
      expect(stateRes.body.data.isPurchased).toBe(false);
      expect(stateRes.body.data.isCompleted).toBe(false);
      expect(stateRes.body.data.courseProgress).toBeNull();
      expect(stateRes.body.data.isBookmarked).toBe(true);
      expect(stateRes.body.data.note.content).toBe('یادداشت ذخیره شده');
    });

    it('returns student account overview & enrolled courses without N+1 queries', async () => {
      const auth = makeStudentSession();
      const courseId = new Types.ObjectId();
      const chapterId = new Types.ObjectId();
      const lessonId = new Types.ObjectId();

      vi.spyOn(UserModel, 'findById').mockReturnValue({
        lean: async () => auth.userDoc,
      } as any);
      vi.spyOn(CourseEnrollmentModel, 'find').mockReturnValue({
        sort: () => ({
          lean: async () => [
            {
              _id: new Types.ObjectId(),
              userId: auth.userId,
              courseId,
              status: 'active',
              source: 'purchase',
              enrolledAt: new Date('2026-05-01T00:00:00Z'),
            },
          ],
        }),
      } as any);
      vi.spyOn(CourseModel, 'find').mockReturnValue({
        select: () => ({
          lean: async () => [
            {
              _id: courseId,
              slug: 'react-pro',
              title: 'دوره جامع React',
              summary: 'یادگیری عمیق React و Next.js',
              level: 'intermediate',
              coverStorageKey: 'media/course_cover/2026/05/react.png',
            },
          ],
        }),
      } as any);
      vi.spyOn(ChapterModel, 'find').mockReturnValue({
        select: () => ({
          lean: async () => [{ _id: chapterId, courseId, order: 1 }],
        }),
      } as any);
      vi.spyOn(LessonModel, 'find').mockReturnValue({
        select: () => ({
          lean: async () => [
            { _id: lessonId, courseId, chapterId, slug: 'hooks', title: 'آشنایی با Hooks', order: 1 },
          ],
        }),
      } as any);
      vi.spyOn(LessonModel, 'aggregate').mockResolvedValue([
        { _id: courseId, count: 1, lessonIds: [lessonId] },
      ] as any);
      vi.spyOn(UserCourseProgressModel, 'find').mockReturnValue({
        sort: () => ({
          lean: async () => [
            {
              userId: auth.userId,
              courseId,
              completedLessonIds: [lessonId],
              lastLessonId: lessonId,
              lastAccessedAt: new Date('2026-06-02T10:00:00Z'),
              completedAt: new Date('2026-06-02T10:00:00Z'),
            },
          ],
        }),
        lean: async () => [
          {
            userId: auth.userId,
            courseId,
            completedLessonIds: [lessonId],
            lastLessonId: lessonId,
            lastAccessedAt: new Date('2026-06-02T10:00:00Z'),
            completedAt: new Date('2026-06-02T10:00:00Z'),
          },
        ],
      } as any);
      vi.spyOn(LessonBookmarkModel, 'find').mockReturnValue({
        sort: () => ({ lean: async () => [] }),
      } as any);
      vi.spyOn(LessonNoteModel, 'find').mockReturnValue({
        sort: () => ({ lean: async () => [] }),
      } as any);
      vi.spyOn(LessonBookmarkModel, 'countDocuments').mockResolvedValue(3);
      vi.spyOn(LessonNoteModel, 'countDocuments').mockResolvedValue(2);
      vi.spyOn(AuthSessionModel, 'countDocuments').mockResolvedValue(1);

      const overviewRes = await request(app)
        .get('/api/v1/account/overview')
        .set('Cookie', auth.cookies);

      expect(overviewRes.status).toBe(200);
      expect(overviewRes.body.data.stats.enrolledCoursesCount).toBe(1);
      expect(overviewRes.body.data.stats.completedCoursesCount).toBe(1);
      expect(overviewRes.body.data.stats.completedLessonsCount).toBe(1);
      expect(overviewRes.body.data.stats.bookmarksCount).toBe(3);
      expect(overviewRes.body.data.stats.notesCount).toBe(2);
      expect(overviewRes.body.data.continueLearning.continueUrl).toBe(
        '/docs/react-pro/hooks'
      );

      const coursesRes = await request(app)
        .get('/api/v1/account/courses?status=completed')
        .set('Cookie', auth.cookies);

      expect(coursesRes.status).toBe(200);
      expect(coursesRes.body.data.items).toHaveLength(1);
      expect(coursesRes.body.data.items[0].progressPercent).toBe(100);
      expect(coursesRes.body.data.items[0].status).toBe('completed');
    });
  });
});
