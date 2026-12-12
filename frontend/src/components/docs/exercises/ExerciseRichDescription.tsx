'use client';

import React, { useMemo } from 'react';
import DOMPurify from 'dompurify';
import { parseStructuredProse } from '../content/prose-parser';

const ALLOWED_TAGS = [
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'del',
  'h2',
  'h3',
  'h4',
  'ul',
  'ol',
  'li',
  'blockquote',
  'pre',
  'code',
  'a',
  'hr',
  'span',
  'div',
];

const ALLOWED_ATTR = ['href', 'target', 'rel', 'dir'];

function isLikelyHtml(input: string): boolean {
  return /<\/?(p|br|div|h[1-6]|ul|ol|li|strong|b|em|i|u|s|blockquote|pre|code|a|hr)\b[^>]*>/i.test(
    input
  );
}

interface ExerciseRichDescriptionProps {
  content: string;
  className?: string;
}

export default function ExerciseRichDescription({
  content,
  className = '',
}: ExerciseRichDescriptionProps) {
  const hasHtml = useMemo(() => isLikelyHtml(content || ''), [content]);

  const sanitizedHtml = useMemo(() => {
    if (!hasHtml || !content) return '';
    if (typeof window === 'undefined') {
      // Strip script/style defensively during SSR; client DOMPurify runs immediately on hydrate
      return content.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
    }
    return DOMPurify.sanitize(content, {
      ALLOWED_TAGS,
      ALLOWED_ATTR,
      ALLOW_DATA_ATTR: false,
    });
  }, [content, hasHtml]);

  const proseSegments = useMemo(() => {
    if (hasHtml || !content) return [];
    return parseStructuredProse(content);
  }, [content, hasHtml]);

  if (!content || !content.trim()) {
    return null;
  }

  if (hasHtml) {
    return (
      <div
        dir="rtl"
        className={`text-sm leading-7 text-slate-700 [&_h2]:text-base [&_h2]:font-extrabold [&_h2]:text-slate-950 [&_h2]:mt-4 [&_h2]:mb-2 [&_h3]:text-sm [&_h3]:font-extrabold [&_h3]:text-slate-900 [&_h3]:mt-3.5 [&_h3]:mb-1.5 [&_p]:mb-2.5 [&_p:last-child]:mb-0 [&_ul]:list-disc [&_ul]:pr-5 [&_ul]:my-2.5 [&_ul]:space-y-1.5 [&_ol]:list-decimal [&_ol]:pr-5 [&_ol]:my-2.5 [&_ol]:space-y-1.5 [&_li]:leading-7 [&_blockquote]:border-r-2 [&_blockquote]:border-emerald-500 [&_blockquote]:bg-emerald-50/60 [&_blockquote]:px-3.5 [&_blockquote]:py-2.5 [&_blockquote]:my-3 [&_blockquote]:rounded-l-lg [&_blockquote]:text-slate-700 [&_code]:font-mono [&_code]:text-xs [&_code]:bg-emerald-50 [&_code]:border [&_code]:border-emerald-200/70 [&_code]:text-emerald-900 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded-md [&_pre]:bg-[#0d131a] [&_pre]:text-slate-100 [&_pre]:p-3.5 [&_pre]:rounded-xl [&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:text-left [&_pre_code]:bg-transparent [&_pre_code]:border-0 [&_pre_code]:text-slate-100 [&_pre_code]:p-0 [&_a]:text-emerald-700 [&_a]:underline [&_a]:underline-offset-4 [&_a:hover]:text-emerald-900 [&_hr]:my-4 [&_hr]:border-slate-200 [&_strong]:font-bold [&_strong]:text-slate-950 ${className}`}
        dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
      />
    );
  }

  return (
    <div dir="rtl" className={`space-y-2.5 text-sm leading-7 text-slate-700 ${className}`}>
      {proseSegments.map((seg, idx) => {
        if (seg.kind === 'paragraph') {
          return (
            <p key={idx} className="whitespace-pre-line m-0">
              {seg.text}
            </p>
          );
        }
        if (seg.ordered) {
          return (
            <ol key={idx} className="list-none p-0 m-0 space-y-2">
              {seg.items.map((item, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600/15 text-emerald-800 text-[11px] font-bold shrink-0 tabular-nums">
                    {(i + 1).toLocaleString('fa-IR')}
                  </span>
                  <span className="flex-1 min-w-0">{item}</span>
                </li>
              ))}
            </ol>
          );
        }
        return (
          <ul key={idx} className="list-none p-0 m-0 space-y-2">
            {seg.items.map((item, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-2.5 h-1.5 w-1.5 rounded-full bg-emerald-600 shrink-0" />
                <span className="flex-1 min-w-0">{item}</span>
              </li>
            ))}
          </ul>
        );
      })}
    </div>
  );
}
