'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Check,
  Code2,
  Copy,
  Maximize2,
  Minimize2,
  Sparkles,
  WrapText,
} from 'lucide-react';
import { formatSandboxCode } from '../../docs/content/sandbox-formatter';

const AdminCodeEditorPane = dynamic(() => import('./AdminCodeEditorPane'), {
  ssr: false,
  loading: () => (
    <div className="h-full w-full bg-[#0d131a] p-4 font-mono text-xs text-slate-400 flex items-center justify-center">
      در حال بارگذاری ویرایشگر کد...
    </div>
  ),
});

export interface AdminCodeEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  language?: string;
  fileName?: string;
  placeholder?: string;
  readOnly?: boolean;
  disabled?: boolean;
  heightClass?: string;
  expandedHeightClass?: string;
  statusMeta?: string;
  className?: string;
}

const FORMATTABLE_EXTS = new Set(['html', 'htm', 'css', 'js', 'jsx', 'ts', 'tsx', 'json']);

function resolveFormatFilePath(language?: string, fileName?: string): string | null {
  if (fileName && fileName.includes('.')) {
    const ext = fileName.split('.').pop()?.toLowerCase() || '';
    if (FORMATTABLE_EXTS.has(ext)) return fileName;
  }
  const lang = (language || '').trim().toLowerCase();
  if (lang === 'html' || lang === 'htm') return 'index.html';
  if (lang === 'css') return 'styles.css';
  if (lang === 'javascript' || lang === 'js' || lang === 'jsx') return 'script.jsx';
  if (lang === 'typescript' || lang === 'ts' || lang === 'tsx') return 'script.tsx';
  if (lang === 'json') return 'data.json';
  return null;
}

