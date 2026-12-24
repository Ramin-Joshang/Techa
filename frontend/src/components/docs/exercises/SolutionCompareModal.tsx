'use client';

import React, { useEffect, useState } from 'react';
import type { ExerciseCodeBundle, ExerciseSolutionDto } from '@techa/shared';
import { BookOpenCheck, Check, Copy, X } from 'lucide-react';
import ExerciseRichDescription from './ExerciseRichDescription';

type CodeTabKey = 'html' | 'css' | 'js';

const FILE_TABS: { key: CodeTabKey; label: string }[] = [
  { key: 'html', label: 'index.html' },
  { key: 'css', label: 'styles.css' },
  { key: 'js', label: 'script.js' },
];

interface SolutionCompareModalProps {
  isOpen: boolean;
  exerciseTitle: string;
  studentCode: ExerciseCodeBundle;
  solution: ExerciseSolutionDto;
  onClose: () => void;
}

export default function SolutionCompareModal({
  isOpen,
  exerciseTitle,
  studentCode,
  solution,
  onClose,
}: SolutionCompareModalProps) {
  const [activeFile, setActiveFile] = useState<CodeTabKey>('html');
  const [mobilePane, setMobilePane] = useState<'student' | 'solution'>('solution');
  const [copiedTarget, setCopiedTarget] = useState<'student' | 'solution' | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    // Automatically pick the first non-empty file in the standard solution
    const firstNonEmpty = FILE_TABS.find(
      (tab) => (solution.solutionCode?.[tab.key] || '').trim().length > 0
    );
    setActiveFile(firstNonEmpty ? firstNonEmpty.key : 'html');
  }, [isOpen, solution]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const studentContent = studentCode?.[activeFile] || '';
  const solutionContent = solution.solutionCode?.[activeFile] || '';

  const handleCopy = async (target: 'student' | 'solution', content: string) => {
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopiedTarget(target);
      window.setTimeout(() => setCopiedTarget(null), 1800);
    } catch {
      // Clipboard blocked in sandboxed iframe — fail quietly
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="مقایسه کد با راه‌حل استاندارد"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3 sm:p-6"
    >
      <div className="flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700">
              <BookOpenCheck className="h-[18px] w-[18px]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-950 truncate">
                مقایسه با راه‌حل استاندارد
              </h2>
              <p className="text-xs text-slate-500 truncate">{exerciseTitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* File Tabs */}
            <div
              role="tablist"
              aria-label="انتخاب فایل کد"
              className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1"
              dir="ltr"
            >
              {FILE_TABS.map((tab) => {
                const active = activeFile === tab.key;
                const hasSolutionCode = (solution.solutionCode?.[tab.key] || '').trim().length > 0;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveFile(tab.key)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-mono font-semibold transition-colors ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {hasSolutionCode && (
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          active ? 'bg-emerald-400' : 'bg-emerald-500'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="بستن مقایسه"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            >
              <X className="h-[18px] w-[18px]" />
            </button>
          </div>
        </header>

        {/* Mobile Pane Switcher */}
        <div className="flex lg:hidden border-b border-slate-200 bg-white px-4 py-2">
          <div className="grid w-full grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setMobilePane('student')}
              className={`rounded-lg py-1.5 text-xs font-bold transition-colors ${
                mobilePane === 'student'
                  ? 'bg-white text-slate-950 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              کد شما
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('solution')}
              className={`rounded-lg py-1.5 text-xs font-bold transition-colors ${
                mobilePane === 'solution'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              راه‌حل استاندارد
            </button>
          </div>
        </div>

        {/* Comparison Grid + Explanation */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Student Code Column */}
            <section
              className={`flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-[#0d131a] ${
                mobilePane === 'student' ? 'flex' : 'hidden lg:flex'
              }`}
            >
              <div className="flex items-center justify-between border-b border-slate-800 bg-[#0a0f15] px-4 py-2.5">
                <span className="text-xs font-bold text-slate-200">کد شما</span>
                <button
                  type="button"
                  onClick={() => void handleCopy('student', studentContent)}
                  disabled={!studentContent}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:bg-slate-800 disabled:opacity-40 transition-colors"
                >
                  {copiedTarget === 'student' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span>کپی شد</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>کپی</span>
                    </>
                  )}
                </button>
              </div>
              <pre
                dir="ltr"
                className="min-h-[260px] max-h-[420px] overflow-auto p-4 text-left font-mono text-xs leading-6 text-slate-200"
              >
                <code>{studentContent || '// کدی در این فایل نوشته نشده است'}</code>
              </pre>
            </section>

            {/* Standard Solution Column */}
            <section
              className={`flex flex-col overflow-hidden rounded-2xl border border-emerald-900/60 bg-[#0d131a] ${
                mobilePane === 'solution' ? 'flex' : 'hidden lg:flex'
              }`}
            >
              <div className="flex items-center justify-between border-b border-emerald-800/70 bg-emerald-950 px-4 py-2.5">
                <span className="text-xs font-bold text-emerald-300">راه‌حل استاندارد استاد</span>
                <button
                  type="button"
                  onClick={() => void handleCopy('solution', solutionContent)}
                  disabled={!solutionContent}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-800 bg-emerald-950/80 px-2.5 py-1 text-[11px] font-semibold text-emerald-100 hover:bg-emerald-900 disabled:opacity-40 transition-colors"
                >
                  {copiedTarget === 'solution' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-300" />
                      <span>کپی شد</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>کپی</span>
                    </>
                  )}
                </button>
              </div>
              <pre
                dir="ltr"
                className="min-h-[260px] max-h-[420px] overflow-auto p-4 text-left font-mono text-xs leading-6 text-emerald-50"
              >
                <code>{solutionContent || '// برای این فایل کد نمونه‌ای ثبت نشده است'}</code>
              </pre>
            </section>
          </div>

          {/* Solution Explanation */}
          {solution.solutionExplanation && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 sm:p-5">
              <h3 className="text-xs font-extrabold text-emerald-950 mb-2">
                توضیح تشریحی راه‌حل استاندارد
              </h3>
              <ExerciseRichDescription content={solution.solutionExplanation} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
