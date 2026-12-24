'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Eye,
  Play,
  RotateCcw,
  Save,
  Terminal,
  Trash2,
} from 'lucide-react';
import type { InterviewSandboxCodeDto } from '@techa/shared';
import { QaCodeBlockView } from '../qa/QaSafeMarkdown';

interface ConsoleEntry {
  id: number;
  level: 'log' | 'warn' | 'error' | 'info';
  text: string;
}

interface InterviewSandboxProps {
  starterCode: InterviewSandboxCodeDto | null;
  initialDraftCode?: InterviewSandboxCodeDto | null;
  solutionCode?: InterviewSandboxCodeDto | null;
  canRevealSolution?: boolean;
  onSaveDraft?: (draft: InterviewSandboxCodeDto) => Promise<void> | void;
  compact?: boolean;
}

type EditorTab = 'js' | 'html' | 'css' | 'solution';

function escapeClosingScript(raw: string): string {
  return raw.replace(/<\/script/gi, '<\\/script');
}

function buildSandboxDocument(code: InterviewSandboxCodeDto, runId: number): string {
  const safeHtml = code.html || '';
  const safeCss = code.css || '';
  const safeJs = escapeClosingScript(code.js || '');

  const bridgeScript = `
(function () {
  var RUN_ID = ${Number(runId)};
  function serialize(val) {
    if (typeof val === 'string') return val;
    if (val === undefined) return 'undefined';
    if (val === null) return 'null';
    if (val instanceof Error) return (val.name || 'Error') + ': ' + val.message;
    try {
      return JSON.stringify(val, function (_k, v) {
        if (typeof v === 'function') return '[Function ' + (v.name || 'anonymous') + ']';
        if (v === undefined) return '[undefined]';
        return v;
      }, 2);
    } catch (_e) {
      return String(val);
    }
  }
  function send(level, args) {
    try {
      var parts = [];
      for (var i = 0; i < args.length; i++) {
        parts.push(serialize(args[i]));
      }
      window.parent.postMessage({
        source: 'techa-interview-sandbox',
        runId: RUN_ID,
        level: level,
        text: parts.join(' ')
      }, '*');
    } catch (_err) {}
  }
  ['log', 'info', 'warn', 'error'].forEach(function (level) {
    var orig = console[level];
    console[level] = function () {
      send(level, arguments);
      if (typeof orig === 'function') {
        try { orig.apply(console, arguments); } catch (_e) {}
      }
    };
  });
  window.addEventListener('error', function (ev) {
    send('error', [ev.message || 'Runtime Error']);
  });
  window.addEventListener('unhandledrejection', function (ev) {
    send('error', ['Unhandled Promise Rejection:', ev.reason]);
  });
})();
`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
  * { box-sizing: border-box; }
  body { margin: 12px; font-family: system-ui, -apple-system, sans-serif; color: #0f172a; background: #ffffff; }
  ${safeCss}
</style>
<script>${bridgeScript}<\/script>
</head>
<body>
${safeHtml}
<script>
try {
  ${safeJs}
} catch (err) {
  console.error(err);
}
<\/script>
</body>
</html>`;
}

export default function InterviewSandbox({
  starterCode,
  initialDraftCode = null,
  solutionCode = null,
  canRevealSolution = false,
  onSaveDraft,
  compact = false,
}: InterviewSandboxProps) {
  const baseCode: InterviewSandboxCodeDto = useMemo(
    () => ({
      html: starterCode?.html || '',
      css: starterCode?.css || '',
      js: starterCode?.js || '',
    }),
    [starterCode]
  );

  const [code, setCode] = useState<InterviewSandboxCodeDto>(() => ({
    html: initialDraftCode?.html ?? baseCode.html,
    css: initialDraftCode?.css ?? baseCode.css,
    js: initialDraftCode?.js ?? baseCode.js,
  }));
  const [activeTab, setActiveTab] = useState<EditorTab>('js');
  const [runId, setRunId] = useState<number>(1);
  const [srcDoc, setSrcDoc] = useState<string>(() => buildSandboxDocument(code, 1));
  const [consoleLogs, setConsoleLogs] = useState<ConsoleEntry[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const runIdRef = useRef<number>(1);
  const logSeqRef = useRef<number>(1);

  useEffect(() => {
    const nextCode: InterviewSandboxCodeDto = {
      html: initialDraftCode?.html ?? baseCode.html,
      css: initialDraftCode?.css ?? baseCode.css,
      js: initialDraftCode?.js ?? baseCode.js,
    };
    setCode(nextCode);
    const nextRun = runIdRef.current + 1;
    runIdRef.current = nextRun;
    setRunId(nextRun);
    setConsoleLogs([]);
    setSrcDoc(buildSandboxDocument(nextCode, nextRun));
  }, [baseCode, initialDraftCode]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data as {
        source?: unknown;
        runId?: unknown;
        level?: unknown;
        text?: unknown;
      } | null;
      if (!data || data.source !== 'techa-interview-sandbox') return;
      if (data.runId !== runIdRef.current) return;

      const rawLevel = typeof data.level === 'string' ? data.level : 'log';
      const level: ConsoleEntry['level'] =
        rawLevel === 'warn' || rawLevel === 'error' || rawLevel === 'info' ? rawLevel : 'log';
      const text = typeof data.text === 'string' ? data.text.slice(0, 4000) : '';
      if (!text) return;

      setConsoleLogs((prev) => {
        const entry: ConsoleEntry = {
          id: logSeqRef.current++,
          level,
          text,
        };
        const next = [...prev, entry];
        return next.length > 80 ? next.slice(next.length - 80) : next;
      });
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const handleRun = () => {
    const nextRun = runIdRef.current + 1;
    runIdRef.current = nextRun;
    setRunId(nextRun);
    setConsoleLogs([]);
    setSrcDoc(buildSandboxDocument(code, nextRun));
  };

  const handleReset = () => {
    setCode({ ...baseCode });
    const nextRun = runIdRef.current + 1;
    runIdRef.current = nextRun;
    setRunId(nextRun);
    setConsoleLogs([]);
    setSrcDoc(buildSandboxDocument(baseCode, nextRun));
  };

  const handleSave = async () => {
    if (!onSaveDraft) return;
    setSaving(true);
    try {
      await onSaveDraft(code);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 1800);
    } finally {
      setSaving(false);
    }
  };

  const hasSolution = Boolean(
    canRevealSolution &&
      solutionCode &&
      (solutionCode.js.trim() || solutionCode.html.trim() || solutionCode.css.trim())
  );

  const showPreview = Boolean(code.html.trim() || code.css.trim());

  const currentValue =
    activeTab === 'html' ? code.html : activeTab === 'css' ? code.css : code.js;

  const updateCurrentTab = (value: string) => {
    if (activeTab === 'html') {
      setCode((prev) => ({ ...prev, html: value }));
    } else if (activeTab === 'css') {
      setCode((prev) => ({ ...prev, css: value }));
    } else if (activeTab === 'js') {
      setCode((prev) => ({ ...prev, js: value }));
    }
  };

  return (
    <div className="rounded-2xl border border-slate-800 bg-[#0d131a] overflow-hidden shadow-lg">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2.5 bg-[#131b24] border-b border-slate-800">
        <div className="flex items-center gap-1 overflow-x-auto">
          {(['js', 'html', 'css'] as const).map((tab) => {
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold uppercase transition-colors shrink-0 ${
                  active
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                    : 'text-slate-300 hover:bg-white/5 border border-transparent'
                }`}
              >
                {tab}
              </button>
            );
          })}
          {hasSolution && (
            <button
              type="button"
              onClick={() => setActiveTab('solution')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors shrink-0 ${
                activeTab === 'solution'
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                  : 'text-sky-300/80 hover:bg-white/5 border border-transparent'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>مقایسه راه‌حل</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {onSaveDraft && (
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-200 transition-colors"
            >
              {savedNotice ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span>ذخیره شد</span>
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  <span>{saving ? 'در حال ذخیره...' : 'ذخیره پیش‌نویس'}</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-300 transition-colors"
            title="بازنشانی کد به حالت اولیه"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">بازنشانی</span>
          </button>
          <button
            type="button"
            onClick={handleRun}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold transition-colors"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>اجرا</span>
          </button>
        </div>
      </div>

      {/* Main Split Area */}
      <div className={`grid grid-cols-1 ${compact ? '' : 'lg:grid-cols-12'}`}>
        {/* Code Editor or Solution View */}
        <div className={compact ? 'border-b border-white/10' : 'lg:col-span-7 border-b lg:border-b-0 lg:border-l border-white/10'}>
          {activeTab === 'solution' && solutionCode ? (
            <div className="p-3 sm:p-4 space-y-3 max-h-[420px] overflow-auto bg-[#0d131a]">
              <div className="flex items-center justify-between text-xs text-sky-300 font-bold">
                <span className="inline-flex items-center gap-1.5">
                  <Code2 className="h-4 w-4" />
                  <span>راه‌حل مرجع مصاحبه</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCode({
                      html: solutionCode.html || '',
                      css: solutionCode.css || '',
                      js: solutionCode.js || '',
                    });
                    setActiveTab('js');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 text-[11px]"
                >
                  بارگذاری در ویرایشگر
                </button>
              </div>
              {solutionCode.js.trim() && (
                <QaCodeBlockView code={solutionCode.js} language="javascript" filename="solution.js" />
              )}
              {solutionCode.html.trim() && (
                <QaCodeBlockView code={solutionCode.html} language="html" filename="solution.html" />
              )}
              {solutionCode.css.trim() && (
                <QaCodeBlockView code={solutionCode.css} language="css" filename="solution.css" />
              )}
            </div>
          ) : (
            <textarea
              dir="ltr"
              spellCheck={false}
              aria-label={`ویرایشگر کد ${activeTab.toUpperCase()}`}
              value={currentValue}
              onChange={(e) => updateCurrentTab(e.target.value)}
              placeholder={
                activeTab === 'js'
                  ? '// Write your JavaScript solution here and press Run...'
                  : activeTab === 'html'
                    ? '<!-- Optional HTML markup -->'
                    : '/* Optional CSS styles */'
              }
              className={`w-full resize-none bg-[#0d131a] text-slate-100 font-mono text-xs sm:text-[13px] leading-6 p-4 focus:outline-none focus:ring-1 focus:ring-emerald-400/50 ${
                compact ? 'h-48' : 'h-72 lg:h-[360px]'
              }`}
            />
          )}
        </div>

        {/* Isolated Preview + Console Output */}
        <div className={`${compact ? '' : 'lg:col-span-5'} flex flex-col bg-[#0a0f15]`}>
          {showPreview && (
            <div className="border-b border-white/10">
              <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 bg-white/[0.03] border-b border-white/5 flex items-center justify-between">
                <span>پیش‌نمایش ایزوله</span>
                <span className="font-mono text-[10px] text-emerald-400/70">sandboxed</span>
              </div>
              <iframe
                ref={iframeRef}
                key={runId}
                title="پیش‌نمایش ایزوله کد مصاحبه"
                sandbox="allow-scripts"
                srcDoc={srcDoc}
                className="w-full h-36 bg-white"
              />
            </div>
          )}

          {!showPreview && (
            <iframe
              ref={iframeRef}
              key={runId}
              title="اجرای ایزوله کد جاوااسکریپت"
              sandbox="allow-scripts"
              srcDoc={srcDoc}
              className="hidden"
            />
          )}

          <div className="flex-1 flex flex-col min-h-[160px]">
            <div className="px-3 py-1.5 bg-white/[0.03] border-b border-white/5 flex items-center justify-between text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-slate-300 font-bold">
                <Terminal className="h-3.5 w-3.5 text-emerald-400" />
                <span>کنسول خروجی</span>
              </span>
              <button
                type="button"
                onClick={() => setConsoleLogs([])}
                className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-200 transition-colors"
              >
                <Trash2 className="h-3 w-3" />
                <span>پاک‌سازی</span>
              </button>
            </div>
            <div
              dir="ltr"
              className={`flex-1 overflow-auto p-3 font-mono text-xs space-y-1.5 ${
                compact ? 'max-h-40' : 'max-h-[260px]'
              }`}
            >
              {consoleLogs.length === 0 ? (
                <p className="text-slate-500 text-[11px]" dir="rtl">
                  برای مشاهده خروجی، دکمه «اجرا» را بزنید.
                </p>
              ) : (
                consoleLogs.map((entry) => (
                  <div
                    key={entry.id}
                    className={`rounded-md px-2.5 py-1.5 whitespace-pre-wrap break-words border ${
                      entry.level === 'error'
                        ? 'bg-rose-500/15 border-rose-500/30 text-rose-200'
                        : entry.level === 'warn'
                          ? 'bg-amber-500/15 border-amber-500/30 text-amber-200'
                          : entry.level === 'info'
                            ? 'bg-sky-500/15 border-sky-500/30 text-sky-200'
                            : 'bg-white/[0.04] border-white/5 text-emerald-100'
                    }`}
                  >
                    {entry.text}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
