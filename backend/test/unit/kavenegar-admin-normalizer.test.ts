import { describe, it, expect } from 'vitest';
import {
  extractKavenegarEntries,
  normalizeApprovalStatus,
  normalizeKavenegarMetadata,
  normalizeKavenegarTemplate,
  normalizeSendPriority,
  redactKavenegarSecret,
} from '../../src/modules/admin/sms/kavenegar-admin.service';

describe('Kavenegar Admin Normalizer Unit Tests', () => {
  it('parses lowercase Kavenegar template payload keys without losing body or status', () => {
    const raw = {
      templateid: 4219,
      templatename: 'techa-otp-login',
      smsmessage: 'کد تایید شما در تکا: %token',
      callmessage: 'کد تایید شما عدد %token می‌باشد.',
      approvalstatus: 'approved',
      sendpriority: 'sms',
      primarylinenumber: '2000500666',
      secondarylinenumber: '2000500777',
      fallbackmethod: 2,
      sourcetype: 1,
      sourceurl: 'https://techa.ir',
      sourcename: 'تکا',
      switchttl: 3,
    };

    const result = normalizeKavenegarTemplate(raw);

    expect(result).toEqual({
      id: 4219,
      name: 'techa-otp-login',
      smsMessage: 'کد تایید شما در تکا: %token',
      callMessage: 'کد تایید شما عدد %token می‌باشد.',
      primaryLineNumber: '2000500666',
      secondaryLineNumber: '2000500777',
      sendPriority: 'SMS',
      sendMethod: 1,
      fallBackMethod: 2,
      sourceType: 1,
      sourceUrl: 'https://techa.ir',
      sourceName: 'تکا',
      switchTTL: 3,
      approvalStatus: 'Approved',
      rawApprovalStatus: 'approved',
    });
  });

  it('supports alternate text/voice body keys and Call/Voice sendPriority variants', () => {
    const raw = {
      ID: '908',
      Name: 'voice-verify',
      textMessage: 'کد ورود: %token2',
      voiceMessage: 'رمز شما $token است',
      sendMethod: 2,
      ApprovalStatus: 'PENDING_REVIEW',
      sender: '10008663',
    };

    const result = normalizeKavenegarTemplate(raw);

    expect(result.id).toBe(908);
    expect(result.name).toBe('voice-verify');
    expect(result.smsMessage).toBe('کد ورود: %token2');
    expect(result.callMessage).toBe('رمز شما $token است');
    expect(result.primaryLineNumber).toBe('10008663');
    expect(result.sendPriority).toBe('Call');
    expect(result.sendMethod).toBe(2);
    expect(result.approvalStatus).toBe('PendingReview');
    expect(result.rawApprovalStatus).toBe('PENDING_REVIEW');
  });

  it('normalizes approval status variants and preserves raw value when unknown', () => {
    expect(normalizeApprovalStatus('Approved')).toEqual({
      approvalStatus: 'Approved',
      rawApprovalStatus: 'Approved',
    });
    expect(normalizeApprovalStatus('pendingreview')).toEqual({
      approvalStatus: 'PendingReview',
      rawApprovalStatus: 'pendingreview',
    });
    expect(normalizeApprovalStatus('PENDING_REVIEW')).toEqual({
      approvalStatus: 'PendingReview',
      rawApprovalStatus: 'PENDING_REVIEW',
    });
    expect(normalizeApprovalStatus('Rejected')).toEqual({
      approvalStatus: 'Rejected',
      rawApprovalStatus: 'Rejected',
    });
    expect(normalizeApprovalStatus('SuspendedByOperator')).toEqual({
      approvalStatus: 'Unknown',
      rawApprovalStatus: 'SuspendedByOperator',
    });
    expect(normalizeApprovalStatus(undefined)).toEqual({
      approvalStatus: 'Unknown',
      rawApprovalStatus: '',
    });
  });

  it('normalizes sendPriority from both string priority and numeric sendMethod', () => {
    expect(normalizeSendPriority('Call', undefined)).toEqual({ sendPriority: 'Call', sendMethod: 2 });
    expect(normalizeSendPriority('voice', 1)).toEqual({ sendPriority: 'Call', sendMethod: 2 });
    expect(normalizeSendPriority(undefined, 2)).toEqual({ sendPriority: 'Call', sendMethod: 2 });
    expect(normalizeSendPriority('SMS', 2)).toEqual({ sendPriority: 'SMS', sendMethod: 1 });
    expect(normalizeSendPriority(undefined, undefined)).toEqual({ sendPriority: 'SMS', sendMethod: 1 });
  });

  it('extracts Kavenegar entries whether returned as array, single object, or null/empty', () => {
    expect(extractKavenegarEntries(null)).toEqual([]);
    expect(extractKavenegarEntries(undefined)).toEqual([]);
    expect(extractKavenegarEntries({ id: 1, name: 'single' })).toEqual([{ id: 1, name: 'single' }]);
    expect(extractKavenegarEntries([{ id: 1 }, null, { id: 2 }])).toEqual([{ id: 1 }, { id: 2 }]);
  });

  it('normalizes Kavenegar pagination metadata with case-insensitive keys', () => {
    expect(
      normalizeKavenegarMetadata(
        { totalcount: 45, CurrentPage: 2, totalpages: 3, pagesize: 20 },
        20,
        1
      )
    ).toEqual({
      totalCount: 45,
      currentPage: 2,
      totalPages: 3,
      pageSize: 20,
    });

    expect(normalizeKavenegarMetadata(undefined, 5, 1)).toEqual({
      totalCount: 5,
      currentPage: 1,
      totalPages: 1,
      pageSize: 5,
    });
  });

  it('redacts Kavenegar API keys from URLs and arbitrary error messages', () => {
    const key = 'SUPER_SECRET_KAVENEGAR_KEY_12345';
    const rawText = `Request failed for https://api.kavenegar.com/v1/${key}/verify/gettemplates.json`;
    const redacted = redactKavenegarSecret(rawText, key);
    expect(redacted).not.toContain(key);
    expect(redacted).toContain('/v1/[REDACTED_API_KEY]/verify/gettemplates.json');
  });
});
