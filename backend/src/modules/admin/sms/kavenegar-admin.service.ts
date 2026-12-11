import {
  AdminCloneSmsTemplateDto,
  AdminCreateSmsTemplateDto,
  AdminUpdateSmsConfigDto,
  AdminUpdateSmsTemplateDto,
  KavenegarApiLogsMode,
  KavenegarToggleMode,
  SmsAccountConfigDto,
  SmsAccountInfoDto,
  SmsTemplateItemDto,
  SmsTemplateListResponseDto,
} from '@techa/shared';
import { logger } from '../../../core/logger/logger';
import { AppError, BadRequestError } from '../../../core/errors/app-error';
import { kavenegarProvider } from '../../auth/otp/kavenegar.provider';
import { AuthenticatedAdminActor } from '../authz/permissions.middleware';
import { RequestAuditContext } from '../media/media.service';
import { adminAuditService } from '../audit/audit.service';

const KAVENEGAR_BASE_URL = 'https://api.kavenegar.com/v1';
const KAVENEGAR_TIMEOUT_MS = 10_000;

interface KavenegarRawResponse {
  return?: {
    status?: number;
    message?: string;
  };
  entries?: unknown;
  metadata?: Record<string, unknown>;
}

/**
 * Strips any occurrence of the secret Kavenegar API key from arbitrary text before logging/throwing.
 */
export function redactKavenegarSecret(text: string, apiKey?: string): string {
  let safe = text || '';
  if (apiKey && apiKey.length > 0) {
    safe = safe.split(apiKey).join('[REDACTED_API_KEY]');
    safe = safe.split(encodeURIComponent(apiKey)).join('[REDACTED_API_KEY]');
  }
  return safe.replace(/\/v1\/[^/\s]+\//gi, '/v1/[REDACTED_API_KEY]/');
}

export function normalizeResendFailed(value: unknown): KavenegarToggleMode {
  if (value === true || value === 1) return 'enabled';
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if (lower === 'enabled' || lower === 'true' || lower === '1') {
      return 'enabled';
    }
  }
  return 'disabled';
}

export function normalizeToggleMode(value: unknown): KavenegarToggleMode {
  if (value === true || value === 1) return 'enabled';
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if (lower === 'enabled' || lower === 'true' || lower === '1') {
      return 'enabled';
    }
  }
  return 'disabled';
}

export function normalizeApiLogsMode(value: unknown): KavenegarApiLogsMode {
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if (lower === 'enabled' || lower === 'disabled' || lower === 'justfaults') {
      return lower;
    }
  }
  return 'justfaults';
}

function buildLowercaseMap(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const map: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    map[key.toLowerCase()] = value;
  }
  return map;
}

function pickFirst(map: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    const val = map[key.toLowerCase()];
    if (val !== undefined && val !== null) {
      return val;
    }
  }
  return undefined;
}

function pickString(map: Record<string, unknown>, keys: string[], fallback = ''): string {
  for (const key of keys) {
    const val = map[key.toLowerCase()];
    if (val !== undefined && val !== null && String(val).length > 0) {
      return String(val);
    }
  }
  return fallback;
}

