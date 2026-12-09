import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  AdminCloneSmsTemplateDtoSchema,
  AdminCreateSmsTemplateDtoSchema,
  CreateContentReportDtoSchema,
  QuickSearchQuerySchema,
  findInvalidKavenegarTokens,
  hasKavenegarSmsPrimaryToken,
  hasKavenegarVoicePrimaryToken,
} from '@techa/shared';
import {
  KavenegarAdminService,
  normalizeResendFailed,
  redactKavenegarSecret,
} from '../../src/modules/admin/sms/kavenegar-admin.service';
import { sanitizeReportPageUrl } from '../../src/modules/content-reports/content-reports.service';
import { kavenegarProvider } from '../../src/modules/auth/otp/kavenegar.provider';
import { adminAuditService } from '../../src/modules/admin/audit/audit.service';

describe('Platform Features: Kavenegar SMS Admin, Content Reports & Quick Search', () => {
  describe('1. Kavenegar Validation Rules & Token Whitelist', () => {
    it('accepts valid template names and rejects spaces, underscores, or Persian characters', () => {
      const valid = AdminCreateSmsTemplateDtoSchema.safeParse({
        sourceType: 0,
        sendMethod: 1,
        sourceUrl: 'https://techa.ir',
        sourceName: 'تکا',
        fallBackMethod: 3,
        name: 'techa-otp-2026',
        textMessage: 'کد تایید شما در تکا: %token و %token2 و %token10 و %token20',
      });
      expect(valid.success).toBe(true);

      const withUnderscore = AdminCreateSmsTemplateDtoSchema.safeParse({
        sourceType: 0,
        sendMethod: 1,
        sourceUrl: 'https://techa.ir',
        sourceName: 'تکا',
        fallBackMethod: 3,
        name: 'techa_otp',
        textMessage: 'کد: %token',
      });
      expect(withUnderscore.success).toBe(false);

      const withSpace = AdminCreateSmsTemplateDtoSchema.safeParse({
        sourceType: 0,
        sendMethod: 1,
        sourceUrl: 'https://techa.ir',
        sourceName: 'تکا',
        fallBackMethod: 3,
        name: 'techa otp',
        textMessage: 'کد: %token',
      });
      expect(withSpace.success).toBe(false);
    });

    it('rejects disallowed token suffixes like %token4, %token5, %token1, %token100', () => {
      expect(findInvalidKavenegarTokens('کد %token و %token2 و %token3 و %token10 و %token20')).toEqual(
        []
      );
      expect(findInvalidKavenegarTokens('کد %token4 و %token5 و %token100')).toEqual([
        '%token4',
        '%token5',
        '%token100',
      ]);

      const invalidTpl = AdminCreateSmsTemplateDtoSchema.safeParse({
        sourceType: 0,
        sendMethod: 1,
        sourceUrl: 'https://techa.ir',
        sourceName: 'تکا',
        fallBackMethod: 3,
        name: 'techa-invalid-token',
        textMessage: 'کد شما: %token و %token4',
      });
      expect(invalidTpl.success).toBe(false);
    });

    it('enforces %token for SMS, %token/$token for Voice, and switchTTL (1..5) when fallback enabled', () => {
      expect(hasKavenegarSmsPrimaryToken('کد شما %token است')).toBe(true);
      expect(hasKavenegarSmsPrimaryToken('کد شما %token2 است')).toBe(false);
      expect(hasKavenegarVoicePrimaryToken('کد صوتی $token است')).toBe(true);

      const missingPrimaryToken = AdminCreateSmsTemplateDtoSchema.safeParse({
        sourceType: 0,
        sendMethod: 1,
        sourceUrl: 'https://techa.ir',
        sourceName: 'تکا',
        fallBackMethod: 3,
        name: 'techa-no-token',
        textMessage: 'کد تایید شما بدون توکن',
      });
      expect(missingPrimaryToken.success).toBe(false);

      const fallbackMissingTtl = AdminCreateSmsTemplateDtoSchema.safeParse({
        sourceType: 0,
        sendMethod: 1,
        sourceUrl: 'https://techa.ir',
        sourceName: 'تکا',
        fallBackMethod: 2,
        name: 'techa-fallback-voice',
        textMessage: 'کد پیامک: %token',
        voiceMessage: 'کد صوتی: $token',
      });
      expect(fallbackMissingTtl.success).toBe(false);

      const fallbackValid = AdminCreateSmsTemplateDtoSchema.safeParse({
        sourceType: 0,
        sendMethod: 1,
        sourceUrl: 'https://techa.ir',
        sourceName: 'تکا',
        fallBackMethod: 2,
        switchTTL: 3,
        name: 'techa-fallback-voice',
        textMessage: 'کد پیامک: %token',
        voiceMessage: 'کد صوتی: $token',
      });
      expect(fallbackValid.success).toBe(true);
    });

    it('validates clone DTO requires sourceTemplateId or sourceTemplateName and valid newTemplateName', () => {
      expect(
        AdminCloneSmsTemplateDtoSchema.safeParse({
          sourceTemplateId: 123,
          newTemplateName: 'techa-otp-v2',
        }).success
      ).toBe(true);

      expect(
        AdminCloneSmsTemplateDtoSchema.safeParse({
          newTemplateName: 'techa-otp-v2',
        }).success
      ).toBe(false);
    });
  });

  describe('2. KavenegarAdminService Proxy, Normalization & Secret Redaction', () => {
    const fakeSecretKey = 'SUPER_SECRET_KAVENEGAR_KEY_987654321';
    const service = new KavenegarAdminService();
    const originalFetch = global.fetch;

    beforeEach(() => {
      vi.spyOn(kavenegarProvider, 'getApiKey').mockReturnValue(fakeSecretKey);
      vi.spyOn(adminAuditService, 'record').mockResolvedValue({} as any);
    });

    afterEach(() => {
      global.fetch = originalFetch;
      vi.restoreAllMocks();
    });

    it('redacts Kavenegar API key completely from URLs and messages', () => {
      const leaked = `Failed GET https://api.kavenegar.com/v1/${fakeSecretKey}/account/info.json`;
      const redacted = redactKavenegarSecret(leaked, fakeSecretKey);
      expect(redacted).not.toContain(fakeSecretKey);
      expect(redacted).toContain('[REDACTED_API_KEY]');
    });

    it('normalizes resendfailed values reliably', () => {
      expect(normalizeResendFailed('true')).toBe('enabled');
      expect(normalizeResendFailed(true)).toBe('enabled');
      expect(normalizeResendFailed('enabled')).toBe('enabled');
      expect(normalizeResendFailed('false')).toBe('disabled');
      expect(normalizeResendFailed('disabled')).toBe('disabled');
    });

    it('converts Rial credit to Toman on getAccountInfo and normalizes getAccountConfig', async () => {
      global.fetch = vi.fn().mockImplementation(async (url: string) => {
        if (url.includes('account/info.json')) {
          return {
            ok: true,
            status: 200,
            text: async () =>
              JSON.stringify({
                return: { status: 200, message: 'تایید شد' },
                entries: { remaincredit: 125005, expiredate: 1893456000, type: 'master' },
              }),
          } as any;
        }
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              return: { status: 200, message: 'تایید شد' },
              entries: {
                apilogs: 'justfaults',
                debugmode: 'disabled',
                defaultsender: '2000500666',
                mincreditalarm: 500000,
                resendfailed: 'true',
              },
            }),
        } as any;
      });

      const info = await service.getAccountInfo();
      expect(info.remainCreditRial).toBe(125005);
      expect(info.remainCreditToman).toBe(12500);
      expect(info.type).toBe('master');
      expect(info.expireDateIso).toBe(new Date(1893456000 * 1000).toISOString());

      const cfg = await service.getAccountConfig();
      expect(cfg.resendfailed).toBe('enabled');
      expect(cfg.mincreditalarmRial).toBe(500000);
      expect(cfg.mincreditalarmToman).toBe(50000);
    });

    it('maps Kavenegar 407 error to clear Persian IP-whitelist message without leaking API key', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 407,
        text: async () =>
          JSON.stringify({
            return: { status: 407, message: `Access denied for key ${fakeSecretKey}` },
          }),
      } as any);

      await expect(service.getAccountInfo()).rejects.toMatchObject({
        statusCode: 403,
        code: 'KAVENEGAR_ACCESS_DENIED_407',
      });

      try {
        await service.getAccountInfo();
      } catch (err: any) {
        expect(err.message).toContain('۴۰۷');
        expect(err.message).not.toContain(fakeSecretKey);
      }
    });

    it('submits createTemplate using application/x-www-form-urlencoded POST body', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            return: { status: 200, message: 'OK' },
            entries: {
              id: 55,
              name: 'techa-login',
              smsMessage: 'کد تایید تکا: %token',
              approvalStatus: 'PendingReview',
            },
          }),
      } as any);
      global.fetch = fetchMock;

      const created = await service.createTemplate(
        {
          sourceType: 0,
          sendMethod: 1,
          sourceUrl: 'https://techa.ir',
          sourceName: 'تکا',
          fallBackMethod: 3,
          primaryLineNumber: '',
          secondaryLineNumber: '',
          name: 'techa-login',
          textMessage: 'کد تایید تکا: %token',
          voiceMessage: '',
        },
        { userId: '507f1f77bcf86cd799439011', primaryRole: 'admin', roles: ['admin'] } as any,
        { requestId: 'req-1', ipHash: null, userAgent: null }
      );

      expect(created.id).toBe(55);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [, init] = fetchMock.mock.calls[0];
      expect(init.method).toBe('POST');
      expect(init.headers['Content-Type']).toBe('application/x-www-form-urlencoded');
      expect(init.body).toContain('name=techa-login');
    });
  });

  describe('3. Content Report Validation & URL Sanitization', () => {
    it('blocks unsafe javascript: URLs and allows relative or https URLs', () => {
      expect(sanitizeReportPageUrl('/docs/react/hooks')).toBe('/docs/react/hooks');
      expect(sanitizeReportPageUrl('https://techa.ir/docs/react/hooks')).toBe(
        'https://techa.ir/docs/react/hooks'
      );
      expect(() => sanitizeReportPageUrl('javascript:alert(1)')).toThrow();
    });

    it('rejects mass-assignment fields and descriptions over 1000 chars', () => {
      const valid = CreateContentReportDtoSchema.safeParse({
        courseId: '507f1f77bcf86cd799439011',
        lessonId: '507f1f77bcf86cd799439012',
        pageUrl: '/docs/react/hooks',
        category: 'outdated_code',
        description: 'مثال دوم نیاز به آپدیت به React 19 دارد.',
      });
      expect(valid.success).toBe(true);

      const massAssign = CreateContentReportDtoSchema.safeParse({
        courseId: '507f1f77bcf86cd799439011',
        lessonId: '507f1f77bcf86cd799439012',
        pageUrl: '/docs/react/hooks',
        category: 'typo',
        description: 'غلط تایپی در تیتر اول',
        status: 'resolved',
      });
      expect(massAssign.success).toBe(false);
    });
  });

  describe('4. Quick Search Query Validation', () => {
    it('enforces max 80 character limit and accepts empty query for quick suggestions', () => {
      expect(QuickSearchQuerySchema.safeParse({}).success).toBe(true);
      expect(QuickSearchQuerySchema.safeParse({ q: 'React' }).success).toBe(true);
      expect(QuickSearchQuerySchema.safeParse({ q: 'a'.repeat(81) }).success).toBe(false);
    });
  });
});
