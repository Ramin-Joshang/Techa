import crypto from 'node:crypto';
import { GatewayRedirectDto } from '@techa/shared';
import { env } from '../../core/config/env';
import { AppError, BadRequestError } from '../../core/errors/app-error';
import { logger } from '../../core/logger/logger';

// =============================================================================
// SEP (Saman Electronic Payment) Gateway Protocol v3.6 + neo-pg (X-IPG-Url)
// Zero hardcoded credentials or terminal IDs — everything comes from process.env
// =============================================================================

export interface SepRequestTokenParams {
  amountRial: number;
  resNum: string;
  redirectUrl: string;
  cellNumber?: string | null;
}

export interface SepRequestTokenResult {
  token: string;
  gatewayUrl: string;
  redirectGetUrl: string;
  redirect: GatewayRedirectDto;
  sandbox: boolean;
  rawResponse: Record<string, unknown>;
}

export interface SepVerifyParams {
  refNum: string;
  expectedAmountRial: number;
}

export interface SepVerifyResult {
  ok: boolean;
  amountMismatch: boolean;
  terminalMismatch: boolean;
  resultCode: number | null;
  resultDescription: string;
  verifiedAmountRial: number | null;
  affectiveAmountRial: number | null;
  rrn: string | null;
  traceNo: string | null;
  maskedCardPan: string | null;
  hashedCardPan: string | null;
  rawResponse: Record<string, unknown>;
}

export interface SepReverseResult {
  ok: boolean;
  resultCode: number | null;
  resultDescription: string;
  rawResponse: Record<string, unknown>;
}

const ALLOWED_SEP_HOSTS = new Set([
  'sep.shaparak.ir',
  'neo-pg.sep.ir',
  'pg.sep.ir',
  'sep.ir',
]);

