'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Check, Copy, FileCode2 } from 'lucide-react';
import CodeSyntaxHighlighter from '../docs/content/CodeSyntaxHighlighter';

interface QaCodeBlockViewProps {
  code: string;
  language?: string;
  filename?: string | null;
}

export function QaCodeBlockView({ code, language = 'plaintext', filename }: QaCodeBlockViewProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  return (
    <div className="my-3 rounded-xl overflow-hidden border border-slate-800 bg-[#0d131a]">
      <div className="flex items-center justify-between gap-2 px-3.5 py-2 bg-[#141c26] border-b border-slate-800/80 text-xs">
        <div className="flex items-center gap-2 min-w-0 text-slate-300 font-mono" dir="ltr">
          <FileCode2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <span className="truncate font-semibold">{filename || language || 'code'}</span>
          {filename && language && (
            <span className="text-[11px] text-slate-500 uppercase shrink-0">{language}</span>
          )}
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              <span>کپی شد</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>کپی کد</span>
            </>
          )}
        </button>
      </div>
      <CodeSyntaxHighlighter code={code} language={language} maxHeightClass="max-h-[420px] overflow-auto techa-dark-scrollbar" />
    </div>
  );
}

function isSafeLinkHref(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('//')) return false;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return false;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function renderInlineMarkdown(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Matches inline code, markdown links, bold, or italic strictly without injecting HTML
  const pattern = /(`[^`\n]+`|\[[^\]\n]+\]\([^)\s]+\)|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const key = `${keyPrefix}-${tokenIdx++}`;

    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          dir="ltr"
          className="px-1.5 py-0.5 mx-0.5 rounded-md bg-slate-100 text-emerald-900 border border-slate-200/80 font-mono text-[0.86em] break-all"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch && isSafeLinkHref(linkMatch[2])) {
        const label = linkMatch[1];
        const href = linkMatch[2].trim();
        if (href.startsWith('/')) {
          nodes.push(
            <Link
              key={key}
              href={href}
              className="text-emerald-700 hover:text-emerald-900 underline decoration-emerald-400/70 underline-offset-2 font-medium"
            >
              {label}
            </Link>
          );
        } else {
          nodes.push(
            <a
              key={key}
              href={href}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="text-emerald-700 hover:text-emerald-900 underline decoration-emerald-400/70 underline-offset-2 font-medium"
            >
              {label}
            </a>
          );
        }
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-bold text-slate-950">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else {
      nodes.push(token);
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function renderTextBlocks(rawText: string, baseKey: string): React.ReactNode[] {
  const blocks: React.ReactNode[] = [];
  const paragraphs = rawText.split(/\n{2,}/);

  paragraphs.forEach((para, pIdx) => {
    const trimmed = para.trim();
    if (!trimmed) return;
    const lines = trimmed.split('\n');
    const isUnordered = lines.every((l) => /^[-*]\s+/.test(l.trim()));
    const isOrdered = lines.every((l) => /^\d+[.)]\s+/.test(l.trim()));

    if (isUnordered) {
      blocks.push(
        <ul key={`${baseKey}-ul-${pIdx}`} className="my-2.5 pr-5 list-disc space-y-1.5 text-slate-700">
          {lines.map((line, lIdx) => (
            <li key={lIdx} className="leading-7">
              {renderInlineMarkdown(line.trim().replace(/^[-*]\s+/, ''), `${baseKey}-ul-${pIdx}-${lIdx}`)}
            </li>
          ))}
        </ul>
      );
      return;
    }

    if (isOrdered) {
      blocks.push(
        <ol key={`${baseKey}-ol-${pIdx}`} className="my-2.5 pr-5 list-decimal space-y-1.5 text-slate-700">
          {lines.map((line, lIdx) => (
            <li key={lIdx} className="leading-7">
              {renderInlineMarkdown(line.trim().replace(/^\d+[.)]\s+/, ''), `${baseKey}-ol-${pIdx}-${lIdx}`)}
            </li>
          ))}
        </ol>
      );
      return;
    }

    blocks.push(
      <p key={`${baseKey}-p-${pIdx}`} className="my-2.5 leading-7 text-slate-700 break-words">
        {lines.map((line, lIdx) => (
          <React.Fragment key={lIdx}>
            {lIdx > 0 && <br />}
            {renderInlineMarkdown(line, `${baseKey}-p-${pIdx}-${lIdx}`)}
          </React.Fragment>
        ))}
      </p>
    );
  });

  return blocks;
}

export default function QaSafeMarkdown({ content }: { content: string }) {
  const source = String(content || '');
  if (!source.trim()) return null;

  const segments: Array<{ kind: 'text' | 'code'; value: string; lang?: string }> = [];
  const fenceRegex = /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(source)) !== null) {
    if (match.index > lastIdx) {
      segments.push({ kind: 'text', value: source.slice(lastIdx, match.index) });
    }
    segments.push({
      kind: 'code',
      lang: (match[1] || 'plaintext').toLowerCase(),
      value: match[2].replace(/\n$/, ''),
    });
    lastIdx = fenceRegex.lastIndex;
  }

  if (lastIdx < source.length) {
    segments.push({ kind: 'text', value: source.slice(lastIdx) });
  }

  return (
    <div className="text-[14.5px] sm:text-[15px] text-slate-700 leading-7">
      {segments.map((seg, idx) =>
        seg.kind === 'code' ? (
          <QaCodeBlockView key={`code-${idx}`} code={seg.value} language={seg.lang} />
        ) : (
          <React.Fragment key={`txt-${idx}`}>{renderTextBlocks(seg.value, `b-${idx}`)}</React.Fragment>
        )
      )}
    </div>
  );
}
