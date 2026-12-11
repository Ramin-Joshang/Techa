'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  Eye,
  HelpCircle,
  MessageSquareText,
  PhoneCall,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings2,
  ShieldAlert,
  Trash2,
  Wallet,
  XCircle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  AdminCreateSmsTemplateDto,
  KAVENEGAR_TEMPLATE_NAME_REGEX,
  KavenegarApiLogsMode,
  KavenegarToggleMode,
  SmsAccountConfigDto,
  SmsAccountInfoDto,
  SmsTemplateItemDto,
  SmsTemplateListMetadataDto,
  findInvalidKavenegarTokens,
  hasKavenegarSmsPrimaryToken,
  hasKavenegarVoicePrimaryToken,
} from '@techa/shared';
import AdminGuard from '../../../components/admin/auth/AdminGuard';
import { useAdminAuth } from '../../../context/AdminAuthContext';
import { adminClient, getAdminErrorMessage } from '../../../lib/admin/admin-client';
import { formatPersianNumber } from '../../../lib/admin/admin-formatters';
import {
  AdminButton,
  AdminConfirmModal,
  AdminEmptyState,
  AdminErrorState,
  AdminModal,
  AdminPageHeader,
} from '../../../components/admin/ui/AdminPrimitives';
import { useAdminToast } from '../../../components/admin/ui/ToastProvider';

type ActiveTab = 'templates' | 'config';

const SMS_TOKENS = ['%token', '%token2', '%token3', '%token10', '%token20'] as const;
const VOICE_TOKENS = ['%token', '$token', '%token2', '%token3', '%token10', '%token20'] as const;

interface TemplateFormState {
  sourceType: 0 | 1;
  sendMethod: 1 | 2;
  sourceUrl: string;
  sourceName: string;
  fallBackMethod: 0 | 1 | 2 | 3;
  primaryLineNumber: string;
  secondaryLineNumber: string;
  switchTTL: number;
  name: string;
  textMessage: string;
  voiceMessage: string;
}

const DEFAULT_TEMPLATE_FORM: TemplateFormState = {
  sourceType: 0,
  sendMethod: 1,
  sourceUrl: 'https://techa.ir',
  sourceName: 'تکا',
  fallBackMethod: 3,
  primaryLineNumber: '',
  secondaryLineNumber: '',
  switchTTL: 2,
  name: '',
  textMessage: 'کد تایید شما در تکا: %token',
  voiceMessage: '',
};

function formatPersianDateOnly(iso: string | null): string {
  if (!iso) return 'نامحدود / ثبت‌نشده';
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

const KAVENEGAR_TOKEN_SPLIT_REGEX = /([%$]token(?:20|10|2|3)?(?![A-Za-z0-9_]))/g;
const KAVENEGAR_TOKEN_MATCH_REGEX = /^[%$]token(?:20|10|2|3)?$/;

function HighlightedSmsMessage({ text }: { text?: string | null }) {
  if (!text || !text.trim()) {
    return <span className="text-slate-400">—</span>;
  }
  const parts = text.split(KAVENEGAR_TOKEN_SPLIT_REGEX);
  return (
    <>
      {parts.map((part, idx) =>
        KAVENEGAR_TOKEN_MATCH_REGEX.test(part) ? (
          <span
            key={idx}
            dir="ltr"
            className="inline-block mx-0.5 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono text-[11px] font-bold align-baseline"
          >
            {part}
          </span>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </>
  );
}

function formatSendPriorityLabel(priority?: string | number | null, sendMethod?: number): string {
  const normalized = String(priority ?? '').trim().toLowerCase();
  if (normalized === 'call' || normalized === 'voice' || normalized === '2' || sendMethod === 2) {
    return 'تماس صوتی (Call)';
  }
  if (normalized === 'sms' || normalized === '1' || sendMethod === 1) {
    return 'پیامک (SMS)';
  }
  return priority ? String(priority) : 'پیامک (SMS)';
}

function ApprovalStatusBadge({ status, rawStatus }: { status: string; rawStatus?: string }) {
  const normalized = (status || '').trim().toLowerCase();
  if (normalized === 'approved') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-semibold text-emerald-800">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
        <span>تأیید شده</span>
      </span>
    );
  }
  if (normalized === 'rejected') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-800">
        <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
        <span>رد شده</span>
      </span>
    );
  }
  if (normalized === 'pendingreview' || normalized === 'pending') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 text-xs font-semibold text-amber-800">
        <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
        <span>در انتظار بررسی</span>
      </span>
    );
  }
  return (
    <span
      title={rawStatus ? `وضعیت خام کاوه‌نگار: ${rawStatus}` : 'وضعیت نامشخص'}
      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700"
    >
      <HelpCircle className="w-3.5 h-3.5 text-slate-500 shrink-0" />
      <span>{rawStatus ? rawStatus : 'نامشخص'}</span>
    </span>
  );
}