function cleanEnvString(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim().replace(/^['"]|['"]$/g, '').trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function parseBoolFlag(value: string | undefined): boolean {
  if (!value) return false;
  return ['true', '1', 'yes', 'on'].includes(value.trim().toLowerCase());
}

export function tomanToRial(amountToman: number): number {
  if (!Number.isSafeInteger(amountToman) || amountToman < 0) {
    throw new BadRequestError('مبلغ سفارش معتبر نیست.');
  }
  const rial = amountToman * 10;
  if (!Number.isSafeInteger(rial)) {
    throw new BadRequestError('مبلغ سفارش از حد مجاز بیشتر است.');
  }
  return rial;
}

export function formatSepCellNumber(phone?: string | null): string | undefined {
  if (!phone) return undefined;
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('09')) {
    return digits.slice(1); // SEP doc examples use 10-digit format e.g. "9120000000"
  }
  if (digits.length === 12 && digits.startsWith('989')) {
    return digits.slice(2);
  }
  if (digits.length === 10 && digits.startsWith('9')) {
    return digits;
  }
  return undefined;
}

function isAllowedSepGatewayUrl(candidateUrl: string): boolean {
  try {
    const parsed = new URL(candidateUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (ALLOWED_SEP_HOSTS.has(host)) return true;
    return host.endsWith('.sep.ir') || host.endsWith('.shaparak.ir');
  } catch {
    return false;
  }
}

export function translateSepState(state?: string | null, status?: string | null): string {
  const normalizedState = (state || '').trim();
  const normalizedStatus = (status || '').trim();

  if (normalizedState === 'OK' || normalizedStatus === '2') {
    return 'تراکنش در درگاه بانکی تایید اولیه شد.';
  }
  if (normalizedState === 'CanceledByUser' || normalizedStatus === '1') {
    return 'پرداخت توسط کاربر لغو شد.';
  }
  if (normalizedState === 'Failed' || normalizedStatus === '3') {
    return 'پرداخت در درگاه بانکی ناموفق بود.';
  }
  if (normalizedState === 'SessionIsNull' || normalizedStatus === '4') {
    return 'مهلت نشست پرداخت به پایان رسید.';
  }
  if (normalizedState === 'InvalidParameters' || normalizedStatus === '5') {
    return 'پارامترهای ارسالی به درگاه پرداخت نامعتبر است.';
  }
  if (normalizedState === 'MerchantIpAddressIsInvalid' || normalizedStatus === '8') {
    return 'آی‌پی سرور پذیرنده در درگاه بانکی مجاز نیست.';
  }
  if (normalizedState === 'TokenNotFound' || normalizedStatus === '10') {
    return 'توکن پرداخت یافت نشد یا منقضی شده است.';
  }
  if (normalizedState === 'TokenRequired' || normalizedStatus === '11') {
    return 'توکن پرداخت الزامی است.';
  }
  if (normalizedState === 'TerminalNotFound' || normalizedStatus === '12') {
    return 'شماره ترمینال پذیرنده یافت نشد.';
  }
  if (normalizedState === 'MultisettlePolicyErrors' || normalizedStatus === '21') {
    return 'خطا در قوانین تسویه چندحسابی درگاه.';
  }
  return 'پرداخت با خطا مواجه شد.';
}

export function translateSepVerifyResultCode(code: number | null): string {
  switch (code) {
    case 0:
      return 'تراکنش با موفقیت تایید شد.';
    case 2:
      return 'درخواست تایید تراکنش تکراری است.';
    case 5:
      return 'تراکنش قبلاً برگشت خورده است.';
    case -2:
      return 'تراکنش در سامانه بانکی یافت نشد.';
    case -6:
      return 'مهلت ۳۰ دقیقه‌ای تایید تراکنش به پایان رسیده است.';
    case -104:
      return 'ترمینال پذیرنده غیرفعال است.';
    case -105:
      return 'ترمینال پذیرنده یافت نشد.';
    case -106:
      return 'آی‌پی سرور برای تایید تراکنش مجاز نیست.';
    default:
      return 'تایید نهایی تراکنش توسط بانک انجام نشد.';
  }
}

function isNetworkOrTimeoutError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: string; cause?: { code?: string } };
  if (e.name === 'AbortError' || e.name === 'TimeoutError' || e.name === 'TypeError') {
    return true;
  }
  const code = e.code || e.cause?.code;
  return Boolean(
    code &&
      ['ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT'].includes(
        code
      )
  );
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export class PaymentGatewayService {
  public isSandboxEnabled(): boolean {
    if (process.env.NODE_ENV === 'production' || env.NODE_ENV === 'production') {
      return false;
    }
    if (process.env.SEP_SANDBOX_ENABLED !== undefined) {
      return parseBoolFlag(process.env.SEP_SANDBOX_ENABLED);
    }
    return env.SEP_SANDBOX_ENABLED === true;
  }

  public getConfig() {
    const terminalId = cleanEnvString(process.env.SEP_TERMINAL_ID) || env.SEP_TERMINAL_ID;
    const tokenUrl = cleanEnvString(process.env.SEP_TOKEN_URL) || env.SEP_TOKEN_URL;
    const paymentPageUrl =
      cleanEnvString(process.env.SEP_PAYMENT_PAGE_URL) || env.SEP_PAYMENT_PAGE_URL;
    const sendTokenUrl =
      cleanEnvString(process.env.SEP_SEND_TOKEN_URL) || env.SEP_SEND_TOKEN_URL;
    const verifyUrl = cleanEnvString(process.env.SEP_VERIFY_URL) || env.SEP_VERIFY_URL;
    const reverseUrl = cleanEnvString(process.env.SEP_REVERSE_URL) || env.SEP_REVERSE_URL;
    const canonicalApi = (
      cleanEnvString(process.env.CANONICAL_API_URL) ||
      env.CANONICAL_API_URL ||
      'https://techa.ir'
    ).replace(/\/+$/, '');
    const callbackUrl =
      cleanEnvString(process.env.SEP_CALLBACK_URL) ||
      env.SEP_CALLBACK_URL ||
      `${canonicalApi}/api/v1/payments/callback`;
    const timeoutMs = Number(process.env.SEP_TIMEOUT_MS) || env.SEP_TIMEOUT_MS || 15000;
    const tokenExpiryMinutes =
      Number(process.env.SEP_TOKEN_EXPIRY_MINUTES) || env.SEP_TOKEN_EXPIRY_MINUTES || 20;

    return {
      terminalId,
      tokenUrl,
      paymentPageUrl,
      sendTokenUrl,
      verifyUrl,
      reverseUrl,
      callbackUrl,
      timeoutMs,
      tokenExpiryMinutes,
      sandbox: this.isSandboxEnabled(),
    };
  }

  private assertTerminalId(terminalId: string | undefined): string {
    if (!terminalId) {
      throw new AppError(
        'درگاه پرداخت در حال حاضر پیکربندی نشده است. لطفاً متغیر SEP_TERMINAL_ID را در سرور تنظیم کنید.',
        503,
        'GATEWAY_NOT_CONFIGURED'
      );
    }
    return terminalId;
  }

  private async fetchJsonWithTimeout(
    url: string,
    body: Record<string, unknown>,
    timeoutMs: number
  ): Promise<{ ok: boolean; status: number; headers: Headers; data: Record<string, unknown> }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      const text = await response.text();
      let data: Record<string, unknown> = {};
      if (text) {
        try {
          const parsed = JSON.parse(text);
          if (parsed && typeof parsed === 'object') {
            data = parsed as Record<string, unknown>;
          }
        } catch {
          data = { rawText: text.slice(0, 500) };
        }
      }

      return {
        ok: response.ok,
        status: response.status,
        headers: response.headers,
        data,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Step 1 (SEP v3.6): Request Payment Token from SEP OnlinePG.
   * Supports neo-pg dynamic routing via X-IPG-Url response header.
   */
  public async requestToken(params: SepRequestTokenParams): Promise<SepRequestTokenResult> {
    if (!Number.isSafeInteger(params.amountRial) || params.amountRial <= 0) {
      throw new BadRequestError('مبلغ تراکنش برای ارسال به درگاه باید بزرگ‌تر از صفر باشد.');
    }

    const cfg = this.getConfig();

    // Non-production local sandbox mode (strictly impossible in production)
    if (cfg.sandbox) {
      const token = `SANDBOX_${crypto.randomBytes(16).toString('hex')}`;
      const callbackBase = new URL(params.redirectUrl);
      const sandboxGatewayUrl = `${callbackBase.origin}/api/v1/payments/sandbox/pay`;
      const redirectGetUrl = `${sandboxGatewayUrl}?token=${encodeURIComponent(token)}&resNum=${encodeURIComponent(params.resNum)}`;

      return {
        token,
        gatewayUrl: sandboxGatewayUrl,
        redirectGetUrl,
        redirect: {
          gateway: 'sep',
          method: 'POST',
          gatewayUrl: sandboxGatewayUrl,
          formFields: {
            Token: token,
            ResNum: params.resNum,
          },
          redirectGetUrl,
          token,
          resNum: params.resNum,
          amountRial: params.amountRial,
          sandbox: true,
        },
        sandbox: true,
        rawResponse: { status: 1, token, sandbox: true },
      };
    }

    const terminalId = this.assertTerminalId(cfg.terminalId);

    // Exact case-sensitive JSON contract per SEP v3.6 spec (no extra unknown parameters!)
    const payload: Record<string, unknown> = {
      action: 'token',
      TerminalId: terminalId,
      Amount: params.amountRial,
      ResNum: params.resNum,
      RedirectUrl: params.redirectUrl,
      TokenExpiryInMin: cfg.tokenExpiryMinutes,
    };

    const formattedCell = formatSepCellNumber(params.cellNumber);
    if (formattedCell) {
      payload.CellNumber = formattedCell;
    }

    let response;
    try {
      response = await this.fetchJsonWithTimeout(cfg.tokenUrl, payload, cfg.timeoutMs);
    } catch (err) {
      logger.error({ err, resNum: params.resNum }, 'SEP requestToken network error');
      throw new AppError(
        'ارتباط با درگاه پرداخت سامان برقرار نشد. لطفاً لحظاتی دیگر مجدداً تلاش کنید.',
        502,
        'GATEWAY_CONNECTION_ERROR'
      );
    }

    const status = Number(response.data.status);
    const token = typeof response.data.token === 'string' ? response.data.token.trim() : '';

    if (!response.ok || status !== 1 || !token) {
      const errorCode =
        response.data.errorCode !== undefined ? String(response.data.errorCode) : String(response.status);
      const errorDesc =
        typeof response.data.errorDesc === 'string'
          ? response.data.errorDesc
          : 'درگاه پرداخت توکن معتبر صادر نکرد.';
      logger.warn(
        { resNum: params.resNum, httpStatus: response.status, errorCode, errorDesc },
        'SEP requestToken rejected'
      );
      throw new AppError(
        `امکان اتصال به درگاه پرداخت فراهم نشد (${errorDesc}).`,
        502,
        'GATEWAY_TOKEN_REJECTED',
        true,
        { gatewayErrorCode: errorCode }
      );
    }

    // neo-pg support: check X-IPG-Url header and validate domain before using
    const xIpgUrl = response.headers.get('x-ipg-url')?.trim();
    const gatewayUrl =
      xIpgUrl && isAllowedSepGatewayUrl(xIpgUrl) ? xIpgUrl : cfg.paymentPageUrl;

    const redirectGetUrl = `${cfg.sendTokenUrl}?token=${encodeURIComponent(token)}`;

    return {
      token,
      gatewayUrl,
      redirectGetUrl,
      redirect: {
        gateway: 'sep',
        method: 'POST',
        gatewayUrl,
        formFields: {
          Token: token,
        },
        redirectGetUrl,
        token,
        resNum: params.resNum,
        amountRial: params.amountRial,
        sandbox: false,
      },
      sandbox: false,
      rawResponse: {
        status,
        hasToken: true,
        usedXIpgUrl: gatewayUrl !== cfg.paymentPageUrl,
      },
    };
  }

  /**
   * Step 4 (SEP v3.6): Server-to-Server VerifyTransaction.
   * Retries ONLY on network/timeout failures (per SEP doc section 4 note ب).
   * Strictly checks Success === true, ResultCode === 0, OrginalAmount === expectedAmountRial, and TerminalNumber.
   */
  public async verifyTransaction(params: SepVerifyParams): Promise<SepVerifyResult> {
    if (!params.refNum || !params.refNum.trim()) {
      throw new BadRequestError('شناسه رسید دیجیتال (RefNum) برای تایید تراکنش الزامی است.');
    }

    const cfg = this.getConfig();

    if (cfg.sandbox) {
      return {
        ok: true,
        amountMismatch: false,
        terminalMismatch: false,
        resultCode: 0,
        resultDescription: 'تراکنش شبیه‌ساز محلی با موفقیت تایید شد.',
        verifiedAmountRial: params.expectedAmountRial,
        affectiveAmountRial: params.expectedAmountRial,
        rrn: `SBX${Date.now().toString().slice(-8)}`,
        traceNo: `${Math.floor(100000 + Math.random() * 899999)}`,
        maskedCardPan: '621986******8080',
        hashedCardPan: crypto.createHash('sha256').update(params.refNum).digest('hex'),
        rawResponse: {
          Success: true,
          ResultCode: 0,
          ResultDescription: 'Sandbox Verified',
          TransactionDetail: {
            OrginalAmount: params.expectedAmountRial,
            AffectiveAmount: params.expectedAmountRial,
            RefNum: params.refNum,
          },
        },
      };
    }

    const terminalId = this.assertTerminalId(cfg.terminalId);
    const terminalNumber = Number(terminalId);
    if (!Number.isSafeInteger(terminalNumber) || terminalNumber <= 0) {
      throw new AppError(
        'مقدار SEP_TERMINAL_ID باید یک شناسه عددی معتبر باشد.',
        503,
        'GATEWAY_INVALID_TERMINAL'
      );
    }

    const payload = {
      RefNum: params.refNum.trim(),
      TerminalNumber: terminalNumber,
    };

    const maxAttempts = 3;
    let lastError: unknown = null;
    let response: { ok: boolean; status: number; headers: Headers; data: Record<string, unknown> } | null =
      null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        response = await this.fetchJsonWithTimeout(cfg.verifyUrl, payload, cfg.timeoutMs);
        break;
      } catch (err) {
        lastError = err;
        if (isNetworkOrTimeoutError(err) && attempt < maxAttempts) {
          logger.warn(
            { attempt, refNum: params.refNum },
            'SEP verifyTransaction network/timeout error — retrying'
          );
          await sleep(attempt * 300);
          continue;
        }
        break;
      }
    }

    if (!response) {
      logger.error({ err: lastError, refNum: params.refNum }, 'SEP verifyTransaction failed after retries');
      return {
        ok: false,
        amountMismatch: false,
        terminalMismatch: false,
        resultCode: null,
        resultDescription: 'ارتباط با سرویس تایید تراکنش بانک برقرار نشد.',
        verifiedAmountRial: null,
        affectiveAmountRial: null,
        rrn: null,
        traceNo: null,
        maskedCardPan: null,
        hashedCardPan: null,
        rawResponse: {
          networkError: true,
          message: lastError instanceof Error ? lastError.message : 'Unknown network error',
        },
      };
    }

    const data = response.data;
    const successFlag = data.Success === true || data.success === true;
    const rawCode = data.ResultCode ?? data.resultCode;
    const resultCode = rawCode !== undefined && rawCode !== null ? Number(rawCode) : null;
    const detail = (data.TransactionDetail || data.transactionDetail || {}) as Record<string, unknown>;

    // SEP official response uses the exact spelling "OrginalAmount" (read both defensively)
    const rawOriginalAmount =
      detail.OrginalAmount ?? detail.OriginalAmount ?? detail.orginalAmount ?? detail.originalAmount;
    const rawAffectiveAmount = detail.AffectiveAmount ?? detail.affectiveAmount;
    const verifiedAmountRial =
      rawOriginalAmount !== undefined && rawOriginalAmount !== null
        ? Number(rawOriginalAmount)
        : null;
    const affectiveAmountRial =
      rawAffectiveAmount !== undefined && rawAffectiveAmount !== null
        ? Number(rawAffectiveAmount)
        : null;

    const detailTerminal =
      detail.TerminalNumber !== undefined && detail.TerminalNumber !== null
        ? Number(detail.TerminalNumber)
        : null;
    const terminalMismatch = detailTerminal !== null && detailTerminal !== terminalNumber;

    const resultDescription =
      typeof data.ResultDescription === 'string' && data.ResultDescription.trim()
        ? data.ResultDescription.trim()
        : translateSepVerifyResultCode(resultCode);

    const rrn = typeof detail.RRN === 'string' ? detail.RRN : typeof detail.Rrn === 'string' ? detail.Rrn : null;
    const traceNo =
      typeof detail.StraceNo === 'string'
        ? detail.StraceNo
        : typeof detail.TraceNo === 'string'
          ? detail.TraceNo
          : null;
    const maskedCardPan =
      typeof detail.MaskedPan === 'string'
        ? detail.MaskedPan
        : typeof detail.SecurePan === 'string'
          ? detail.SecurePan
          : null;
    const hashedCardPan =
      typeof detail.HashedPan === 'string'
        ? detail.HashedPan
        : typeof detail.HashedCardNumber === 'string'
          ? detail.HashedCardNumber
          : null;

    if (!response.ok || !successFlag || resultCode !== 0) {
      return {
        ok: false,
        amountMismatch: false,
        terminalMismatch,
        resultCode,
        resultDescription,
        verifiedAmountRial,
        affectiveAmountRial,
        rrn,
        traceNo,
        maskedCardPan,
        hashedCardPan,
        rawResponse: data,
      };
    }

    // Strict amount check: verified amount MUST equal expected Rial amount!
    const effectiveVerifiedAmount = verifiedAmountRial ?? affectiveAmountRial;
    const amountMismatch =
      effectiveVerifiedAmount === null || effectiveVerifiedAmount !== params.expectedAmountRial;

    if (amountMismatch || terminalMismatch) {
      return {
        ok: false,
        amountMismatch,
        terminalMismatch,
        resultCode,
        resultDescription: amountMismatch
          ? 'مبلغ تاییدشده توسط بانک با مبلغ سفارش مطابقت ندارد.'
          : 'شماره ترمینال تراکنش با ترمینال فروشگاه مطابقت ندارد.',
        verifiedAmountRial,
        affectiveAmountRial,
        rrn,
        traceNo,
        maskedCardPan,
        hashedCardPan,
        rawResponse: data,
      };
    }

    return {
      ok: true,
      amountMismatch: false,
      terminalMismatch: false,
      resultCode: 0,
      resultDescription,
      verifiedAmountRial,
      affectiveAmountRial,
      rrn,
      traceNo,
      maskedCardPan,
      hashedCardPan,
      rawResponse: data,
    };
  }

  /**
   * Step 5 (SEP v3.6): Server-to-Server ReverseTransaction.
   * Called automatically on amount mismatch or post-verify fulfillment failure.
   */
  public async reverseTransaction(params: { refNum: string }): Promise<SepReverseResult> {
    if (!params.refNum || !params.refNum.trim()) {
      return {
        ok: false,
        resultCode: null,
        resultDescription: 'شناسه رسید دیجیتال برای برگشت تراکنش موجود نیست.',
        rawResponse: {},
      };
    }

    const cfg = this.getConfig();

    if (cfg.sandbox) {
      return {
        ok: true,
        resultCode: 0,
        resultDescription: 'تراکنش در حالت شبیه‌ساز برگشت داده شد.',
        rawResponse: { Success: true, ResultCode: 0, sandbox: true },
      };
    }

    const terminalId = this.assertTerminalId(cfg.terminalId);
    const terminalNumber = Number(terminalId);

    const payload = {
      RefNum: params.refNum.trim(),
      TerminalNumber: terminalNumber,
    };

    const maxAttempts = 2;
    let lastError: unknown = null;
    let response: { ok: boolean; status: number; headers: Headers; data: Record<string, unknown> } | null =
      null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        response = await this.fetchJsonWithTimeout(cfg.reverseUrl, payload, cfg.timeoutMs);
        break;
      } catch (err) {
        lastError = err;
        if (isNetworkOrTimeoutError(err) && attempt < maxAttempts) {
          await sleep(attempt * 300);
          continue;
        }
        break;
      }
    }

    if (!response) {
      logger.error({ err: lastError, refNum: params.refNum }, 'SEP reverseTransaction network error');
      return {
        ok: false,
        resultCode: null,
        resultDescription: 'ارسال درخواست برگشت تراکنش با خطای شبکه مواجه شد.',
        rawResponse: {
          networkError: true,
          message: lastError instanceof Error ? lastError.message : 'Unknown error',
        },
      };
    }

    const data = response.data;
    const successFlag = data.Success === true || data.success === true;
    const rawCode = data.ResultCode ?? data.resultCode;
    const resultCode = rawCode !== undefined && rawCode !== null ? Number(rawCode) : null;
    const resultDescription =
      typeof data.ResultDescription === 'string' && data.ResultDescription.trim()
        ? data.ResultDescription.trim()
        : successFlag && resultCode === 0
          ? 'تراکنش با موفقیت برگشت داده شد.'
          : 'برگشت تراکنش توسط درگاه انجام نشد.';

    return {
      ok: Boolean(response.ok && successFlag && resultCode === 0),
      resultCode,
      resultDescription,
      rawResponse: data,
    };
  }
}

export const paymentGatewayService = new PaymentGatewayService();