export function AdminCodeEditor({
  value,
  onChange,
  language = 'javascript',
  fileName,
  placeholder,
  readOnly = false,
  disabled = false,
  heightClass = 'h-[280px]',
  expandedHeightClass = 'h-[480px]',
  statusMeta,
  className = '',
}: AdminCodeEditorProps) {
  const [mounted, setMounted] = useState(false);
  const [wordWrap, setWordWrap] = useState(false);
  const [fontSize, setFontSize] = useState(13);
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [formatting, setFormatting] = useState(false);
  const [formatNotice, setFormatNotice] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isReadOnly = readOnly || disabled;
  const formatPath = useMemo(() => resolveFormatFilePath(language, fileName), [language, fileName]);
  const lineCount = useMemo(() => Math.max(1, (value || '').split('\n').length), [value]);

  const handleCopy = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(value || '');
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };

  const handleFormat = useCallback(async () => {
    if (isReadOnly || formatting || !formatPath || !value.trim()) return;
    setFormatting(true);
    setFormatNotice(null);
    try {
      const res = await formatSandboxCode(value, formatPath);
      if (res.ok && res.formatted !== value) {
        onChange(res.formatted);
        setFormatNotice('مرتب شد');
        setTimeout(() => setFormatNotice(null), 2000);
      } else if (!res.ok) {
        setFormatNotice(res.errorMessage || 'خطا در ساختار کد');
        setTimeout(() => setFormatNotice(null), 3000);
      } else {
        setFormatNotice('کد مرتب است');
        setTimeout(() => setFormatNotice(null), 1600);
      }
    } catch {
      setFormatNotice('خطا در فرمت کد');
      setTimeout(() => setFormatNotice(null), 2600);
    } finally {
      setFormatting(false);
    }
  }, [formatPath, formatting, isReadOnly, onChange, value]);

  const badgeLabel = fileName || language || 'code';

  return (
    <div
      className={`rounded-xl overflow-hidden border border-slate-800 bg-[#0d131a] shadow-sm text-left ${className}`}
      dir="ltr"
    >
      {/* Compact IDE Toolbar */}
      <div className="px-3 py-1.5 bg-[#131b24] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
        <div className="flex items-center gap-2 min-w-0">
          <Code2 className="w-3.5 h-3.5 text-[#7AE36A] shrink-0" />
          <span className="font-mono font-semibold text-slate-200 truncate">{badgeLabel}</span>
          {isReadOnly && (
            <span className="text-[10px] font-sans text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded">
              فقط‌خواندنی
            </span>
          )}
          {formatNotice && (
            <span className="text-[10px] font-sans text-[#7AE36A]">{formatNotice}</span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {formatPath && !isReadOnly && (
            <button
              type="button"
              onClick={() => void handleFormat()}
              disabled={formatting || !value.trim()}
              title="مرتب‌سازی و زیباسازی خودکار کد (Ctrl+S)"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800/80 hover:bg-slate-800 text-slate-200 hover:text-[#7AE36A] border border-slate-700/80 disabled:opacity-45 transition-colors font-sans text-[11px]"
            >
              <Sparkles className="w-3 h-3" />
              <span className="hidden sm:inline">{formatting ? '...' : 'مرتب‌سازی'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setWordWrap((v) => !v)}
            title="شکستن خطوط طولانی (Word Wrap)"
            className={`p-1.5 rounded-md border transition-colors ${
              wordWrap
                ? 'bg-emerald-500/15 border-emerald-500/40 text-[#7AE36A]'
                : 'border-slate-700/80 bg-slate-800/60 text-slate-400 hover:text-white'
            }`}
          >
            <WrapText className="w-3.5 h-3.5" />
          </button>

          <div className="hidden sm:inline-flex items-center rounded-md border border-slate-700/80 bg-[#0a0f15] text-[10px] font-mono text-slate-400">
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.max(11, s - 1))}
              title="کوچک‌تر کردن فونت"
              className="px-1.5 py-1 hover:text-white transition-colors"
            >
              A-
            </button>
            <span className="px-1 tabular-nums text-slate-500">{fontSize}</span>
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.min(18, s + 1))}
              title="بزرگ‌تر کردن فونت"
              className="px-1.5 py-1 hover:text-white transition-colors"
            >
              A+
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            title="کپی کد"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800/60 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700/80 transition-colors font-sans text-[11px]"
          >
            {copied ? (
              <Check className="w-3 h-3 text-[#7AE36A]" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
            <span className="hidden sm:inline">{copied ? 'کپی شد' : 'کپی'}</span>
          </button>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            title={expanded ? 'ارتفاع استاندارد' : 'بزرگ‌نمایی ارتفاع ویرایشگر'}
            className="p-1.5 rounded-md bg-slate-800/60 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700/80 transition-colors"
          >
            {expanded ? (
              <Minimize2 className="w-3.5 h-3.5 text-[#7AE36A]" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* CodeMirror Editor Body */}
      <div
        className={`w-full min-h-0 overflow-hidden transition-all ${
          expanded ? expandedHeightClass : heightClass
        }`}
      >
        {mounted ? (
          <AdminCodeEditorPane
            value={value}
            language={language}
            fileName={fileName}
            placeholder={placeholder}
            readOnly={isReadOnly}
            wordWrap={wordWrap}
            fontSize={fontSize}
            onChange={onChange}
            onFormat={formatPath ? () => void handleFormat() : undefined}
          />
        ) : (
          <pre className="h-full w-full overflow-auto techa-dark-scrollbar p-3.5 font-mono text-xs text-slate-200 m-0">
            <code>{value}</code>
          </pre>
        )}
      </div>

      {/* Micro Footer */}
      <div className="px-3 py-1 bg-[#090d12] border-t border-slate-800/80 flex items-center justify-between gap-2 text-[10px] font-mono text-slate-500">
        <span className="tabular-nums">
          {lineCount} lines · {(value || '').length} chars
        </span>
        <span>{statusMeta || (formatPath ? 'Ctrl+S format' : language)}</span>
      </div>
    </div>
  );
}