function pickNumber(map: Record<string, unknown>, keys: string[]): number | null {
  for (const key of keys) {
    const val = map[key.toLowerCase()];
    if (val !== undefined && val !== null && val !== '') {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }
  return null;
}

export function normalizeApprovalStatus(value: unknown): {
  approvalStatus: 'Approved' | 'PendingReview' | 'Rejected' | 'Unknown';
  rawApprovalStatus: string;
} {
  const rawStr = value !== undefined && value !== null ? String(value).trim() : '';
  if (!rawStr) {
    return { approvalStatus: 'Unknown', rawApprovalStatus: '' };
  }

  const compact = rawStr.toLowerCase().replace(/[\s_-]+/g, '');
  if (compact === 'approved' || compact === 'accepted' || compact === 'confirmed' || compact === 'active' || compact === '1') {
    return { approvalStatus: 'Approved', rawApprovalStatus: rawStr };
  }
  if (
    compact === 'pendingreview' ||
    compact === 'pending' ||
    compact === 'inreview' ||
    compact === 'waiting' ||
    compact === 'underreview' ||
    compact === '0'
  ) {
    return { approvalStatus: 'PendingReview', rawApprovalStatus: rawStr };
  }
  if (
    compact === 'rejected' ||
    compact === 'denied' ||
    compact === 'disapproved' ||
    compact === 'declined' ||
    compact === '2'
  ) {
    return { approvalStatus: 'Rejected', rawApprovalStatus: rawStr };
  }

  return { approvalStatus: 'Unknown', rawApprovalStatus: rawStr };
}

export function normalizeSendPriority(
  priorityRaw: unknown,
  sendMethodRaw: unknown
): { sendPriority: 'SMS' | 'Call'; sendMethod: 1 | 2 } {
  if (priorityRaw !== undefined && priorityRaw !== null && String(priorityRaw).trim() !== '') {
    const normalized = String(priorityRaw).trim().toLowerCase();
    if (normalized === 'call' || normalized === 'voice' || normalized === '2') {
      return { sendPriority: 'Call', sendMethod: 2 };
    }
    if (normalized === 'sms' || normalized === 'text' || normalized === '1') {
      return { sendPriority: 'SMS', sendMethod: 1 };
    }
  }

  if (sendMethodRaw !== undefined && sendMethodRaw !== null && String(sendMethodRaw).trim() !== '') {
    const num = Number(sendMethodRaw);
    if (num === 2 || String(sendMethodRaw).trim().toLowerCase() === 'call') {
      return { sendPriority: 'Call', sendMethod: 2 };
    }
  }

  return { sendPriority: 'SMS', sendMethod: 1 };
}

export function extractKavenegarEntries(entries: unknown): Record<string, unknown>[] {
  if (!entries) return [];
  if (Array.isArray(entries)) {
    return entries.filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === 'object' && !Array.isArray(item)
    );
  }
  if (typeof entries === 'object') {
    return [entries as Record<string, unknown>];
  }
  return [];
}

export function normalizeKavenegarTemplate(raw: Record<string, unknown>): SmsTemplateItemDto {
  const map = buildLowercaseMap(raw);

  const idNum = pickNumber(map, ['id', 'templateid']) ?? 0;
  const name = pickString(map, ['name', 'templatename'], '');
  const smsMessage = pickString(map, ['smsmessage', 'textmessage', 'message', 'body'], '');
  const callMessage = pickString(map, ['callmessage', 'voicemessage', 'callbody'], '');
  const primaryLineNumber = pickString(map, ['primarylinenumber', 'primaryline', 'sender'], '');
  const secondaryLineNumber = pickString(map, ['secondarylinenumber', 'secondaryline'], '');

  const sendPriorityRaw = pickFirst(map, ['sendpriority']);
  const sendMethodRaw = pickFirst(map, ['sendmethod']);
  const { sendPriority, sendMethod } = normalizeSendPriority(sendPriorityRaw, sendMethodRaw);

  const fallbackRaw = pickNumber(map, ['fallbackmethod', 'fall_back_method']);
  const fallBackMethod =
    fallbackRaw !== null && [0, 1, 2, 3].includes(fallbackRaw) ? fallbackRaw : 3;

  const sourceTypeRaw = pickNumber(map, ['sourcetype', 'source_type']);
  const sourceType = sourceTypeRaw !== null && [0, 1].includes(sourceTypeRaw) ? sourceTypeRaw : 0;

  const sourceUrl = pickString(map, ['sourceurl', 'source_url'], '');
  const sourceName = pickString(map, ['sourcename', 'source_name'], '');

  const switchTtlNum = pickNumber(map, ['switchttl', 'switch_ttl']);
  const switchTTL = switchTtlNum !== null ? switchTtlNum : 0;

  const approvalRaw = pickFirst(map, ['approvalstatus', 'approval_status', 'status']);
  const { approvalStatus, rawApprovalStatus } = normalizeApprovalStatus(approvalRaw);

  return {
    id: Number.isFinite(idNum) ? idNum : 0,
    name,
    smsMessage,
    callMessage,
    primaryLineNumber,
    secondaryLineNumber,
    sendPriority,
    sendMethod,
    fallBackMethod,
    sourceType,
    sourceUrl,
    sourceName,
    switchTTL,
    approvalStatus,
    rawApprovalStatus,
  };
}

