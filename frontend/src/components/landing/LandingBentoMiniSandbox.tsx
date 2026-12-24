'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Play, RotateCcw, Terminal } from 'lucide-react';

type SandboxPresetKey = 'card' | 'js';

interface SandboxPreset {
  key: SandboxPresetKey;
  label: string;
  mode: 'html' | 'js';
  code: string;
}

const PRESETS: SandboxPreset[] = [
  {
    key: 'card',
    label: 'انیمیشن کارت',
    mode: 'html',
    code: `<style>
  body {
    margin: 0;
    min-height: 100vh;
    display: grid;
    place-items: center;
    background: #f8fafc;
    font-family: system-ui, sans-serif;
  }
  .card {
    width: 230px;
    padding: 20px;
    border-radius: 18px;
    background: #ffffff;
    border: 1px solid #e2e8f0;
    box-shadow: 0 8px 24px -10px rgba(15, 23, 42, 0.14);
    color: #0f172a;
    transition: transform 260ms ease, box-shadow 260ms ease, border-color 260ms ease;
    cursor: pointer;
    text-align: center;
  }
  .card:hover {
    transform: translateY(-5px);
    border-color: #6366f1;
    box-shadow: 0 18px 36px -14px rgba(79, 70, 229, 0.28);
  }
  .badge {
    display: inline-block;
    padding: 4px 10px;
    border-radius: 99px;
    font-size: 10px;
    font-weight: 700;
    color: #4338ca;
    background: #eef2ff;
  }
  h3 { margin: 12px 0 6px; font-size: 16px; }
  p { margin: 0; font-size: 12px; color: #64748b; }
</style>
<div class="card">
  <span class="badge">TECHA LIVE</span>
  <h3>Interactive Card</h3>
  <p>Edit CSS & click Run!</p>
</div>`,
  },
  {
    key: 'js',
    label: 'تست JS',
    mode: 'js',
    code: `const scores = [78, 86, 94, 91];
const avg = scores.reduce((sum, s) => sum + s, 0) / scores.length;

console.log('Scores:', scores.join(', '));
console.log('Average Readiness:', avg.toFixed(1) + '%');
console.log(avg >= 85 ? 'Status: Job-Ready!' : 'Status: Keep Practicing');`,
  },
];

function escapeClosingScript(raw: string): string {
  return raw.replace(/<\/script/gi, '<\\/script');
}