function AdminSmsContent() {
  const { hasPermission } = useAdminAuth();
  const toast = useAdminToast();

  const canRead = hasPermission('sms:read');
  const canManage = hasPermission('sms:manage');

  const [activeTab, setActiveTab] = useState<ActiveTab>('templates');

  // Account info & config state
  const [accountInfo, setAccountInfo] = useState<SmsAccountInfoDto | null>(null);
  const [accountConfig, setAccountConfig] = useState<SmsAccountConfigDto | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  // Config form state
  const [cfgApilogs, setCfgApilogs] = useState<KavenegarApiLogsMode>('justfaults');
  const [cfgDebugmode, setCfgDebugmode] = useState<KavenegarToggleMode>('disabled');
  const [cfgDefaultSender, setCfgDefaultSender] = useState('');
  const [cfgMinCreditAlarmToman, setCfgMinCreditAlarmToman] = useState<number>(0);
  const [cfgResendFailed, setCfgResendFailed] = useState<KavenegarToggleMode>('disabled');
  const [savingConfig, setSavingConfig] = useState(false);

  // Templates state
  const [templates, setTemplates] = useState<SmsTemplateItemDto[]>([]);
  const [templateMeta, setTemplateMeta] = useState<SmsTemplateListMetadataDto>({
    totalCount: 0,
    currentPage: 1,
    totalPages: 1,
    pageSize: 20,
  });
  const [templatesPage, setTemplatesPage] = useState(1);
  const [templatesLoading, setTemplatesLoading] = useState(true);
  const [templatesError, setTemplatesError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  // View detail modal
  const [viewTemplate, setViewTemplate] = useState<SmsTemplateItemDto | null>(null);
  const [viewLoading, setViewLoading] = useState(false);

  // Create / Edit modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<number | null>(null);
  const [hydratingEdit, setHydratingEdit] = useState(false);
  const [formState, setFormState] = useState<TemplateFormState>(DEFAULT_TEMPLATE_FORM);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const smsTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const voiceTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Clone modal
  const [cloneSource, setCloneSource] = useState<SmsTemplateItemDto | null>(null);
  const [cloneNewName, setCloneNewName] = useState('');
  const [cloning, setCloning] = useState(false);

  // Delete confirm modal
  const [deleteTarget, setDeleteTarget] = useState<SmsTemplateItemDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadOverview = useCallback(async () => {
    if (!canRead) return;
    setOverviewLoading(true);
    setOverviewError(null);
    try {
      const [infoResult, cfgResult] = await Promise.allSettled([
        adminClient.getSmsAccountInfo(),
        adminClient.getSmsConfig(),
      ]);

      const errors: string[] = [];
      if (infoResult.status === 'fulfilled') {
        setAccountInfo(infoResult.value);
      } else {
        errors.push(getAdminErrorMessage(infoResult.reason));
      }

      if (cfgResult.status === 'fulfilled') {
        const cfgRes = cfgResult.value;
        setAccountConfig(cfgRes);
        setCfgApilogs(cfgRes.apilogs);
        setCfgDebugmode(cfgRes.debugmode);
        setCfgDefaultSender(cfgRes.defaultsender || '');
        setCfgMinCreditAlarmToman(cfgRes.mincreditalarmToman || 0);
        setCfgResendFailed(cfgRes.resendfailed);
      } else {
        const msg = getAdminErrorMessage(cfgResult.reason);
        if (!errors.includes(msg)) errors.push(msg);
      }

      if (errors.length > 0 && infoResult.status === 'rejected' && cfgResult.status === 'rejected') {
        setOverviewError(errors[0]);
      } else if (errors.length > 0) {
        setOverviewError(errors[0]);
      }
    } catch (err) {
      setOverviewError(getAdminErrorMessage(err));
    } finally {
      setOverviewLoading(false);
    }
  }, [canRead]);

  const loadTemplates = useCallback(
    async (page = templatesPage) => {
      if (!canRead) return;
      setTemplatesLoading(true);
      setTemplatesError(null);
      try {
        const res = await adminClient.listSmsTemplates(page);
        setTemplates(res.entries || []);
        setTemplateMeta(
          res.metadata || {
            totalCount: res.entries?.length || 0,
            currentPage: page,
            totalPages: 1,
            pageSize: 20,
          }
        );
      } catch (err) {
        setTemplatesError(getAdminErrorMessage(err));
      } finally {
        setTemplatesLoading(false);
      }
    },
    [canRead, templatesPage]
  );

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    loadTemplates(templatesPage);
  }, [loadTemplates, templatesPage]);

  const handleRefreshAll = () => {
    loadOverview();
    loadTemplates(templatesPage);
  };

  const filteredTemplates = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        String(t.id).includes(q) ||
        t.smsMessage.toLowerCase().includes(q) ||
        t.callMessage.toLowerCase().includes(q)
    );
  }, [templates, searchTerm]);

  // Live validation for template create/edit form
  const formValidation = useMemo(() => {
    const errors: Record<string, string> = {};
    const trimmedName = formState.name.trim();
    if (!trimmedName) {
      errors.name = 'نام الگو الزامی است.';
    } else if (trimmedName.length < 2) {
      errors.name = 'نام الگو باید حداقل ۲ کاراکتر باشد.';
    } else if (!KAVENEGAR_TEMPLATE_NAME_REGEX.test(trimmedName)) {
      errors.name = 'نام الگو فقط می‌تواند شامل حروف انگلیسی، اعداد و خط تیره (-) باشد (بدون فاصله یا آندرلاین).';
    }

    if (!formState.sourceName.trim()) {
      errors.sourceName = 'نام سرویس/سایت الزامی است.';
    }
    if (!formState.sourceUrl.trim()) {
      errors.sourceUrl = 'آدرس سایت/اپلیکیشن الزامی است.';
    }

    const usesSms = formState.sendMethod === 1 || formState.fallBackMethod === 1;
    const usesVoice = formState.sendMethod === 2 || formState.fallBackMethod === 2;

    if (usesSms) {
      if (!formState.textMessage.trim()) {
        errors.textMessage = 'در حالت ارسال پیامکی، متن پیامک الزامی است.';
      } else if (!hasKavenegarSmsPrimaryToken(formState.textMessage)) {
        errors.textMessage = 'متن پیامک باید حداقل شامل %token باشد.';
      }
    }
    if (formState.textMessage.trim()) {
      const invalidSms = findInvalidKavenegarTokens(formState.textMessage);
      if (invalidSms.length > 0) {
        errors.textMessage = `توکن غیرمجاز در متن پیامک: ${invalidSms.join('، ')} (فقط %token، %token2، %token3، %token10 و %token20 مجاز هستند).`;
      }
    }

    if (usesVoice) {
      if (!formState.voiceMessage.trim()) {
        errors.voiceMessage = 'در حالت تماس صوتی، متن پیام صوتی الزامی است.';
      } else if (!hasKavenegarVoicePrimaryToken(formState.voiceMessage)) {
        errors.voiceMessage = 'متن تماس صوتی باید حداقل شامل %token یا $token باشد.';
      }
    }
    if (formState.voiceMessage.trim()) {
      const invalidVoice = findInvalidKavenegarTokens(formState.voiceMessage);
      if (invalidVoice.length > 0) {
        errors.voiceMessage = `توکن غیرمجاز در متن صوتی: ${invalidVoice.join('، ')}.`;
      }
    }

    if (formState.fallBackMethod !== 3) {
      if (!Number.isInteger(formState.switchTTL) || formState.switchTTL < 1 || formState.switchTTL > 5) {
        errors.switchTTL = 'زمان انتظار جایگزین (switchTTL) باید عددی بین ۱ تا ۵ باشد.';
      }
    }

    return {
      errors,
      isValid: Object.keys(errors).length === 0,
      usesSms,
      usesVoice,
    };
  }, [formState]);

  const cloneNameError = useMemo(() => {
    const trimmed = cloneNewName.trim();
    if (!trimmed) return 'نام الگوی جدید را وارد کنید.';
    if (trimmed.length < 2) return 'حداقل ۲ کاراکتر وارد کنید.';
    if (!KAVENEGAR_TEMPLATE_NAME_REGEX.test(trimmed)) {
      return 'فقط حروف انگلیسی، اعداد و خط تیره (-) مجاز است.';
    }
    return null;
  }, [cloneNewName]);

  const insertTokenIntoField = (field: 'textMessage' | 'voiceMessage', token: string) => {
    const ref = field === 'textMessage' ? smsTextareaRef.current : voiceTextareaRef.current;
    const current = formState[field] || '';
    if (!ref) {
      setFormState((prev) => ({ ...prev, [field]: `${current}${current ? ' ' : ''}${token}` }));
      return;
    }
    const start = ref.selectionStart ?? current.length;
    const end = ref.selectionEnd ?? current.length;
    const next = current.slice(0, start) + token + current.slice(end);
    setFormState((prev) => ({ ...prev, [field]: next }));
    requestAnimationFrame(() => {
      ref.focus();
      const caret = start + token.length;
      ref.setSelectionRange(caret, caret);
    });
  };

  const openCreateModal = () => {
    setEditingTemplateId(null);
    setFormState({
      ...DEFAULT_TEMPLATE_FORM,
      primaryLineNumber: accountConfig?.defaultsender || '',
    });
    setEditorOpen(true);
  };

  const openEditModal = async (item: SmsTemplateItemDto) => {
    setEditingTemplateId(item.id);
    setFormState({
      sourceType: item.sourceType === 1 ? 1 : 0,
      sendMethod:
        item.sendMethod === 2 || String(item.sendPriority || '').toLowerCase() === 'call' ? 2 : 1,
      sourceUrl: item.sourceUrl || 'https://techa.ir',
      sourceName: item.sourceName || 'تکا',
      fallBackMethod:
        item.fallBackMethod === 0 ||
        item.fallBackMethod === 1 ||
        item.fallBackMethod === 2 ||
        item.fallBackMethod === 3
          ? item.fallBackMethod
          : 3,
      primaryLineNumber: item.primaryLineNumber || '',
      secondaryLineNumber: item.secondaryLineNumber || '',
      switchTTL: item.switchTTL && item.switchTTL >= 1 && item.switchTTL <= 5 ? item.switchTTL : 2,
      name: item.name,
      textMessage: item.smsMessage || '',
      voiceMessage: item.callMessage || '',
    });
    setEditorOpen(true);

    // Hydrate all fields from Kavenegar gettemplate detail endpoint
    setHydratingEdit(true);
    try {
      const detail = await adminClient.getSmsTemplate(item.id);
      setFormState((prev) => ({
        ...prev,
        sourceType:
          detail.sourceType === 0 || detail.sourceType === 1 ? detail.sourceType : prev.sourceType,
        sendMethod:
          detail.sendMethod === 2 || String(detail.sendPriority || '').toLowerCase() === 'call'
            ? 2
            : detail.sendMethod === 1 || String(detail.sendPriority || '').toLowerCase() === 'sms'
              ? 1
              : prev.sendMethod,
        sourceUrl: detail.sourceUrl ? detail.sourceUrl : prev.sourceUrl,
        sourceName: detail.sourceName ? detail.sourceName : prev.sourceName,
        fallBackMethod:
          detail.fallBackMethod === 0 ||
          detail.fallBackMethod === 1 ||
          detail.fallBackMethod === 2 ||
          detail.fallBackMethod === 3
            ? detail.fallBackMethod
            : prev.fallBackMethod,
        primaryLineNumber:
          detail.primaryLineNumber !== undefined ? detail.primaryLineNumber : prev.primaryLineNumber,
        secondaryLineNumber:
          detail.secondaryLineNumber !== undefined
            ? detail.secondaryLineNumber
            : prev.secondaryLineNumber,
        switchTTL:
          detail.switchTTL && detail.switchTTL >= 1 && detail.switchTTL <= 5
            ? detail.switchTTL
            : prev.switchTTL,
        name: detail.name || prev.name,
        textMessage: detail.smsMessage !== undefined ? detail.smsMessage : prev.textMessage,
        voiceMessage: detail.callMessage !== undefined ? detail.callMessage : prev.voiceMessage,
      }));
    } catch {
      // Keep list data if gettemplate fails
    } finally {
      setHydratingEdit(false);
    }
  };

  const openViewModal = async (item: SmsTemplateItemDto) => {
    setViewTemplate(item);
    setViewLoading(true);
    try {
      const detail = await adminClient.getSmsTemplate(item.id);
      setViewTemplate(detail);
    } catch (err) {
      toast.error('خطا در دریافت جزئیات کامل الگو', getAdminErrorMessage(err));
    } finally {
      setViewLoading(false);
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !formValidation.isValid) return;

    setSavingTemplate(true);
    try {
      const payload: AdminCreateSmsTemplateDto = {
        sourceType: formState.sourceType,
        sendMethod: formState.sendMethod,
        sourceUrl: formState.sourceUrl.trim(),
        sourceName: formState.sourceName.trim(),
        fallBackMethod: formState.fallBackMethod,
        primaryLineNumber: formState.primaryLineNumber.trim(),
        secondaryLineNumber: formState.secondaryLineNumber.trim(),
        switchTTL: formState.fallBackMethod !== 3 ? formState.switchTTL : null,
        name: formState.name.trim(),
        textMessage: formState.textMessage.trim(),
        voiceMessage: formState.voiceMessage.trim(),
      };

      if (editingTemplateId !== null) {
        await adminClient.updateSmsTemplate(editingTemplateId, payload);
        toast.success('الگو با موفقیت ویرایش و برای بررسی در کاوه‌نگار ثبت شد.');
      } else {
        await adminClient.createSmsTemplate(payload);
        toast.success('الگوی جدید با موفقیت ایجاد شد.');
      }
      setEditorOpen(false);
      await loadTemplates(templatesPage);
    } catch (err) {
      toast.error('ذخیره الگو ناموفق بود', getAdminErrorMessage(err));
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleCloneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !cloneSource || cloneNameError) return;

    setCloning(true);
    try {
      await adminClient.cloneSmsTemplate({
        sourceTemplateId: cloneSource.id,
        newTemplateName: cloneNewName.trim(),
      });
      toast.success(`الگو با نام «${cloneNewName.trim()}» با موفقیت کپی شد.`);
      setCloneSource(null);
      setCloneNewName('');
      await loadTemplates(1);
      setTemplatesPage(1);
    } catch (err) {
      toast.error('کپی الگو ناموفق بود', getAdminErrorMessage(err));
    } finally {
      setCloning(false);
    }
  };

  const handleDeleteTemplate = async () => {
    if (!canManage || !deleteTarget) return;
    setDeleting(true);
    try {
      await adminClient.deleteSmsTemplate(deleteTarget.id);
      toast.success(`الگوی «${deleteTarget.name}» با موفقیت حذف شد.`);
      setDeleteTarget(null);
      await loadTemplates(templatesPage);
    } catch (err) {
      toast.error('حذف الگو ناموفق بود', getAdminErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setSavingConfig(true);
    try {
      const updated = await adminClient.updateSmsConfig({
        apilogs: cfgApilogs,
        debugmode: cfgDebugmode,
        defaultsender: cfgDefaultSender.trim(),
        mincreditalarm: Math.max(0, Math.floor(cfgMinCreditAlarmToman || 0)) * 10,
        resendfailed: cfgResendFailed,
      });
      setAccountConfig(updated);
      setCfgApilogs(updated.apilogs);
      setCfgDebugmode(updated.debugmode);
      setCfgDefaultSender(updated.defaultsender || '');
      setCfgMinCreditAlarmToman(updated.mincreditalarmToman || 0);
      setCfgResendFailed(updated.resendfailed);
      toast.success('تنظیمات حساب کاوه‌نگار با موفقیت ذخیره شد.');
    } catch (err) {
      toast.error('ذخیره تنظیمات ناموفق بود', getAdminErrorMessage(err));
    } finally {
      setSavingConfig(false);
    }
  };

  const handleQuickDisableDebugMode = async () => {
    if (!canManage) return;
    setSavingConfig(true);
    try {
      const updated = await adminClient.updateSmsConfig({ debugmode: 'disabled' });
      setAccountConfig(updated);
      setCfgDebugmode(updated.debugmode);
      toast.success('حالت آزمایشی (Debug Mode) غیرفعال شد و ارسال واقعی پیامک فعال است.');
    } catch (err) {
      toast.error('تغییر وضعیت Debug Mode ناموفق بود', getAdminErrorMessage(err));
    } finally {
      setSavingConfig(false);
    }
  };

  if (!canRead) {
    return (
      <AdminErrorState
        title="عدم دسترسی"
        message="شما مجوز مشاهده و مدیریت پنل پیامک کاوه‌نگار را ندارید."
      />
    );
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="مدیریت پیامک و کاوه‌نگار"
        description="بررسی لحظه‌ای اعتبار حساب، تنظیمات سرویس‌دهنده پیامک و مدیریت کامل الگوهای اعتبارسنجی (Verify Lookup)."
        breadcrumbs={[{ label: 'داشبورد', href: '/admin' }, { label: 'پیامک و کاوه‌نگار' }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <AdminButton
              variant="outline"
              onClick={handleRefreshAll}
              isLoading={overviewLoading || templatesLoading}
              icon={<RefreshCw className="w-4 h-4" />}
            >
              بروزرسانی آنی
            </AdminButton>
            {canManage && (
              <AdminButton
                variant="primary"
                onClick={openCreateModal}
                icon={<Plus className="w-4 h-4" />}
              >
                ساخت الگوی جدید
              </AdminButton>
            )}
          </div>
        }
      />

      {/* Critical Red Banner when debugmode is enabled */}
      {accountConfig?.debugmode === 'enabled' && (
        <div className="rounded-xl border-2 border-red-300 bg-red-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-red-600 text-white flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm font-extrabold text-red-900">
                هشدار بحرانی: حالت آزمایشی (Debug Mode) در کاوه‌نگار فعال است!
              </h2>
              <p className="text-xs text-red-800 leading-relaxed">
                در این حالت هیچ پیامکی (از جمله کدهای ورود OTP کاربران) به گیرنده واقعی ارسال نمی‌شود. در محیط عملیاتی حتماً این گزینه را غیرفعال کنید.
              </p>
            </div>
          </div>
          {canManage && (
            <AdminButton
              variant="danger"
              size="sm"
              isLoading={savingConfig}
              onClick={handleQuickDisableDebugMode}
              className="shrink-0"
            >
              غیرفعال‌سازی فوری Debug Mode
            </AdminButton>
          )}
        </div>
      )}

      {/* Account Summary Cards */}
      {overviewError ? (
        <AdminErrorState
          title="خطا در دریافت وضعیت حساب کاوه‌نگار"
          message={overviewError}
          onRetry={loadOverview}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* Credit Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="text-xs font-medium text-slate-500">باقی‌مانده اعتبار پیامک</div>
              {overviewLoading ? (
                <div className="h-7 w-32 bg-slate-100 rounded animate-pulse" />
              ) : (
                <>
                  <div className="text-xl font-black text-slate-900 tabular-nums">
                    {formatPersianNumber(accountInfo?.remainCreditToman ?? 0)}{' '}
                    <span className="text-xs font-semibold text-emerald-700">تومان</span>
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    معادل {formatPersianNumber(accountInfo?.remainCreditRial ?? 0)} ریال
                  </div>
                </>
              )}
            </div>
            <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
          </div>

          {/* Account Type */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="text-xs font-medium text-slate-500">نوع حساب کاربری</div>
              {overviewLoading ? (
                <div className="h-7 w-24 bg-slate-100 rounded animate-pulse" />
              ) : (
                <>
                  <div className="text-lg font-bold text-slate-900">
                    {accountInfo?.type === 'child' ? 'حساب زیرمجموعه (Child)' : 'حساب اصلی (Master)'}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono" dir="ltr">
                    sender: {accountConfig?.defaultsender || '—'}
                  </div>
                </>
              )}
            </div>
            <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <MessageSquareText className="w-5 h-5" />
            </div>
          </div>

          {/* Expiry Date */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="text-xs font-medium text-slate-500">تاریخ انقضای حساب</div>
              {overviewLoading ? (
                <div className="h-7 w-28 bg-slate-100 rounded animate-pulse" />
              ) : (
                <>
                  <div className="text-base font-bold text-slate-900">
                    {formatPersianDateOnly(accountInfo?.expireDateIso ?? null)}
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    هشدار اعتبار: {formatPersianNumber(accountConfig?.mincreditalarmToman ?? 0)} تومان
                  </div>
                </>
              )}
            </div>
            <div className="w-10 h-10 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
              <CalendarClock className="w-5 h-5" />
            </div>
          </div>

          {/* Operational Mode */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="text-xs font-medium text-slate-500">وضعیت ارسال و لاگ</div>
              {overviewLoading ? (
                <div className="h-7 w-28 bg-slate-100 rounded animate-pulse" />
              ) : (
                <>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        accountConfig?.debugmode === 'enabled' ? 'bg-red-600' : 'bg-emerald-600'
                      }`}
                    />
                    <span className="text-sm font-bold text-slate-900">
                      {accountConfig?.debugmode === 'enabled'
                        ? 'حالت آزمایشی (Debug)'
                        : 'ارسال واقعی فعال'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    لاگ API:{' '}
                    {accountConfig?.apilogs === 'enabled'
                      ? 'همه درخواست‌ها'
                      : accountConfig?.apilogs === 'disabled'
                        ? 'غیرفعال'
                        : 'فقط خطاها'}
                  </div>
                </>
              )}
            </div>
            <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
              <Settings2 className="w-5 h-5" />
            </div>
          </div>
        </div>
      )}

      {/* Tabs Navigation */}
      <div className="border-b border-slate-200 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('templates')}
          className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-bold border-b-2 transition-colors ${
            activeTab === 'templates'
              ? 'border-[#042A1B] text-[#042A1B]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <MessageSquareText className="w-4 h-4" />
          <span>الگوهای اعتبارسنجی</span>
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700 tabular-nums">
            {formatPersianNumber(templateMeta.totalCount)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('config')}
          className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-bold border-b-2 transition-colors ${
            activeTab === 'config'
              ? 'border-[#042A1B] text-[#042A1B]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Settings2 className="w-4 h-4" />
          <span>تنظیمات حساب کاوه‌نگار</span>
          {accountConfig?.debugmode === 'enabled' && (
            <span className="w-2 h-2 rounded-full bg-red-600" />
          )}
        </button>
      </div>

      {/* TAB 1: Verify Templates */}
      {activeTab === 'templates' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="جستجو در نام الگو، شناسه یا متن پیامک..."
                className="w-full pr-9 pl-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div className="text-xs text-slate-500 tabular-nums">
              نمایش {formatPersianNumber(filteredTemplates.length)} از{' '}
              {formatPersianNumber(templateMeta.totalCount)} الگو
            </div>
          </div>

          {templatesError ? (
            <AdminErrorState
              title="خطا در دریافت لیست الگوهای کاوه‌نگار"
              message={templatesError}
              onRetry={() => loadTemplates(templatesPage)}
            />
          ) : templatesLoading ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-14 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : filteredTemplates.length === 0 ? (
            <AdminEmptyState
              title="الگوی اعتبارسنجی یافت نشد"
              description={
                searchTerm
                  ? 'الگویی با عبارت جستجو شده پیدا نشد.'
                  : 'هنوز هیچ الگوی اعتبارسنجی (Verify Lookup) در حساب کاوه‌نگار ثبت نشده است.'
              }
              action={
                canManage && !searchTerm ? (
                  <AdminButton
                    variant="primary"
                    onClick={openCreateModal}
                    icon={<Plus className="w-4 h-4" />}
                  >
                    ایجاد اولین الگو
                  </AdminButton>
                ) : undefined
              }
            />
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">شناسه</th>
                      <th className="px-4 py-3">نام الگو</th>
                      <th className="px-4 py-3">متن پیامک / صوتی</th>
                      <th className="px-4 py-3">وضعیت تأیید</th>
                      <th className="px-4 py-3 text-left">عملیات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTemplates.map((tpl) => (
                      <tr key={tpl.id || tpl.name} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3.5 text-xs font-mono text-slate-500 tabular-nums">
                          #{tpl.id}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-mono font-bold text-slate-900 text-xs" dir="ltr">
                            {tpl.name}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                              {String(tpl.sendPriority || '').toLowerCase() === 'call' || tpl.sendMethod === 2 ? (
                                <PhoneCall className="w-3 h-3 text-sky-600" />
                              ) : (
                                <MessageSquareText className="w-3 h-3 text-emerald-600" />
                              )}
                              <span>
                                {formatSendPriorityLabel(tpl.sendPriority, tpl.sendMethod)}
                              </span>
                            </span>
                            {tpl.primaryLineNumber && (
                              <span className="text-[11px] text-slate-500 font-mono" dir="ltr">
                                {tpl.primaryLineNumber}
                              </span>
                            )}
                            {tpl.secondaryLineNumber && (
                              <span className="text-[10px] text-slate-400 font-mono" dir="ltr">
                                / {tpl.secondaryLineNumber}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 max-w-md space-y-1.5">
                          {tpl.smsMessage ? (
                            <p className="text-xs text-slate-700 line-clamp-2 leading-relaxed">
                              <HighlightedSmsMessage text={tpl.smsMessage} />
                            </p>
                          ) : !tpl.callMessage ? (
                            <span className="text-xs text-slate-400">—</span>
                          ) : null}
                          {tpl.callMessage && (
                            <div className="flex items-start gap-1.5 text-[11px] text-slate-600 leading-relaxed">
                              <span className="shrink-0 inline-flex items-center gap-1 rounded bg-sky-50 border border-sky-200 px-1.5 py-0.5 text-[10px] font-bold text-sky-800">
                                <PhoneCall className="w-2.5 h-2.5" />
                                متن صوتی
                              </span>
                              <span className="line-clamp-2">
                                <HighlightedSmsMessage text={tpl.callMessage} />
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <ApprovalStatusBadge
                            status={tpl.approvalStatus}
                            rawStatus={tpl.rawApprovalStatus}
                          />
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openViewModal(tpl)}
                              title="مشاهده جزئیات"
                              className="p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            {canManage && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(tpl)}
                                  title="ویرایش الگو"
                                  className="p-2 rounded-lg text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 transition-colors"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCloneSource(tpl);
                                    setCloneNewName(`${tpl.name}-copy`);
                                  }}
                                  title="کپی (Clone) الگو"
                                  className="p-2 rounded-lg text-slate-600 hover:text-sky-700 hover:bg-sky-50 transition-colors"
                                >
                                  <Copy className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(tpl)}
                                  title="حذف الگو"
                                  className="p-2 rounded-lg text-slate-600 hover:text-red-700 hover:bg-red-50 transition-colors"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Kavenegar Pagination */}
              {templateMeta.totalPages > 1 && (
                <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 bg-slate-50 text-xs text-slate-600">
                  <div className="tabular-nums">
                    صفحه <strong>{formatPersianNumber(templateMeta.currentPage)}</strong> از{' '}
                    <strong>{formatPersianNumber(templateMeta.totalPages)}</strong>
                  </div>
                  <div className="flex items-center gap-2">
                    <AdminButton
                      variant="outline"
                      size="sm"
                      disabled={templateMeta.currentPage <= 1}
                      onClick={() => setTemplatesPage((p) => Math.max(1, p - 1))}
                      icon={<ChevronRight className="w-4 h-4" />}
                    >
                      قبلی
                    </AdminButton>
                    <AdminButton
                      variant="outline"
                      size="sm"
                      disabled={templateMeta.currentPage >= templateMeta.totalPages}
                      onClick={() => setTemplatesPage((p) => p + 1)}
                    >
                      <span>بعدی</span>
                      <ChevronLeft className="w-4 h-4" />
                    </AdminButton>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Account Config */}
      {activeTab === 'config' && (
        <form
          onSubmit={handleSaveConfig}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-6 max-w-3xl"
        >
          <div className="space-y-1 border-b border-slate-200 pb-4">
            <h2 className="text-base font-bold text-slate-900">پیکربندی حساب وب‌سرویس کاوه‌نگار</h2>
            <p className="text-xs text-slate-500">
              تغییرات این بخش مستقیماً روی تنظیمات حساب کاوه‌نگار شما اعمال می‌شوند.
            </p>
          </div>

          {/* Debug Mode */}
          <div
            className={`rounded-xl border p-4 space-y-3 ${
              cfgDebugmode === 'enabled'
                ? 'border-red-300 bg-red-50/70'
                : 'border-slate-200 bg-slate-50/60'
            }`}
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <span>حالت آزمایشی (Debug Mode)</span>
                  {cfgDebugmode === 'enabled' && (
                    <span className="text-[11px] font-bold text-red-700 bg-red-100 px-2 py-0.5 rounded">
                      فعال — ارسال واقعی متوقف است
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  با فعال کردن این حالت، درخواست‌های وب‌سرویس شبیه‌سازی می‌شوند و هیچ پیامکی به شماره کاربران ارسال نمی‌شود.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={cfgDebugmode === 'enabled'}
                disabled={!canManage}
                onClick={() =>
                  setCfgDebugmode((prev) => (prev === 'enabled' ? 'disabled' : 'enabled'))
                }
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                  cfgDebugmode === 'enabled' ? 'bg-red-600' : 'bg-slate-300'
                } disabled:opacity-60`}
              >
                <span
                  className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow transition ${
                    cfgDebugmode === 'enabled' ? '-translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* API Logs Mode */}
          <div className="space-y-2">
            <label className="block text-sm font-bold text-slate-900">
              ثبت گزارش‌های وب‌سرویس (API Logs)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                {
                  value: 'justfaults' as const,
                  title: 'فقط خطاها (پیشنهادی)',
                  desc: 'تنها درخواست‌های ناموفق در پنل کاوه‌نگار ثبت می‌شوند.',
                },
                {
                  value: 'enabled' as const,
                  title: 'ثبت همه درخواست‌ها',
                  desc: 'تمام درخواست‌های موفق و ناموفق API لاگ می‌شوند.',
                },
                {
                  value: 'disabled' as const,
                  title: 'غیرفعال',
                  desc: 'هیچ لاگی برای فراخوانی‌های API ذخیره نمی‌شود.',
                },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  disabled={!canManage}
                  onClick={() => setCfgApilogs(opt.value)}
                  className={`text-right p-3.5 rounded-xl border transition-all ${
                    cfgApilogs === opt.value
                      ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-900">{opt.title}</div>
                  <div className="text-[11px] text-slate-500 mt-1 leading-relaxed">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Default Sender & Min Credit Alarm */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label htmlFor="sms-default-sender" className="block text-sm font-bold text-slate-900">
                شماره خط پیش‌فرض (Default Sender)
              </label>
              <input
                id="sms-default-sender"
                type="text"
                dir="ltr"
                disabled={!canManage}
                value={cfgDefaultSender}
                onChange={(e) => setCfgDefaultSender(e.target.value)}
                placeholder="مثلاً 2000500666"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-100"
              />
              <p className="text-[11px] text-slate-500">
                شماره خط ارسال‌کننده پیش‌فرض در حساب کاوه‌نگار.
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sms-min-alarm" className="block text-sm font-bold text-slate-900">
                حد هشدار کاهش اعتبار (تومان)
              </label>
              <input
                id="sms-min-alarm"
                type="number"
                min={0}
                step={1000}
                dir="ltr"
                disabled={!canManage}
                value={cfgMinCreditAlarmToman}
                onChange={(e) => setCfgMinCreditAlarmToman(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-100"
              />
              <p className="text-[11px] text-emerald-700 font-medium tabular-nums">
                معادل ارسال به کاوه‌نگار:{' '}
                <strong>{formatPersianNumber((cfgMinCreditAlarmToman || 0) * 10)} ریال</strong>
              </p>
            </div>
          </div>

          {/* Resend Failed */}
          <div className="flex items-center justify-between gap-4 p-4 rounded-xl border border-slate-200 bg-slate-50/60">
            <div>
              <div className="text-sm font-bold text-slate-900">
                ارسال مجدد خودکار پیامک‌های ناموفق (Resend Failed)
              </div>
              <p className="text-xs text-slate-500 mt-1">
                در صورت بروز خطای موقت مخابراتی، کاوه‌نگار ارسال پیامک را مجدداً تلاش کند.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={cfgResendFailed === 'enabled'}
              disabled={!canManage}
              onClick={() =>
                setCfgResendFailed((prev) => (prev === 'enabled' ? 'disabled' : 'enabled'))
              }
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                cfgResendFailed === 'enabled' ? 'bg-emerald-600' : 'bg-slate-300'
              } disabled:opacity-60`}
            >
              <span
                className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow transition ${
                  cfgResendFailed === 'enabled' ? '-translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {canManage && (
            <div className="pt-2 flex items-center justify-end gap-3">
              <AdminButton
                type="submit"
                variant="primary"
                isLoading={savingConfig}
                icon={<Save className="w-4 h-4" />}
              >
                ذخیره تنظیمات کاوه‌نگار
              </AdminButton>
            </div>
          )}
        </form>
      )}

      {/* VIEW TEMPLATE DETAILS MODAL */}
      <AdminModal
        open={!!viewTemplate}
        onClose={() => setViewTemplate(null)}
        title={viewTemplate ? `جزئیات الگو: ${viewTemplate.name}` : 'جزئیات الگو'}
        maxWidthClass="max-w-xl"
        footer={
          <AdminButton variant="outline" onClick={() => setViewTemplate(null)}>
            بستن
          </AdminButton>
        }
      >
        {viewTemplate && (
          <div className="space-y-4 text-sm">
            {viewLoading && (
              <div className="text-xs text-slate-500">در حال بارگذاری آخرین جزئیات از کاوه‌نگار...</div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="font-mono font-bold text-slate-900" dir="ltr">
                {viewTemplate.name} <span className="text-slate-400 font-normal">(#{viewTemplate.id})</span>
              </div>
              <ApprovalStatusBadge
                status={viewTemplate.approvalStatus}
                rawStatus={viewTemplate.rawApprovalStatus}
              />
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-500">متن پیامک (SMS Message)</div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-800 whitespace-pre-wrap leading-relaxed text-xs">
                <HighlightedSmsMessage text={viewTemplate.smsMessage} />
              </div>
            </div>

            {viewTemplate.callMessage && (
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
                  <PhoneCall className="w-3.5 h-3.5 text-sky-600" />
                  <span>متن تماس صوتی (Call Message)</span>
                </div>
                <div className="p-3 rounded-lg bg-sky-50/40 border border-sky-200 text-slate-800 whitespace-pre-wrap leading-relaxed text-xs">
                  <HighlightedSmsMessage text={viewTemplate.callMessage} />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs pt-2">
              <div className="p-3 rounded-lg border border-slate-200">
                <div className="text-slate-400">خط اصلی</div>
                <div className="font-mono font-semibold text-slate-800 mt-1" dir="ltr">
                  {viewTemplate.primaryLineNumber || 'پیش‌فرض حساب'}
                </div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200">
                <div className="text-slate-400">خط جایگزین</div>
                <div className="font-mono font-semibold text-slate-800 mt-1" dir="ltr">
                  {viewTemplate.secondaryLineNumber || '—'}
                </div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200">
                <div className="text-slate-400">زمان سوییچ (switchTTL)</div>
                <div className="font-semibold text-slate-800 mt-1 tabular-nums">
                  {viewTemplate.switchTTL ? `${formatPersianNumber(viewTemplate.switchTTL)} دقیقه` : '—'}
                </div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200">
                <div className="text-slate-400">اولویت ارسال</div>
                <div className="font-semibold text-slate-800 mt-1">
                  {formatSendPriorityLabel(viewTemplate.sendPriority, viewTemplate.sendMethod)}
                </div>
              </div>
              {(viewTemplate.sourceName || viewTemplate.sourceUrl) && (
                <div className="col-span-2 p-3 rounded-lg border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-slate-400">سرویس / دامنه ثبت‌شده</div>
                    <div className="font-semibold text-slate-800 mt-0.5">
                      {viewTemplate.sourceName || '—'}
                    </div>
                  </div>
                  {viewTemplate.sourceUrl && (
                    <div className="font-mono text-slate-600 text-[11px]" dir="ltr">
                      {viewTemplate.sourceUrl}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </AdminModal>

      {/* CREATE / EDIT TEMPLATE MODAL */}
      <AdminModal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingTemplateId !== null ? `ویرایش الگوی #${editingTemplateId}` : 'ساخت الگوی اعتبارسنجی جدید'}
        description="نام الگو فقط حروف انگلیسی، عدد و خط تیره (-) باشد و متن پیامک شامل %token باشد."
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <AdminButton variant="outline" onClick={() => setEditorOpen(false)} disabled={savingTemplate}>
              انصراف
            </AdminButton>
            <AdminButton
              variant="primary"
              isLoading={savingTemplate}
              disabled={!formValidation.isValid}
              onClick={handleSaveTemplate}
              icon={<Save className="w-4 h-4" />}
            >
              {editingTemplateId !== null ? 'ذخیره تغییرات الگو' : 'ثبت الگو در کاوه‌نگار'}
            </AdminButton>
          </>
        }
      >
        <form onSubmit={handleSaveTemplate} className="space-y-4">
          {hydratingEdit && (
            <div className="rounded-lg bg-sky-50 border border-sky-200 px-3 py-2 text-xs text-sky-800">
              در حال دریافت آخرین جزئیات کامل الگو از کاوه‌نگار...
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-800">
                نام الگو (Template Name) *
              </label>
              <input
                type="text"
                dir="ltr"
                value={formState.name}
                onChange={(e) => setFormState((p) => ({ ...p, name: e.target.value }))}
                placeholder="techa-otp-login"
                className={`w-full px-3 py-2 text-sm font-mono rounded-lg border focus:outline-none focus:ring-2 ${
                  formValidation.errors.name
                    ? 'border-red-400 focus:ring-red-500'
                    : 'border-slate-300 focus:ring-emerald-600'
                }`}
              />
              {formValidation.errors.name && (
                <p className="text-[11px] text-red-600">{formValidation.errors.name}</p>
              )}
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-800">نوع منبع (Source Type)</label>
              <select
                value={formState.sourceType}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, sourceType: Number(e.target.value) === 1 ? 1 : 0 }))
                }
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value={0}>وب‌سایت (۰)</option>
                <option value={1}>اپلیکیشن موبایل (۱)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-800">نام برند / سرویس *</label>
              <input
                type="text"
                value={formState.sourceName}
                onChange={(e) => setFormState((p) => ({ ...p, sourceName: e.target.value }))}
                placeholder="تکا"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-800">دامنه وب‌سایت / اپ *</label>
              <input
                type="text"
                dir="ltr"
                value={formState.sourceUrl}
                onChange={(e) => setFormState((p) => ({ ...p, sourceUrl: e.target.value }))}
                placeholder="https://techa.ir"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-800">روش ارسال اصلی</label>
              <select
                value={formState.sendMethod}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, sendMethod: Number(e.target.value) === 2 ? 2 : 1 }))
                }
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value={1}>پیامک (SMS - ۱)</option>
                <option value={2}>تماس صوتی (Voice - ۲)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-800">روش جایگزین (Fallback)</label>
              <select
                value={formState.fallBackMethod}
                onChange={(e) =>
                  setFormState((p) => ({
                    ...p,
                    fallBackMethod: Number(e.target.value) as 0 | 1 | 2 | 3,
                  }))
                }
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value={3}>غیرفعال (۳)</option>
                <option value={0}>پیش‌فرض سیستم (۰)</option>
                <option value={1}>پیامک جایگزین (۱)</option>
                <option value={2}>تماس صوتی جایگزین (۲)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-800">خط اصلی (اختیاری)</label>
              <input
                type="text"
                dir="ltr"
                value={formState.primaryLineNumber}
                onChange={(e) => setFormState((p) => ({ ...p, primaryLineNumber: e.target.value }))}
                placeholder="مثلاً 2000500666"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            {formState.fallBackMethod !== 3 ? (
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-800">
                  مهلت تغییر به جایگزین (switchTTL: ۱ تا ۵) *
                </label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  dir="ltr"
                  value={formState.switchTTL}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, switchTTL: Number(e.target.value) || 1 }))
                  }
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                {formValidation.errors.switchTTL && (
                  <p className="text-[11px] text-red-600">{formValidation.errors.switchTTL}</p>
                )}
              </div>
            ) : (
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-800">خط جایگزین (اختیاری)</label>
                <input
                  type="text"
                  dir="ltr"
                  value={formState.secondaryLineNumber}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, secondaryLineNumber: e.target.value }))
                  }
                  placeholder="اختیاری"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            )}
          </div>

          {/* SMS Text Message + Quick Token Insertion Chips */}
          <div className="space-y-2 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-800">
                متن پیامک (textMessage) {formValidation.usesSms ? '*' : '(اختیاری)'}
              </label>
              <div className="flex flex-wrap items-center gap-1.5" dir="ltr">
                {SMS_TOKENS.map((tok) => (
                  <button
                    key={tok}
                    type="button"
                    onClick={() => insertTokenIntoField('textMessage', tok)}
                    className="px-2 py-1 text-[11px] font-mono font-bold rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 transition-colors"
                  >
                    + {tok}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              ref={smsTextareaRef}
              rows={3}
              value={formState.textMessage}
              onChange={(e) => setFormState((p) => ({ ...p, textMessage: e.target.value }))}
              placeholder="کد تایید شما در پلتفرم تکا: %token"
              className={`w-full px-3 py-2 text-sm rounded-lg border focus:outline-none focus:ring-2 leading-relaxed ${
                formValidation.errors.textMessage
                  ? 'border-red-400 focus:ring-red-500'
                  : 'border-slate-300 focus:ring-emerald-600'
              }`}
            />
            {formValidation.errors.textMessage && (
              <p className="text-[11px] text-red-600 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{formValidation.errors.textMessage}</span>
              </p>
            )}
          </div>

          {/* Voice Message + Quick Token Insertion Chips */}
          {(formValidation.usesVoice || formState.voiceMessage.length > 0) && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-800">
                  متن تماس صوتی (voiceMessage) {formValidation.usesVoice ? '*' : '(اختیاری)'}
                </label>
                <div className="flex flex-wrap items-center gap-1.5" dir="ltr">
                  {VOICE_TOKENS.map((tok) => (
                    <button
                      key={tok}
                      type="button"
                      onClick={() => insertTokenIntoField('voiceMessage', tok)}
                      className="px-2 py-1 text-[11px] font-mono font-bold rounded-md bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100 transition-colors"
                    >
                      + {tok}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                ref={voiceTextareaRef}
                rows={3}
                value={formState.voiceMessage}
                onChange={(e) => setFormState((p) => ({ ...p, voiceMessage: e.target.value }))}
                placeholder="کد تایید شما عدد %token می‌باشد."
                className={`w-full px-3 py-2 text-sm rounded-lg border focus:outline-none focus:ring-2 leading-relaxed ${
                  formValidation.errors.voiceMessage
                    ? 'border-red-400 focus:ring-red-500'
                    : 'border-slate-300 focus:ring-emerald-600'
                }`}
              />
              {formValidation.errors.voiceMessage && (
                <p className="text-[11px] text-red-600 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{formValidation.errors.voiceMessage}</span>
                </p>
              )}
            </div>
          )}
        </form>
      </AdminModal>

      {/* CLONE TEMPLATE MODAL */}
      <AdminModal
        open={!!cloneSource}
        onClose={() => {
          setCloneSource(null);
          setCloneNewName('');
        }}
        title="کپی (Clone) الگوی اعتبارسنجی"
        description={
          cloneSource
            ? `ساخت یک نسخه جدید بر اساس الگوی «${cloneSource.name}» (#${cloneSource.id})`
            : undefined
        }
        maxWidthClass="max-w-md"
        footer={
          <>
            <AdminButton
              variant="outline"
              onClick={() => {
                setCloneSource(null);
                setCloneNewName('');
              }}
              disabled={cloning}
            >
              انصراف
            </AdminButton>
            <AdminButton
              variant="primary"
              isLoading={cloning}
              disabled={!!cloneNameError}
              onClick={handleCloneSubmit}
              icon={<Copy className="w-4 h-4" />}
            >
              ساخت کپی الگو
            </AdminButton>
          </>
        }
      >
        <form onSubmit={handleCloneSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <label htmlFor="clone-template-name" className="block text-xs font-bold text-slate-800">
              نام الگوی جدید (انگلیسی بدون فاصله)
            </label>
            <input
              id="clone-template-name"
              type="text"
              dir="ltr"
              value={cloneNewName}
              onChange={(e) => setCloneNewName(e.target.value)}
              placeholder="techa-otp-v2"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            {cloneNameError && <p className="text-[11px] text-red-600">{cloneNameError}</p>}
          </div>
        </form>
      </AdminModal>

      {/* DELETE CONFIRM MODAL */}
      <AdminConfirmModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteTemplate}
        variant="danger"
        isLoading={deleting}
        title="حذف الگوی اعتبارسنجی"
        confirmLabel="حذف دائمی الگو"
        message={
          deleteTarget
            ? `آیا از حذف الگوی «${deleteTarget.name}» (#${deleteTarget.id}) از حساب کاوه‌نگار اطمینان دارید؟ در صورت استفاده شدن این الگو در فرآیند ورود OTP، ارسال کد متوقف خواهد شد.`
            : ''
        }
      />
    </div>
  );
}

export default function AdminSmsPage() {
  return (
    <AdminGuard requiredPermission="sms:read">
      <AdminSmsContent />
    </AdminGuard>
  );
}