export function normalizeKavenegarMetadata(
  metadata: unknown,
  fallbackCount: number,
  fallbackPage: number
): {
  totalCount: number;
  currentPage: number;
  totalPages: number;
  pageSize: number;
} {
  const map = buildLowercaseMap(metadata);
  const totalCount = pickNumber(map, ['totalcount', 'total_count', 'total']) ?? fallbackCount;
  const currentPage = pickNumber(map, ['currentpage', 'current_page', 'page']) ?? fallbackPage;
  const pageSizeRaw = pickNumber(map, ['pagesize', 'page_size', 'limit']);
  const pageSize = pageSizeRaw && pageSizeRaw > 0 ? pageSizeRaw : fallbackCount || 20;
  const totalPagesRaw = pickNumber(map, ['totalpages', 'total_pages']);
  const totalPages =
    totalPagesRaw && totalPagesRaw > 0
      ? totalPagesRaw
      : pageSize > 0
        ? Math.max(1, Math.ceil(totalCount / pageSize))
        : 1;

  return {
    totalCount: Math.max(0, totalCount),
    currentPage: Math.max(1, currentPage),
    totalPages: Math.max(1, totalPages),
    pageSize: Math.max(1, pageSize),
  };
}

export class KavenegarAdminService {
  private getRequiredApiKey(): string {
    const apiKey = kavenegarProvider.getApiKey();
    if (!apiKey) {
      throw new AppError(
        'کلید API کاوه‌نگار (KAVENEGAR_API_KEY) در تنظیمات محیطی سرور پیکربندی نشده است.',
        503,
        'SMS_NOT_CONFIGURED'
      );
    }
    return apiKey;
  }

  private mapKavenegarFailure(
    httpStatus: number,
    returnStatus: number | undefined,
    returnMessage: string | undefined,
    apiKey: string
  ): never {
    const code = returnStatus ?? httpStatus;
    const safeRemoteMessage = redactKavenegarSecret(returnMessage || '', apiKey).trim();

    logger.warn(
      { httpStatus, kavenegarStatus: code, remoteMessage: safeRemoteMessage },
      '[KavenegarAdmin] Provider returned non-success status'
    );

    if (code === 407 || httpStatus === 407) {
      throw new AppError(
        'دسترسی به این سرویس کاوه‌نگار مجاز نیست (خطای ۴۰۷). لطفاً در پنل کاوه‌نگار (تنظیمات امنیتی و مجازسازی IP)، آی‌پی سرور فعلی را در لیست مجاز ثبت کرده و دسترسی وب‌سرویس را فعال کنید.',
        403,
        'KAVENEGAR_ACCESS_DENIED_407',
        true,
        { kavenegarStatus: 407 }
      );
    }

    if (code === 401 || code === 403 || code === 426 || httpStatus === 401 || httpStatus === 403) {
      throw new AppError(
        'احراز هویت با سرویس کاوه‌نگار ناموفق بود. لطفاً صحت کلید KAVENEGAR_API_KEY و فعال بودن حساب را بررسی کنید.',
        502,
        'KAVENEGAR_AUTH_FAILED',
        true,
        { kavenegarStatus: code }
      );
    }

    if (code === 402 || code === 418) {
      throw new AppError(
        'اعتبار حساب کاوه‌نگار کافی نیست یا عملیات توسط سرویس‌دهنده محدود شده است.',
        402,
        'KAVENEGAR_INSUFFICIENT_CREDIT',
        true,
        { kavenegarStatus: code }
      );
    }

    if (code === 404) {
      throw new AppError(
        'الگو یا منبع درخواستی در پنل کاوه‌نگار یافت نشد.',
        404,
        'KAVENEGAR_NOT_FOUND',
        true,
        { kavenegarStatus: code }
      );
    }

    if (code === 409) {
      throw new AppError(
        'الگویی با این نام قبلاً در حساب کاوه‌نگار ثبت شده است.',
        409,
        'KAVENEGAR_CONFLICT',
        true,
        { kavenegarStatus: code }
      );
    }

    if (code >= 400 && code < 500) {
      throw new BadRequestError(
        safeRemoteMessage
          ? `خطای اعتبارسنجی کاوه‌نگار (کد ${code}): ${safeRemoteMessage}`
          : `درخواست توسط کاوه‌نگار رد شد (کد ${code}). لطفاً مقادیر ورودی را بررسی کنید.`,
        { kavenegarStatus: code }
      );
    }

    throw new AppError(
      'ارتباط با وب‌سرویس کاوه‌نگار با خطا مواجه شد. لطفاً چند لحظه بعد دوباره تلاش کنید.',
      502,
      'KAVENEGAR_UPSTREAM_ERROR',
      true,
      { kavenegarStatus: code }
    );
  }

