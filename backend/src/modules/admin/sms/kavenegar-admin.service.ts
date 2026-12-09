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

function normalizeTemplateItem(raw: Record<string, unknown>): SmsTemplateItemDto {
  const idNum = Number(raw.id ?? raw.templateId ?? 0);
  const switchTtlRaw = raw.switchTTL ?? raw.switchTtl ?? raw.switch_ttl;
  const switchTTL =
    switchTtlRaw !== undefined && switchTtlRaw !== null && switchTtlRaw !== ''
      ? Number(switchTtlRaw)
      : null;

  return {
    id: Number.isFinite(idNum) ? idNum : 0,
    name: String(raw.name ?? ''),
    smsMessage: String(raw.smsMessage ?? raw.textMessage ?? ''),
    callMessage: String(raw.callMessage ?? raw.voiceMessage ?? ''),
    primaryLineNumber: String(raw.primaryLineNumber ?? ''),
    secondaryLineNumber: String(raw.secondaryLineNumber ?? ''),
    sendPriority:
      raw.sendPriority !== undefined && raw.sendPriority !== null
        ? (raw.sendPriority as number | string)
        : null,
    switchTTL: switchTTL !== null && Number.isFinite(switchTTL) ? switchTTL : null,
    approvalStatus: String(raw.approvalStatus ?? 'PendingReview'),
    sourceType:
      raw.sourceType !== undefined && raw.sourceType !== null ? Number(raw.sourceType) : null,
    sendMethod:
      raw.sendMethod !== undefined && raw.sendMethod !== null ? Number(raw.sendMethod) : null,
    fallBackMethod:
      raw.fallBackMethod !== undefined && raw.fallBackMethod !== null
        ? Number(raw.fallBackMethod)
        : null,
    sourceUrl: raw.sourceUrl ? String(raw.sourceUrl) : undefined,
    sourceName: raw.sourceName ? String(raw.sourceName) : undefined,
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
    const raw = (Array.isArray(res.entries) ? res.entries[0] : res.entries) as
      | Record<string, unknown>
      | undefined;

    const remainCreditRial = Number(raw?.remaincredit ?? 0);
    const safeRial = Number.isFinite(remainCreditRial) ? Math.max(0, Math.floor(remainCreditRial)) : 0;
    const expireUnixRaw = raw?.expiredate !== undefined && raw?.expiredate !== null ? Number(raw.expiredate) : null;
    const expireDateUnix = expireUnixRaw && Number.isFinite(expireUnixRaw) && expireUnixRaw > 0 ? expireUnixRaw : null;

    return {
      remainCreditRial: safeRial,
      remainCreditToman: Math.floor(safeRial / 10),
      expireDateUnix,
      expireDateIso: expireDateUnix ? new Date(expireDateUnix * 1000).toISOString() : null,
      type: String(raw?.type ?? 'master'),
    };
  }

  // ---------------------------------------------------------------------------
  // 2. Account Config (GET & PUT -> POST)
  // ---------------------------------------------------------------------------
  public async getAccountConfig(): Promise<SmsAccountConfigDto> {
    const res = await this.requestKavenegar('GET', 'account/config.json');
    const raw = (Array.isArray(res.entries) ? res.entries[0] : res.entries) as
      | Record<string, unknown>
      | undefined;

    const alarmRial = Number(raw?.mincreditalarm ?? 0);
    const safeAlarmRial = Number.isFinite(alarmRial) ? Math.max(0, Math.floor(alarmRial)) : 0;

    return {
      apilogs: normalizeApiLogsMode(raw?.apilogs),
      debugmode: normalizeToggleMode(raw?.debugmode),
      defaultsender: String(raw?.defaultsender ?? ''),
      mincreditalarmRial: safeAlarmRial,
      mincreditalarmToman: Math.floor(safeAlarmRial / 10),
      resendfailed: normalizeResendFailed(raw?.resendfailed),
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
    const raw = (Array.isArray(res.entries) ? res.entries[0] : res.entries) as
      | Record<string, unknown>
      | undefined;

    await this.safeRecordAudit(
      actor,
      auditCtx,
      'settings_update',
      'kavenegar-account-config',
      Object.keys(payload),
      `Updated Kavenegar account config (${Object.keys(payload).join(', ')})`
    );

    const alarmRial = Number(raw?.mincreditalarm ?? dto.mincreditalarm ?? 0);
    const safeAlarmRial = Number.isFinite(alarmRial) ? Math.max(0, Math.floor(alarmRial)) : 0;

    return {
      apilogs: normalizeApiLogsMode(raw?.apilogs ?? dto.apilogs),
      debugmode: normalizeToggleMode(raw?.debugmode ?? dto.debugmode),
      defaultsender: String(raw?.defaultsender ?? dto.defaultsender ?? ''),
      mincreditalarmRial: safeAlarmRial,
      mincreditalarmToman: Math.floor(safeAlarmRial / 10),
      resendfailed: normalizeResendFailed(raw?.resendfailed ?? dto.resendfailed),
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

    const rawEntries = Array.isArray(res.entries)
      ? (res.entries as Record<string, unknown>[])
      : [];
    const entries = rawEntries.map(normalizeTemplateItem);

    const meta = (res.metadata || {}) as Record<string, unknown>;
    const totalCount = Number(meta.TotalCount ?? meta.totalCount ?? entries.length);
    const currentPage = Number(meta.CurrentPage ?? meta.currentPage ?? safePage);
    const pageSize = Number(meta.PageSize ?? meta.pageSize ?? (entries.length || 20));
    const totalPages = Number(
      meta.TotalPages ?? meta.totalPages ?? (pageSize > 0 ? Math.max(1, Math.ceil(totalCount / pageSize)) : 1)
    );

    return {
      entries,
      metadata: {
        totalCount: Number.isFinite(totalCount) ? totalCount : entries.length,
        currentPage: Number.isFinite(currentPage) ? currentPage : safePage,
        totalPages: Number.isFinite(totalPages) ? Math.max(1, totalPages) : 1,
        pageSize: Number.isFinite(pageSize) && pageSize > 0 ? pageSize : 20,
      },
    };
  }

  public async getTemplate(templateId: number): Promise<SmsTemplateItemDto> {
    const res = await this.requestKavenegar('GET', 'verify/gettemplate.json', {
      id: templateId,
    });
    const raw = (Array.isArray(res.entries) ? res.entries[0] : res.entries) as
      | Record<string, unknown>
      | undefined;

    if (!raw) {
      throw new AppError('الگوی درخواستی در کاوه‌نگار یافت نشد.', 404, 'KAVENEGAR_NOT_FOUND');
    }

    return normalizeTemplateItem(raw);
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
    const raw = (Array.isArray(res.entries) ? res.entries[0] : res.entries) as
      | Record<string, unknown>
      | undefined;

    await this.safeRecordAudit(
      actor,
      auditCtx,
      'create',
      String(raw?.id ?? dto.name),
      ['name', 'sendMethod', 'fallBackMethod'],
      `Created Kavenegar verify template "${dto.name}"`
    );

    return raw
      ? normalizeTemplateItem(raw)
      : {
          id: 0,
          name: dto.name,
          smsMessage: dto.textMessage || '',
          callMessage: dto.voiceMessage || '',
          primaryLineNumber: dto.primaryLineNumber || '',
          secondaryLineNumber: dto.secondaryLineNumber || '',
          sendPriority: dto.sendMethod,
          switchTTL: dto.fallBackMethod !== 3 ? (dto.switchTTL ?? null) : null,
          approvalStatus: 'PendingReview',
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
    const raw = (Array.isArray(res.entries) ? res.entries[0] : res.entries) as
      | Record<string, unknown>
      | undefined;

    await this.safeRecordAudit(
      actor,
      auditCtx,
      'update',
      String(templateId),
      ['name', 'sendMethod', 'fallBackMethod', 'textMessage', 'voiceMessage'],
      `Updated Kavenegar verify template #${templateId} ("${dto.name}")`
    );

    return raw
      ? normalizeTemplateItem(raw)
      : {
          id: templateId,
          name: dto.name,
          smsMessage: dto.textMessage || '',
          callMessage: dto.voiceMessage || '',
          primaryLineNumber: dto.primaryLineNumber || '',
          secondaryLineNumber: dto.secondaryLineNumber || '',
          sendPriority: dto.sendMethod,
          switchTTL: dto.fallBackMethod !== 3 ? (dto.switchTTL ?? null) : null,
          approvalStatus: 'PendingReview',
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
    const raw = (Array.isArray(res.entries) ? res.entries[0] : res.entries) as
      | Record<string, unknown>
      | undefined;

    await this.safeRecordAudit(
      actor,
      auditCtx,
      'create',
      String(raw?.id ?? dto.newTemplateName),
      ['sourceTemplateId', 'sourceTemplateName', 'newTemplateName'],
      `Cloned Kavenegar verify template to "${dto.newTemplateName}"`
    );

    return raw
      ? normalizeTemplateItem(raw)
      : {
          id: 0,
          name: dto.newTemplateName,
          smsMessage: '',
          callMessage: '',
          primaryLineNumber: '',
          secondaryLineNumber: '',
          sendPriority: null,
          switchTTL: null,
          approvalStatus: 'PendingReview',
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
