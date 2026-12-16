'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type {
  AdminCreateRoadmapDto,
  AdminPlacementTestDto,
  AdminRoadmapDto,
  RoadmapNodeStatusType,
} from '@techa/shared';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  ExternalLink,
  Layers,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AdminField,
  AdminInput,
  AdminSelect,
  AdminStringListInput,
  AdminTextarea,
} from '../ui/AdminFormFields';
import { AdminButton, AdminConfirmModal } from '../ui/AdminPrimitives';
import { useAdminToast } from '../ui/ToastProvider';
import { adminClient } from '../../../lib/admin/admin-client';
import type { AdminCourseDto } from '../../../lib/admin/admin-types';
import { formatPersianNumber } from '../../../lib/admin/admin-formatters';
import { adminPlacementClient, adminRoadmapsClient } from '../../../lib/roadmaps-placement-client';

interface EditableNode {
  nodeId: string;
  skillKey: string;
  title: string;
  description: string;
  statusType: RoadmapNodeStatusType;
  courseId: string;
  isOptional: boolean;
  estimatedHours: string;
  masteryThresholdPercent: string;
  outcomes: string[];
}

interface EditablePhase {
  phaseId: string;
  title: string;
  description: string;
  nodes: EditableNode[];
}

interface RoadmapBuilderEditorProps {
  initialRoadmap?: AdminRoadmapDto | null;
  canManage: boolean;
}

const ACCENT_PRESETS = [
  { hex: '#7AE36A', label: 'سبز تکا' },
  { hex: '#10B981', label: 'زمردی' },
  { hex: '#22D3EE', label: 'فیروزه‌ای' },
  { hex: '#38BDF8', label: 'آبی آسمانی' },
  { hex: '#F59E0B', label: 'کهربایی' },
];

function slugifyToken(raw: string, fallbackPrefix: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-_]+/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (cleaned.length >= 2) return cleaned.slice(0, 56);
  return `${fallbackPrefix}-${Math.random().toString(36).slice(2, 6)}`;
}

function createEmptyNode(index: number): EditableNode {
  const uid = Math.random().toString(36).slice(2, 6);
  return {
    nodeId: `node-${index + 1}-${uid}`,
    skillKey: `skill-${index + 1}-${uid}`,
    title: '',
    description: '',
    statusType: 'course',
    courseId: '',
    isOptional: false,
    estimatedHours: '6',
    masteryThresholdPercent: '70',
    outcomes: [],
  };
}

function createEmptyPhase(index: number): EditablePhase {
  const uid = Math.random().toString(36).slice(2, 6);
  return {
    phaseId: `phase-${index + 1}-${uid}`,
    title: `فاز ${formatPersianNumber(index + 1)}`,
    description: '',
    nodes: [createEmptyNode(0)],
  };
}