  private async requestKavenegar(
    method: 'GET' | 'POST',
    endpointPath: string,
    params?: Record<string, string | number | undefined | null>
  ): Promise<KavenegarRawResponse> {
    const apiKey = this.getRequiredApiKey();
    const cleanPath = endpointPath.replace(/^\/+/, '');
    const searchParams = new URLSearchParams();

    if (params) {
      for (const [key, val] of Object.entries(params)) {
        if (val !== undefined && val !== null) {
          searchParams.append(key, String(val));
        }
      }
    }

    const querySuffix =
      method === 'GET' && searchParams.toString().length > 0
        ? `?${searchParams.toString()}`
        : '';
    const url = `${KAVENEGAR_BASE_URL}/${encodeURIComponent(apiKey)}/${cleanPath}${querySuffix}`;

    logger.info(
      {
        method,
        endpoint: `${KAVENEGAR_BASE_URL}/[REDACTED_API_KEY]/${cleanPath}`,
      },
      '[KavenegarAdmin] Calling upstream Kavenegar API'
    );

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), KAVENEGAR_TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        method,
        headers:
          method === 'POST'
            ? {
                'Content-Type': 'application/x-www-form-urlencoded',
                Accept: 'application/json',
              }
            : {
                Accept: 'application/json',
              },
        body: method === 'POST' ? searchParams.toString() : undefined,
        signal: controller.signal,
      });

      const rawText = await response.text();
      let parsed: KavenegarRawResponse;
      try {
        parsed = JSON.parse(rawText) as KavenegarRawResponse;
      } catch {
        logger.error(
          { status: response.status, endpoint: cleanPath },
          '[KavenegarAdmin] Non-JSON upstream response'
        );
        if (response.status === 407) {
          this.mapKavenegarFailure(407, 407, undefined, apiKey);
        }
        throw new AppError(
          'پاسخ نامعتبر از سرویس کاوه‌نگار دریافت شد.',
          502,
          'KAVENEGAR_INVALID_RESPONSE'
        );
      }

      const returnStatus = parsed?.return?.status;
      const returnMessage = parsed?.return?.message;

      if (!response.ok || (typeof returnStatus === 'number' && returnStatus !== 200)) {
        this.mapKavenegarFailure(response.status, returnStatus, returnMessage, apiKey);
      }

      return parsed;
    } catch (err: unknown) {
      if (err instanceof AppError) {
        throw err;
      }
      if (err instanceof Error && err.name === 'AbortError') {
        logger.error({ endpoint: cleanPath }, '[KavenegarAdmin] Request timed out');
        throw new AppError(
          'پاسخ‌دهی سرور کاوه‌نگار بیش از حد طول کشید. لطفاً دوباره تلاش کنید.',
          504,
          'KAVENEGAR_TIMEOUT'
        );
      }
      const safeErrMsg = err instanceof Error ? redactKavenegarSecret(err.message, apiKey) : 'Unknown error';
      logger.error({ endpoint: cleanPath, error: safeErrMsg }, '[KavenegarAdmin] Network error');
      throw new AppError(
        'امکان برقراری ارتباط با سرور کاوه‌نگار وجود ندارد.',
        502,
        'KAVENEGAR_NETWORK_ERROR'
      );
    } finally {
      clearTimeout(timer);
    }
  }

  private async safeRecordAudit(
    actor: AuthenticatedAdminActor,
    auditCtx: RequestAuditContext,
    action: 'create' | 'update' | 'delete' | 'settings_update',
    resourceId: string,
    changedFields: string[],
    changeSummary: string
  ): Promise<void> {
    try {
      await adminAuditService.record({
        actorUserId: actor.userId,
        actorRole: actor.primaryRole,
        action,
        resourceType: 'kavenegar_sms',
        resourceId,
        requestId: auditCtx.requestId,
        changedFields,
        changeSummary,
        ipHash: auditCtx.ipHash,
        userAgent: auditCtx.userAgent,
      });
    } catch (err) {
      logger.warn({ err }, '[KavenegarAdmin] Failed to write audit log');
    }
  }

  // ---------------------------------------------------------------------------
  // 1. Account Info & Credit
  // ---------------------------------------------------------------------------
  public async getAccountInfo(): Promise<SmsAccountInfoDto> {
    const res = await this.requestKavenegar('GET', 'account/info.json');
    const raw = extractKavenegarEntries(res.entries)[0];
    const map = buildLowercaseMap(raw);

    const remainCreditRial = pickNumber(map, ['remaincredit']) ?? 0;
    const safeRial = Math.max(0, Math.floor(remainCreditRial));
    const expireUnixRaw = pickNumber(map, ['expiredate']);
    const expireDateUnix = expireUnixRaw && expireUnixRaw > 0 ? expireUnixRaw : null;

    return {
      remainCreditRial: safeRial,
      remainCreditToman: Math.floor(safeRial / 10),
      expireDateUnix,
      expireDateIso: expireDateUnix ? new Date(expireDateUnix * 1000).toISOString() : null,
      type: pickString(map, ['type'], 'master'),
    };
  }

  // ---------------------------------------------------------------------------
  // 2. Account Config (GET & PUT -> POST)
  // ---------------------------------------------------------------------------
  public async getAccountConfig(): Promise<SmsAccountConfigDto> {
    const res = await this.requestKavenegar('GET', 'account/config.json');
    const raw = extractKavenegarEntries(res.entries)[0];
    const map = buildLowercaseMap(raw);

    const alarmRial = pickNumber(map, ['mincreditalarm']) ?? 0;
    const safeAlarmRial = Math.max(0, Math.floor(alarmRial));

    return {
      apilogs: normalizeApiLogsMode(pickFirst(map, ['apilogs'])),
      debugmode: normalizeToggleMode(pickFirst(map, ['debugmode'])),
      defaultsender: pickString(map, ['defaultsender'], ''),
      mincreditalarmRial: safeAlarmRial,
      mincreditalarmToman: Math.floor(safeAlarmRial / 10),
      resendfailed: normalizeResendFailed(pickFirst(map, ['resendfailed'])),
    };
  }

  public async updateAccountConfig(
    dto: AdminUpdateSmsConfigDto,
    actor: AuthenticatedAdminActor,
    auditCtx: RequestAuditContext
  ): Promise<SmsAccountConfigDto> {
    const payload: Record<string, string | number | undefined> = {};
    if (dto.apilogs !== undefined) payload.apilogs = dto.apilogs;
    if (dto.debugmode !== undefined) payload.debugmode = dto.debugmode;
    if (dto.defaultsender !== undefined) payload.defaultsender = dto.defaultsender;
    if (dto.mincreditalarm !== undefined) payload.mincreditalarm = dto.mincreditalarm;
    if (dto.resendfailed !== undefined) payload.resendfailed = dto.resendfailed;

    const res = await this.requestKavenegar('POST', 'account/config.json', payload);
    const raw = extractKavenegarEntries(res.entries)[0];
    const map = buildLowercaseMap(raw);

    await this.safeRecordAudit(
      actor,
      auditCtx,
      'settings_update',
      'kavenegar-account-config',
      Object.keys(payload),
      `Updated Kavenegar account config (${Object.keys(payload).join(', ')})`
    );

    const alarmRial = pickNumber(map, ['mincreditalarm']) ?? dto.mincreditalarm ?? 0;
    const safeAlarmRial = Math.max(0, Math.floor(alarmRial));

    return {
      apilogs: normalizeApiLogsMode(pickFirst(map, ['apilogs']) ?? dto.apilogs),
      debugmode: normalizeToggleMode(pickFirst(map, ['debugmode']) ?? dto.debugmode),
      defaultsender: pickString(map, ['defaultsender'], dto.defaultsender ?? ''),
      mincreditalarmRial: safeAlarmRial,
      mincreditalarmToman: Math.floor(safeAlarmRial / 10),
      resendfailed: normalizeResendFailed(pickFirst(map, ['resendfailed']) ?? dto.resendfailed),
    };
  }

  // ---------------------------------------------------------------------------
  // 3. Verify Templates CRUD + Clone
  // ---------------------------------------------------------------------------
  public async listTemplates(page = 1): Promise<SmsTemplateListResponseDto> {
    const safePage = Number.isInteger(page) && page >= 1 ? page : 1;
    const res = await this.requestKavenegar('GET', 'verify/templatelist.json', {
      page: safePage,
    });

    const rawEntries = extractKavenegarEntries(res.entries);
    const entries = rawEntries.map(normalizeKavenegarTemplate);
    const metadata = normalizeKavenegarMetadata(res.metadata, entries.length, safePage);

    return {
      entries,
      metadata,
    };
  }

  public async getTemplate(templateId: number): Promise<SmsTemplateItemDto> {
    const res = await this.requestKavenegar('GET', 'verify/gettemplate.json', {
      id: templateId,
    });
    const raw = extractKavenegarEntries(res.entries)[0];

    if (!raw) {
      throw new AppError('الگوی درخواستی در کاوه‌نگار یافت نشد.', 404, 'KAVENEGAR_NOT_FOUND');
    }

    return normalizeKavenegarTemplate(raw);
  }

  public async createTemplate(
    dto: AdminCreateSmsTemplateDto,
    actor: AuthenticatedAdminActor,
    auditCtx: RequestAuditContext
  ): Promise<SmsTemplateItemDto> {
    const params: Record<string, string | number | undefined> = {
      sourceType: dto.sourceType,
      sendMethod: dto.sendMethod,
      sourceUrl: dto.sourceUrl,
      sourceName: dto.sourceName,
      fallBackMethod: dto.fallBackMethod,
      name: dto.name,
    };

    if (dto.primaryLineNumber) params.primaryLineNumber = dto.primaryLineNumber;
    if (dto.secondaryLineNumber) params.secondaryLineNumber = dto.secondaryLineNumber;
    if (dto.fallBackMethod !== 3 && dto.switchTTL !== undefined && dto.switchTTL !== null) {
      params.switchTTL = dto.switchTTL;
    }
    if (dto.textMessage) params.textMessage = dto.textMessage;
    if (dto.voiceMessage) params.voiceMessage = dto.voiceMessage;

    const res = await this.requestKavenegar('POST', 'verify/addtemplate.json', params);
    const raw = extractKavenegarEntries(res.entries)[0];
    const normalized = raw ? normalizeKavenegarTemplate(raw) : null;

    await this.safeRecordAudit(
      actor,
      auditCtx,
      'create',
      String(normalized?.id || dto.name),
      ['name', 'sendMethod', 'fallBackMethod'],
      `Created Kavenegar verify template "${dto.name}"`
    );

    if (normalized) {
      return {
        ...normalized,
        name: normalized.name || dto.name,
        smsMessage: normalized.smsMessage || dto.textMessage || '',
        callMessage: normalized.callMessage || dto.voiceMessage || '',
        primaryLineNumber: normalized.primaryLineNumber || dto.primaryLineNumber || '',
        secondaryLineNumber: normalized.secondaryLineNumber || dto.secondaryLineNumber || '',
        sourceType: normalized.sourceType ?? dto.sourceType,
        sendMethod: normalized.sendMethod ?? dto.sendMethod,
        fallBackMethod: normalized.fallBackMethod ?? dto.fallBackMethod,
        sourceUrl: normalized.sourceUrl || dto.sourceUrl,
        sourceName: normalized.sourceName || dto.sourceName,
      };
    }

    return {
      id: 0,
      name: dto.name,
      smsMessage: dto.textMessage || '',
      callMessage: dto.voiceMessage || '',
      primaryLineNumber: dto.primaryLineNumber || '',
      secondaryLineNumber: dto.secondaryLineNumber || '',
      sendPriority: dto.sendMethod === 2 ? 'Call' : 'SMS',
      switchTTL: dto.fallBackMethod !== 3 ? (dto.switchTTL ?? 0) : 0,
      approvalStatus: 'PendingReview',
      rawApprovalStatus: 'PendingReview',
      sourceType: dto.sourceType,
      sendMethod: dto.sendMethod,
      fallBackMethod: dto.fallBackMethod,
      sourceUrl: dto.sourceUrl,
      sourceName: dto.sourceName,
    };
  }

  public async updateTemplate(
    templateId: number,
    dto: AdminUpdateSmsTemplateDto,
    actor: AuthenticatedAdminActor,
    auditCtx: RequestAuditContext
  ): Promise<SmsTemplateItemDto> {
    const params: Record<string, string | number | undefined> = {
      templateId,
      sourceType: dto.sourceType,
      sendMethod: dto.sendMethod,
      sourceUrl: dto.sourceUrl,
      sourceName: dto.sourceName,
      fallBackMethod: dto.fallBackMethod,
      name: dto.name,
    };

    if (dto.primaryLineNumber) params.primaryLineNumber = dto.primaryLineNumber;
    if (dto.secondaryLineNumber) params.secondaryLineNumber = dto.secondaryLineNumber;
    if (dto.fallBackMethod !== 3 && dto.switchTTL !== undefined && dto.switchTTL !== null) {
      params.switchTTL = dto.switchTTL;
    }
    if (dto.textMessage) params.textMessage = dto.textMessage;
    if (dto.voiceMessage) params.voiceMessage = dto.voiceMessage;

    const res = await this.requestKavenegar('POST', 'verify/updatetemplate.json', params);
    const raw = extractKavenegarEntries(res.entries)[0];
    const normalized = raw ? normalizeKavenegarTemplate(raw) : null;

    await this.safeRecordAudit(
      actor,
      auditCtx,
      'update',
      String(templateId),
      ['name', 'sendMethod', 'fallBackMethod', 'textMessage', 'voiceMessage'],
      `Updated Kavenegar verify template #${templateId} ("${dto.name}")`
    );

    if (normalized) {
      return {
        ...normalized,
        id: normalized.id || templateId,
        name: normalized.name || dto.name,
        smsMessage: normalized.smsMessage || dto.textMessage || '',
        callMessage: normalized.callMessage || dto.voiceMessage || '',
        primaryLineNumber: normalized.primaryLineNumber || dto.primaryLineNumber || '',
        secondaryLineNumber: normalized.secondaryLineNumber || dto.secondaryLineNumber || '',
        sourceType: normalized.sourceType ?? dto.sourceType,
        sendMethod: normalized.sendMethod ?? dto.sendMethod,
        fallBackMethod: normalized.fallBackMethod ?? dto.fallBackMethod,
        sourceUrl: normalized.sourceUrl || dto.sourceUrl,
        sourceName: normalized.sourceName || dto.sourceName,
      };
    }

    return {
      id: templateId,
      name: dto.name,
      smsMessage: dto.textMessage || '',
      callMessage: dto.voiceMessage || '',
      primaryLineNumber: dto.primaryLineNumber || '',
      secondaryLineNumber: dto.secondaryLineNumber || '',
      sendPriority: dto.sendMethod === 2 ? 'Call' : 'SMS',
      switchTTL: dto.fallBackMethod !== 3 ? (dto.switchTTL ?? 0) : 0,
      approvalStatus: 'PendingReview',
      rawApprovalStatus: 'PendingReview',
      sourceType: dto.sourceType,
      sendMethod: dto.sendMethod,
      fallBackMethod: dto.fallBackMethod,
      sourceUrl: dto.sourceUrl,
      sourceName: dto.sourceName,
    };
  }

  public async cloneTemplate(
    dto: AdminCloneSmsTemplateDto,
    actor: AuthenticatedAdminActor,
    auditCtx: RequestAuditContext
  ): Promise<SmsTemplateItemDto> {
    const params: Record<string, string | number | undefined> = {
      newTemplateName: dto.newTemplateName,
    };
    if (dto.sourceTemplateId !== undefined && dto.sourceTemplateId !== '') {
      params.sourceTemplateId = String(dto.sourceTemplateId);
    } else if (dto.sourceTemplateName) {
      params.sourceTemplateName = dto.sourceTemplateName;
    }

    const res = await this.requestKavenegar('POST', 'verify/clonetemplate.json', params);
    const raw = extractKavenegarEntries(res.entries)[0];
    const normalized = raw ? normalizeKavenegarTemplate(raw) : null;

    await this.safeRecordAudit(
      actor,
      auditCtx,
      'create',
      String(normalized?.id || dto.newTemplateName),
      ['sourceTemplateId', 'sourceTemplateName', 'newTemplateName'],
      `Cloned Kavenegar verify template to "${dto.newTemplateName}"`
    );

    if (normalized) {
      return {
        ...normalized,
        name: normalized.name || dto.newTemplateName,
      };
    }

    return {
      id: 0,
      name: dto.newTemplateName,
      smsMessage: '',
      callMessage: '',
      primaryLineNumber: '',
      secondaryLineNumber: '',
      sendPriority: 'SMS',
      sendMethod: 1,
      fallBackMethod: 3,
      sourceType: 0,
      sourceUrl: '',
      sourceName: '',
      switchTTL: 0,
      approvalStatus: 'PendingReview',
      rawApprovalStatus: 'PendingReview',
    };
  }

  public async deleteTemplate(
    templateId: number,
    actor: AuthenticatedAdminActor,
    auditCtx: RequestAuditContext
  ): Promise<{ deleted: boolean; id: number }> {
    await this.requestKavenegar('POST', 'verify/deletetemplate.json', {
      id: templateId,
    });

    await this.safeRecordAudit(
      actor,
      auditCtx,
      'delete',
      String(templateId),
      ['id'],
      `Deleted Kavenegar verify template #${templateId}`
    );

    return { deleted: true, id: templateId };
  }
}

export const kavenegarAdminService = new KavenegarAdminService();