function buildSandboxDocument(preset: SandboxPreset, code: string, runId: number): string {
  const safeCode = escapeClosingScript(code);
  const loggerScript = `<script>
    (function () {
      var runId = ${runId};
      function send(level, args) {
        try {
          var text = Array.prototype.map.call(args, function (item) {
            if (typeof item === 'string') return item;
            try { return JSON.stringify(item); } catch (e) { return String(item); }
          }).join(' ');
          parent.postMessage({ source: 'techa-landing-sandbox', runId: runId, level: level, message: text.slice(0, 240) }, '*');
        } catch (err) {}
      }
      var origLog = console.log;
      var origWarn = console.warn;
      var origErr = console.error;
      console.log = function () { send('log', arguments); origLog.apply(console, arguments); };
      console.warn = function () { send('warn', arguments); origWarn.apply(console, arguments); };
      console.error = function () { send('error', arguments); origErr.apply(console, arguments); };
      window.addEventListener('error', function (ev) {
        send('error', [ev && ev.message ? ev.message : 'Runtime error']);
      });
    })();
  <\\/script>`;

  if (preset.mode === 'html') {
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
${loggerScript.replace('<\\/script>', '</script>')}
</head>
<body>
${safeCode}
</body>
</html>`;
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  body {
    margin: 0;
    padding: 16px;
    background: #ffffff;
    color: #0f172a;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
    line-height: 1.65;
  }
  .hint { color: #64748b; margin-bottom: 8px; }
</style>
${loggerScript.replace('<\\/script>', '</script>')}
</head>
<body>
<div class="hint">// Console output mirrors below</div>
<div id="ok" style="color:#059669;font-weight:700;">Executed cleanly.</div>
<script>
try {
${safeCode}
} catch (err) {
  var ok = document.getElementById('ok');
  if (ok) { ok.textContent = 'Error detected.'; ok.style.color = '#e11d48'; }
  console.error(err && err.message ? err.message : String(err));
}
</script>
</body>
</html>`;
}

interface ConsoleEntry {
  id: number;
  level: 'log' | 'warn' | 'error';
  message: string;
}

export default function LandingBentoMiniSandbox() {
  const [presetKey, setPresetKey] = useState<SandboxPresetKey>('card');
  const [codes, setCodes] = useState<Record<SandboxPresetKey, string>>({
    card: PRESETS[0].code,
    js: PRESETS[1].code,
  });
  const [runId, setRunId] = useState(1);
  const [srcDoc, setSrcDoc] = useState(() => buildSandboxDocument(PRESETS[0], PRESETS[0].code, 1));
  const [logs, setLogs] = useState<ConsoleEntry[]>([]);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const activeRunIdRef = useRef<number>(1);
  const nextLogIdRef = useRef<number>(1);

  const activePreset = PRESETS.find((p) => p.key === presetKey) || PRESETS[0];
  const currentCode = codes[presetKey];

  const executeCode = useCallback((preset: SandboxPreset, codeValue: string) => {
    const nextRun = activeRunIdRef.current + 1;
    activeRunIdRef.current = nextRun;
    setRunId(nextRun);
    setLogs([]);
    setSrcDoc(buildSandboxDocument(preset, codeValue, nextRun));
  }, []);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) {
        return;
      }
      const data = event.data as
        | { source?: unknown; runId?: unknown; level?: unknown; message?: unknown }
        | null;
      if (!data || data.source !== 'techa-landing-sandbox') {
        return;
      }
      if (data.runId !== activeRunIdRef.current) {
        return;
      }
      const level =
        data.level === 'error' || data.level === 'warn' ? data.level : 'log';
      const message = typeof data.message === 'string' ? data.message.slice(0, 240) : '';
      if (!message) return;

      const entryId = nextLogIdRef.current++;
      setLogs((prev) => [...prev.slice(-19), { id: entryId, level, message }]);
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const handleTabChange = (nextKey: SandboxPresetKey) => {
    setPresetKey(nextKey);
    const targetPreset = PRESETS.find((p) => p.key === nextKey) || PRESETS[0];
    executeCode(targetPreset, codes[nextKey]);
  };

  const handleReset = () => {
    setCodes((prev) => ({ ...prev, [presetKey]: activePreset.code }));
    executeCode(activePreset, activePreset.code);
  };

  return (
    <div className="flex h-full flex-col gap-3">
      {/* Light Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="نمونه کدهای سندباکس" className="flex items-center gap-1.5">
          {PRESETS.map((preset) => {
            const isSelected = preset.key === presetKey;
            return (
              <button
                key={preset.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleTabChange(preset.key)}
                className={`rounded-xl px-3 py-1.5 text-[11px] font-bold transition-colors ${
                  isSelected
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleReset}
            aria-label="بازنشانی کد"
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">بازنشانی</span>
          </button>

          <button
            type="button"
            onClick={() => executeCode(activePreset, currentCode)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-[11px] font-bold text-white shadow-sm transition-colors hover:bg-indigo-700"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>اجرای کد</span>
          </button>
        </div>
      </div>

      {/* Split Playground: Dark-Slate IDE Code Pane + Bright White Live Preview */}
      <div className="grid flex-1 grid-cols-1 gap-3 md:grid-cols-2">
        {/* Realistic Dark-Slate IDE Pane (isolated to code editor only) */}
        <div className="flex min-h-[225px] flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-3 py-2 text-[10px] font-mono text-slate-400">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
            </div>
            <span dir="ltr">{activePreset.mode === 'html' ? 'preview.html' : 'main.js'}</span>
          </div>
          <textarea
            dir="ltr"
            spellCheck={false}
            aria-label="کد سندباکس زنده"
            value={currentCode}
            onChange={(e) =>
              setCodes((prev) => ({
                ...prev,
                [presetKey]: e.target.value,
              }))
            }
            className="min-h-[190px] flex-1 resize-none bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-100 outline-none focus:ring-1 focus:ring-inset focus:ring-indigo-400/60"
          />
        </div>

        {/* Bright White Live Preview */}
        <div className="flex min-h-[225px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200/80 bg-slate-50 px-3 py-2 text-[10px]">
            <span className="inline-flex items-center gap-1.5 font-bold text-slate-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              پیش‌نمایش زنده
            </span>
            <span dir="ltr" className="font-mono text-[9px] text-slate-400">
              sandbox=&quot;allow-scripts&quot;
            </span>
          </div>
          <iframe
            key={`${presetKey}-${runId}`}
            ref={iframeRef}
            title="پیش‌نمایش زنده کد"
            sandbox="allow-scripts"
            srcDoc={srcDoc}
            className="h-[165px] w-full flex-1 border-0 bg-white"
          />
          {logs.length > 0 && (
            <div
              dir="ltr"
              className="max-h-24 overflow-y-auto border-t border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[10px] leading-relaxed"
            >
              {logs.map((entry) => (
                <div
                  key={entry.id}
                  className={
                    entry.level === 'error'
                      ? 'text-rose-600'
                      : entry.level === 'warn'
                        ? 'text-amber-700'
                        : 'text-slate-700'
                  }
                >
                  <span className="mr-1.5 text-slate-400">
                    <Terminal className="inline h-2.5 w-2.5" />
                  </span>
                  {entry.message}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