export default function RoadmapBuilderEditor({
  initialRoadmap = null,
  canManage,
}: RoadmapBuilderEditorProps) {
  const router = useRouter();
  const toast = useAdminToast();
  const isEditing = Boolean(initialRoadmap);

  // Core metadata
  const [title, setTitle] = useState(initialRoadmap?.title || '');
  const [slug, setSlug] = useState(initialRoadmap?.slug || '');
  const [subtitle, setSubtitle] = useState(initialRoadmap?.subtitle || '');
  const [description, setDescription] = useState(initialRoadmap?.description || '');
  const [icon, setIcon] = useState(initialRoadmap?.icon || 'compass');
  const [accentColor, setAccentColor] = useState(initialRoadmap?.accentColor || '#7AE36A');
  const [level, setLevel] = useState<'beginner' | 'intermediate' | 'advanced' | 'all'>(
    initialRoadmap?.level || 'all'
  );
  const [estimatedTotalHours, setEstimatedTotalHours] = useState(
    String(initialRoadmap?.estimatedTotalHours ?? 0)
  );
  const [targetOutcome, setTargetOutcome] = useState(initialRoadmap?.targetOutcome || '');
  const [placementTestId, setPlacementTestId] = useState(initialRoadmap?.placementTestId || '');
  const [order, setOrder] = useState(String(initialRoadmap?.order ?? 0));
  const [isPublished, setIsPublished] = useState(Boolean(initialRoadmap?.isPublished));

  // Phases & Nodes
  const [phases, setPhases] = useState<EditablePhase[]>(() => {
    if (initialRoadmap?.phases && initialRoadmap.phases.length > 0) {
      return [...initialRoadmap.phases]
        .sort((a, b) => a.order - b.order)
        .map((ph) => ({
          phaseId: ph.phaseId,
          title: ph.title,
          description: ph.description || '',
          nodes: [...ph.nodes]
            .sort((a, b) => a.order - b.order)
            .map((nd) => ({
              nodeId: nd.nodeId,
              skillKey: nd.skillKey,
              title: nd.title,
              description: nd.description || '',
              statusType: nd.statusType,
              courseId: nd.courseId || '',
              isOptional: Boolean(nd.isOptional),
              estimatedHours: String(nd.estimatedHours ?? 0),
              masteryThresholdPercent: String(nd.masteryThresholdPercent ?? 70),
              outcomes: [...(nd.outcomes || [])],
            })),
        }));
    }
    return [createEmptyPhase(0)];
  });

  // UI state
  const [collapsedPhases, setCollapsedPhases] = useState<Record<number, boolean>>({});
  const [courses, setCourses] = useState<AdminCourseDto[]>([]);
  const [placementTests, setPlacementTests] = useState<AdminPlacementTestDto[]>([]);
  const [saving, setSaving] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [deletePhaseTarget, setDeletePhaseTarget] = useState<number | null>(null);

  useEffect(() => {
    adminClient
      .listCourses({ limit: 100, sort: 'title', order: 'asc' })
      .then((res) => setCourses(res.items || []))
      .catch(() => {
        // Non-fatal
      });

    adminPlacementClient
      .listTests({ limit: 100 })
      .then((res) => setPlacementTests(res.items || []))
      .catch(() => {
        // Non-fatal
      });
  }, []);

  // Sync estimatedTotalHours helper
  const computedHoursSum = useMemo(() => {
    let sum = 0;
    for (const p of phases) {
      for (const n of p.nodes) {
        const hrs = Number(n.estimatedHours);
        if (Number.isFinite(hrs) && hrs > 0) sum += hrs;
      }
    }
    return Math.round(sum);
  }, [phases]);

  // Live uniqueness & integrity checks
  const liveIssues = useMemo(() => {
    const issues: string[] = [];
    const phaseIds = new Set<string>();
    const nodeIds = new Set<string>();
    const skillKeys = new Set<string>();

    phases.forEach((p, pIdx) => {
      const pId = p.phaseId.trim();
      if (!pId || !/^[a-zA-Z0-9_-]+$/.test(pId)) {
        issues.push(`شناسه فاز ${pIdx + 1} باید انگلیسی و بدون فاصله باشد.`);
      } else if (phaseIds.has(pId)) {
        issues.push(`شناسه فاز «${pId}» تکراری است.`);
      }
      phaseIds.add(pId);

      p.nodes.forEach((n, nIdx) => {
        const nId = n.nodeId.trim();
        const sk = n.skillKey.trim().toLowerCase();
        if (!nId || !/^[a-zA-Z0-9_-]+$/.test(nId)) {
          issues.push(`فاز ${pIdx + 1}، گره ${nIdx + 1}: شناسه گره (nodeId) معتبر نیست.`);
        } else if (nodeIds.has(nId)) {
          issues.push(`شناسه گره «${nId}» تکراری است.`);
        }
        nodeIds.add(nId);

        if (!sk || !/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/.test(sk)) {
          issues.push(`فاز ${pIdx + 1}، گره ${nIdx + 1}: کلید مهارت (skillKey) باید حروف کوچک انگلیسی باشد.`);
        } else if (skillKeys.has(sk)) {
          issues.push(`کلید مهارت «${sk}» در نقشه راه تکراری است.`);
        }
        skillKeys.add(sk);

        if (n.statusType === 'course' && !n.courseId) {
          issues.push(
            `فاز ${pIdx + 1}، گره «${n.title || nIdx + 1}»: برای گره‌های دوره، انتخاب دوره الزامی است.`
          );
        }
      });
    });

    return issues;
  }, [phases]);

  // Phase mutations
  const addPhase = () => {
    setPhases((prev) => [...prev, createEmptyPhase(prev.length)]);
  };

  const movePhase = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= phases.length) return;
    setPhases((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const updatePhaseField = (idx: number, field: 'phaseId' | 'title' | 'description', val: string) => {
    setPhases((prev) => prev.map((ph, i) => (i === idx ? { ...ph, [field]: val } : ph)));
  };

  const confirmDeletePhase = () => {
    if (deletePhaseTarget === null) return;
    setPhases((prev) => prev.filter((_, i) => i !== deletePhaseTarget));
    setDeletePhaseTarget(null);
  };

  // Node mutations
  const addNodeToPhase = (phaseIdx: number) => {
    setPhases((prev) =>
      prev.map((ph, i) =>
        i === phaseIdx ? { ...ph, nodes: [...ph.nodes, createEmptyNode(ph.nodes.length)] } : ph
      )
    );
  };

  const moveNode = (phaseIdx: number, nodeIdx: number, dir: -1 | 1) => {
    setPhases((prev) =>
      prev.map((ph, i) => {
        if (i !== phaseIdx) return ph;
        const nextIdx = nodeIdx + dir;
        if (nextIdx < 0 || nextIdx >= ph.nodes.length) return ph;
        const nodes = [...ph.nodes];
        const [item] = nodes.splice(nodeIdx, 1);
        nodes.splice(nextIdx, 0, item);
        return { ...ph, nodes };
      })
    );
  };

  const updateNode = (phaseIdx: number, nodeIdx: number, patch: Partial<EditableNode>) => {
    setPhases((prev) =>
      prev.map((ph, pI) =>
        pI === phaseIdx
          ? {
              ...ph,
              nodes: ph.nodes.map((nd, nI) => (nI === nodeIdx ? { ...nd, ...patch } : nd)),
            }
          : ph
      )
    );
  };

  const removeNode = (phaseIdx: number, nodeIdx: number) => {
    setPhases((prev) =>
      prev.map((ph, pI) =>
        pI === phaseIdx ? { ...ph, nodes: ph.nodes.filter((_, nI) => nI !== nodeIdx) } : ph
      )
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || saving) return;

    setValidationError(null);
    const trimmedTitle = title.trim();
    const trimmedSlug = slug.trim().toLowerCase();

    if (trimmedTitle.length < 3) {
      setValidationError('عنوان نقشه راه باید حداقل ۳ کاراکتر باشد.');
      return;
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(trimmedSlug)) {
      setValidationError('اسلاگ باید فقط شامل حروف کوچک انگلیسی، عدد و خط تیره باشد (مثلاً frontend-engineer).');
      return;
    }
    if (liveIssues.length > 0) {
      setValidationError(liveIssues[0]);
      return;
    }

    const totalNodesCount = phases.reduce((acc, p) => acc + p.nodes.length, 0);
    if (phases.some((p) => p.title.trim().length < 2)) {
      setValidationError('عنوان تمام فازها باید حداقل ۲ کاراکتر باشد.');
      return;
    }
    if (
      phases.some((p) =>
        p.nodes.some((n) => n.title.trim().length < 2)
      )
    ) {
      setValidationError('عنوان تمام گره‌های مهارت باید حداقل ۲ کاراکتر باشد.');
      return;
    }

    const payload: AdminCreateRoadmapDto = {
      slug: trimmedSlug,
      title: trimmedTitle,
      subtitle: subtitle.trim(),
      description: description.trim(),
      icon: icon.trim() || 'compass',
      accentColor: /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.test(accentColor.trim())
        ? accentColor.trim()
        : '#7AE36A',
      level,
      estimatedTotalHours: Math.max(0, Number(estimatedTotalHours) || computedHoursSum || 0),
      targetOutcome: targetOutcome.trim(),
      placementTestId: placementTestId || null,
      isPublished,
      order: Math.max(0, parseInt(order, 10) || 0),
      phases: phases.map((ph, pIdx) => ({
        phaseId: ph.phaseId.trim(),
        title: ph.title.trim(),
        description: ph.description.trim(),
        order: pIdx,
        nodes: ph.nodes.map((nd, nIdx) => ({
          nodeId: nd.nodeId.trim(),
          skillKey: nd.skillKey.trim().toLowerCase(),
          title: nd.title.trim(),
          description: nd.description.trim(),
          statusType: nd.statusType,
          courseId: nd.statusType === 'course' ? nd.courseId : null,
          isOptional: nd.isOptional,
          estimatedHours: Math.max(0, Number(nd.estimatedHours) || 0),
          masteryThresholdPercent: Math.min(
            100,
            Math.max(30, parseInt(nd.masteryThresholdPercent, 10) || 70)
          ),
          outcomes: nd.outcomes,
          order: nIdx,
        })),
      })),
    };

    setSaving(true);
    try {
      if (isEditing && initialRoadmap) {
        await adminRoadmapsClient.updateRoadmap(initialRoadmap.id, payload);
        toast.success(
          `نقشه راه «${trimmedTitle}» (${formatPersianNumber(totalNodesCount)} مهارت) ذخیره شد.`
        );
        router.refresh();
      } else {
        const created = await adminRoadmapsClient.createRoadmap(payload);
        toast.success(`نقشه راه «${created.title}» با موفقیت ایجاد شد.`);
        router.replace(`/admin/roadmaps/${created.id}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطا در ذخیره‌سازی نقشه راه.';
      setValidationError(msg);
      toast.error('ذخیره‌سازی ناموفق بود', msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 pb-12">
      {/* Top Action Bar */}
      <div className="rounded-xl border border-slate-200 bg-white px-5 py-4 flex flex-wrap items-center justify-between gap-3 sticky top-16 z-20 shadow-xs">
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 tabular-nums">
          <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
            <Layers className="w-4 h-4 text-emerald-700" />
            <span>{formatPersianNumber(phases.length)} فاز</span>
          </span>
          <span className="text-slate-300">·</span>
          <span className="font-bold text-slate-900">
            {formatPersianNumber(phases.reduce((acc, p) => acc + p.nodes.length, 0))} گره مهارت
          </span>
          <span className="text-slate-300">·</span>
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>جمع ساعات گره‌ها: {formatPersianNumber(computedHoursSum)} ساعت</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isEditing && initialRoadmap?.isPublished && (
            <Link
              href={`/roadmaps/${initialRoadmap.slug}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              <ExternalLink className="w-3.5 h-3.5 text-emerald-700" />
              <span>مشاهده در سایت</span>
            </Link>
          )}
          <AdminButton
            type="button"
            variant="outline"
            size="sm"
            onClick={() => router.push('/admin/roadmaps')}
          >
            بازگشت به لیست
          </AdminButton>
          {canManage && (
            <AdminButton
              type="submit"
              variant="primary"
              size="sm"
              isLoading={saving}
              icon={<Save className="w-4 h-4" />}
            >
              {isEditing ? 'ذخیره تغییرات نقشه راه' : 'ایجاد و ذخیره نقشه راه'}
            </AdminButton>
          )}
        </div>
      </div>

      {/* Validation Error Banner */}
      {(validationError || liveIssues.length > 0) && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3.5 space-y-1.5 text-xs text-rose-800">
          <div className="flex items-center gap-2 font-extrabold text-rose-900">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{validationError || 'موارد نیازمند بررسی پیش از ذخیره:'}</span>
          </div>
          {liveIssues.length > 0 && (
            <ul className="list-disc pr-5 space-y-0.5">
              {liveIssues.slice(0, 5).map((iss, idx) => (
                <li key={idx}>{iss}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Section 1: General Roadmap Settings */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-emerald-700" />
            <h2 className="text-base font-bold text-slate-900">مشخصات اصلی نقشه راه</h2>
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800">
            <input
              type="checkbox"
              checked={isPublished}
              disabled={!canManage}
              onChange={(e) => setIsPublished(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            <span>منتشرشده (نمایش برای کاربران)</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <AdminField label="عنوان نقشه راه" htmlFor="rm-title" required>
            <AdminInput
              id="rm-title"
              value={title}
              disabled={!canManage}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثلاً: مسیر حرفه‌ای توسعه‌دهنده فرانت‌اند"
              required
            />
          </AdminField>

          <AdminField
            label="اسلاگ یکتا (URL)"
            htmlFor="rm-slug"
            required
            hint="فقط حروف کوچک انگلیسی، عدد و خط تیره"
          >
            <div className="flex gap-1.5">
              <AdminInput
                id="rm-slug"
                dir="ltr"
                value={slug}
                disabled={!canManage}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="frontend-engineer"
                className="font-mono text-left"
                required
              />
              {!isEditing && (
                <AdminButton
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setSlug(slugifyToken(title, 'roadmap'))}
                  title="تولید خودکار اسلاگ"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                </AdminButton>
              )}
            </div>
          </AdminField>

          <AdminField label="سطح مخاطب" htmlFor="rm-level">
            <AdminSelect
              id="rm-level"
              value={level}
              disabled={!canManage}
              onChange={(e) =>
                setLevel(e.target.value as 'beginner' | 'intermediate' | 'advanced' | 'all')
              }
            >
              <option value="all">مقدماتی تا پیشرفته (جامع)</option>
              <option value="beginner">مقدماتی</option>
              <option value="intermediate">متوسط</option>
              <option value="advanced">پیشرفته</option>
            </AdminSelect>
          </AdminField>

          <AdminField label="زیرعنوان کوتاه" htmlFor="rm-subtitle">
            <AdminInput
              id="rm-subtitle"
              value={subtitle}
              disabled={!canManage}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="از HTML و CSS تا معماری React و Next.js"
            />
          </AdminField>

          <AdminField label="خروجی نهایی مسیر (Target Outcome)" htmlFor="rm-outcome">
            <AdminInput
              id="rm-outcome"
              value={targetOutcome}
              disabled={!canManage}
              onChange={(e) => setTargetOutcome(e.target.value)}
              placeholder="آمادگی ورود به بازار کار به عنوان Front-End Developer"
            />
          </AdminField>

          <AdminField label="آزمون تعیین سطح متصل" htmlFor="rm-placement">
            <AdminSelect
              id="rm-placement"
              value={placementTestId}
              disabled={!canManage}
              onChange={(e) => setPlacementTestId(e.target.value)}
            >
              <option value="">بدون آزمون متصل (انتخابی)</option>
              {placementTests.map((pt) => (
                <option key={pt.id} value={pt.id}>
                  {pt.title} ({pt.isPublished ? 'منتشرشده' : 'پیش‌نویس'})
                </option>
              ))}
            </AdminSelect>
          </AdminField>

          <AdminField label="رنگ تاکیدی نقشه راه" htmlFor="rm-color">
            <div className="flex items-center gap-2">
              <AdminInput
                id="rm-color"
                dir="ltr"
                value={accentColor}
                disabled={!canManage}
                onChange={(e) => setAccentColor(e.target.value)}
                className="font-mono text-left"
              />
              <div className="flex items-center gap-1 shrink-0">
                {ACCENT_PRESETS.map((preset) => (
                  <button
                    key={preset.hex}
                    type="button"
                    disabled={!canManage}
                    onClick={() => setAccentColor(preset.hex)}
                    title={preset.label}
                    className={`w-6 h-6 rounded-md border transition-transform ${
                      accentColor.toUpperCase() === preset.hex.toUpperCase()
                        ? 'scale-110 ring-2 ring-slate-900 border-white'
                        : 'border-slate-200'
                    }`}
                    style={{ backgroundColor: preset.hex }}
                  />
                ))}
              </div>
            </div>
          </AdminField>

          <AdminField
            label="مجموع تخمینی ساعت یادگیری"
            htmlFor="rm-hours"
            hint={`جمع خودکار گره‌ها: ${formatPersianNumber(computedHoursSum)} ساعت`}
          >
            <div className="flex gap-1.5">
              <AdminInput
                id="rm-hours"
                type="number"
                min={0}
                max={2000}
                dir="ltr"
                value={estimatedTotalHours}
                disabled={!canManage}
                onChange={(e) => setEstimatedTotalHours(e.target.value)}
              />
              <AdminButton
                type="button"
                variant="outline"
                size="sm"
                disabled={!canManage}
                onClick={() => setEstimatedTotalHours(String(computedHoursSum))}
              >
                همگام‌سازی
              </AdminButton>
            </div>
          </AdminField>

          <AdminField label="ترتیب نمایش (Order)" htmlFor="rm-order">
            <AdminInput
              id="rm-order"
              type="number"
              min={0}
              max={1000}
              dir="ltr"
              value={order}
              disabled={!canManage}
              onChange={(e) => setOrder(e.target.value)}
            />
          </AdminField>
        </div>

        <AdminField label="توضیحات کامل نقشه راه" htmlFor="rm-desc">
          <AdminTextarea
            id="rm-desc"
            rows={3}
            value={description}
            disabled={!canManage}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="توضیح اهداف، پیش‌نیازها و ساختار یادگیری این مسیر..."
          />
        </AdminField>
      </section>

      {/* Section 2: Visual Phases & Skill Nodes Builder */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              طراحی بصری فازها و گره‌های مهارت (Skill Nodes)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              کلید مهارت (skillKey) هر گره مستقیماً برای دسته‌بندی سوالات آزمون تعیین سطح استفاده
              می‌شود.
            </p>
          </div>
          {canManage && (
            <AdminButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={addPhase}
              icon={<Plus className="w-4 h-4" />}
            >
              افزودن فاز جدید
            </AdminButton>
          )}
        </div>

        {phases.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-3">
            <Layers className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">هنوز هیچ فازی اضافه نشده است</p>
            {canManage && (
              <AdminButton
                type="button"
                variant="outline"
                size="sm"
                onClick={addPhase}
                icon={<Plus className="w-4 h-4" />}
              >
                افزودن اولین فاز
              </AdminButton>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            {phases.map((phase, pIdx) => {
              const isCollapsed = Boolean(collapsedPhases[pIdx]);
              return (
                <div
                  key={`${phase.phaseId}-${pIdx}`}
                  className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs"
                >
                  {/* Phase Header */}
                  <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="h-7 w-7 rounded-lg bg-[#042A1B] text-[#7AE36A] text-xs font-black flex items-center justify-center tabular-nums shrink-0">
                        {formatPersianNumber(pIdx + 1)}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 truncate">
                          {phase.title || `فاز ${formatPersianNumber(pIdx + 1)}`}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono" dir="ltr">
                          {phase.phaseId} · {phase.nodes.length} nodes
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {canManage && (
                        <>
                          <button
                            type="button"
                            disabled={pIdx === 0}
                            onClick={() => movePhase(pIdx, -1)}
                            title="انتقال فاز به بالا"
                            className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={pIdx === phases.length - 1}
                            onClick={() => movePhase(pIdx, 1)}
                            title="انتقال فاز به پایین"
                            className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletePhaseTarget(pIdx)}
                            title="حذف فاز"
                            className="p-1.5 rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedPhases((prev) => ({ ...prev, [pIdx]: !prev[pIdx] }))
                        }
                        className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                        aria-label={isCollapsed ? 'باز کردن فاز' : 'بستن فاز'}
                      >
                        {isCollapsed ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronUp className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Phase Body */}
                  {!isCollapsed && (
                    <div className="p-4 sm:p-5 space-y-5">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <AdminField label="عنوان فاز" required>
                          <AdminInput
                            value={phase.title}
                            disabled={!canManage}
                            onChange={(e) => updatePhaseField(pIdx, 'title', e.target.value)}
                            placeholder="مثلاً: فاز اول — مبانی وب و جاوااسکریپت"
                            required
                          />
                        </AdminField>
                        <AdminField label="شناسه فاز (phaseId)" required>
                          <AdminInput
                            dir="ltr"
                            value={phase.phaseId}
                            disabled={!canManage}
                            onChange={(e) => updatePhaseField(pIdx, 'phaseId', e.target.value)}
                            className="font-mono text-left"
                            required
                          />
                        </AdminField>
                        <AdminField label="توضیح کوتاه فاز">
                          <AdminInput
                            value={phase.description}
                            disabled={!canManage}
                            onChange={(e) => updatePhaseField(pIdx, 'description', e.target.value)}
                            placeholder="هدف اصلی این فاز..."
                          />
                        </AdminField>
                      </div>

                      {/* Nodes List inside Phase */}
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-700">
                            گره‌های مهارت این فاز ({formatPersianNumber(phase.nodes.length)})
                          </span>
                          {canManage && (
                            <AdminButton
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => addNodeToPhase(pIdx)}
                              icon={<Plus className="w-3.5 h-3.5 text-emerald-700" />}
                            >
                              افزودن گره مهارت
                            </AdminButton>
                          )}
                        </div>

                        {phase.nodes.length === 0 ? (
                          <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                            این فاز هنوز گره مهارتی ندارد. روی «افزودن گره مهارت» کلیک کنید.
                          </div>
                        ) : (
                          <div className="space-y-4">
                            {phase.nodes.map((node, nIdx) => {
                              const linkedCourse = node.courseId
                                ? courses.find((c) => c.id === node.courseId)
                                : null;

                              return (
                                <div
                                  key={`${node.nodeId}-${nIdx}`}
                                  className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-4 space-y-4"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/70">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span className="h-6 w-6 rounded-md bg-white border border-slate-200 text-xs font-bold text-slate-700 flex items-center justify-center tabular-nums shrink-0">
                                        {formatPersianNumber(nIdx + 1)}
                                      </span>
                                      <span className="text-xs font-bold text-slate-900 truncate">
                                        {node.title || 'گره مهارت جدید'}
                                      </span>
                                      {node.statusType === 'coming_soon' ? (
                                        <span className="text-[11px] font-semibold text-amber-700">
                                          · به‌زودی
                                        </span>
                                      ) : linkedCourse ? (
                                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 truncate max-w-[200px]">
                                          <BookOpen className="w-3 h-3 shrink-0" />
                                          <span className="truncate">{linkedCourse.title}</span>
                                        </span>
                                      ) : null}
                                    </div>

                                    {canManage && (
                                      <div className="flex items-center gap-1 shrink-0">
                                        <button
                                          type="button"
                                          disabled={nIdx === 0}
                                          onClick={() => moveNode(pIdx, nIdx, -1)}
                                          className="p-1 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                                          title="بالا"
                                        >
                                          <ArrowUp className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={nIdx === phase.nodes.length - 1}
                                          onClick={() => moveNode(pIdx, nIdx, 1)}
                                          className="p-1 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                                          title="پایین"
                                        >
                                          <ArrowDown className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => removeNode(pIdx, nIdx)}
                                          className="p-1 rounded border border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
                                          title="حذف گره"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    )}
                                  </div>

                                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
                                    <AdminField label="عنوان مهارت / گره" required>
                                      <AdminInput
                                        value={node.title}
                                        disabled={!canManage}
                                        onChange={(e) =>
                                          updateNode(pIdx, nIdx, { title: e.target.value })
                                        }
                                        placeholder="مثلاً: جاوااسکریپت مدرن و ES6+"
                                        required
                                      />
                                    </AdminField>

                                    <AdminField
                                      label="کلید مهارت (skillKey)"
                                      required
                                      hint="همگام با بانک سوالات تعیین سطح"
                                    >
                                      <AdminInput
                                        dir="ltr"
                                        value={node.skillKey}
                                        disabled={!canManage}
                                        onChange={(e) =>
                                          updateNode(pIdx, nIdx, {
                                            skillKey: e.target.value.toLowerCase(),
                                          })
                                        }
                                        placeholder="javascript-core"
                                        className="font-mono text-left"
                                        required
                                      />
                                    </AdminField>

                                    <AdminField label="شناسه گره (nodeId)" required>
                                      <AdminInput
                                        dir="ltr"
                                        value={node.nodeId}
                                        disabled={!canManage}
                                        onChange={(e) =>
                                          updateNode(pIdx, nIdx, { nodeId: e.target.value })
                                        }
                                        className="font-mono text-left"
                                        required
                                      />
                                    </AdminField>

                                    <AdminField label="نوع گره">
                                      <AdminSelect
                                        value={node.statusType}
                                        disabled={!canManage}
                                        onChange={(e) =>
                                          updateNode(pIdx, nIdx, {
                                            statusType: e.target.value as RoadmapNodeStatusType,
                                            courseId:
                                              e.target.value === 'coming_soon' ? '' : node.courseId,
                                          })
                                        }
                                      >
                                        <option value="course">متصل به دوره واقعی تکا</option>
                                        <option value="coming_soon">به‌زودی (Coming Soon)</option>
                                      </AdminSelect>
                                    </AdminField>
                                  </div>

                                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5 items-end">
                                    {node.statusType === 'course' && (
                                      <div className="lg:col-span-2">
                                        <AdminField label="دوره مرتبط تکا" required>
                                          <AdminSelect
                                            value={node.courseId}
                                            disabled={!canManage}
                                            onChange={(e) =>
                                              updateNode(pIdx, nIdx, { courseId: e.target.value })
                                            }
                                            required
                                          >
                                            <option value="">انتخاب دوره...</option>
                                            {courses.map((c) => (
                                              <option key={c.id} value={c.id}>
                                                {c.title} ({c.status === 'published' ? 'منتشرشده' : 'پیش‌نویس'})
                                              </option>
                                            ))}
                                          </AdminSelect>
                                        </AdminField>
                                      </div>
                                    )}

                                    <AdminField label="ساعت تخمینی">
                                      <AdminInput
                                        type="number"
                                        min={0}
                                        max={500}
                                        dir="ltr"
                                        value={node.estimatedHours}
                                        disabled={!canManage}
                                        onChange={(e) =>
                                          updateNode(pIdx, nIdx, { estimatedHours: e.target.value })
                                        }
                                      />
                                    </AdminField>

                                    <AdminField label="حد نصاب تسلط (٪)">
                                      <AdminInput
                                        type="number"
                                        min={30}
                                        max={100}
                                        dir="ltr"
                                        value={node.masteryThresholdPercent}
                                        disabled={!canManage}
                                        onChange={(e) =>
                                          updateNode(pIdx, nIdx, {
                                            masteryThresholdPercent: e.target.value,
                                          })
                                        }
                                      />
                                    </AdminField>
                                  </div>

                                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                    <AdminField label="توضیح مهارت">
                                      <AdminTextarea
                                        rows={2}
                                        value={node.description}
                                        disabled={!canManage}
                                        onChange={(e) =>
                                          updateNode(pIdx, nIdx, { description: e.target.value })
                                        }
                                        placeholder="کاربرد این مهارت در مسیر شغلی..."
                                      />
                                    </AdminField>

                                    <AdminStringListInput
                                      label="خروجی‌ها و دستاوردهای مهارت (Outcomes)"
                                      values={node.outcomes}
                                      onChange={(next) => updateNode(pIdx, nIdx, { outcomes: next })}
                                      placeholder="مثلاً: تسلط بر Async/Await و مدیریت خطاها"
                                      maxItems={12}
                                    />
                                  </div>

                                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={node.isOptional}
                                      disabled={!canManage}
                                      onChange={(e) =>
                                        updateNode(pIdx, nIdx, { isOptional: e.target.checked })
                                      }
                                      className="h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                                    />
                                    <span>این گره اختیاری است (برای تکمیل مسیر اجباری نیست)</span>
                                  </label>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <AdminConfirmModal
        open={deletePhaseTarget !== null}
        onClose={() => setDeletePhaseTarget(null)}
        onConfirm={confirmDeletePhase}
        title="حذف فاز از نقشه راه"
        message={
          deletePhaseTarget !== null
            ? `آیا از حذف «${phases[deletePhaseTarget]?.title || 'این فاز'}» و تمام گره‌های داخل آن مطمئن هستید؟`
            : ''
        }
        confirmLabel="حذف فاز"
        variant="danger"
      />
    </form>
  );
}
