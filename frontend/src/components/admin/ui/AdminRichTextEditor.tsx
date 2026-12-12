'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import {
  Bold,
  Code,
  Eye,
  FileCode2,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Maximize2,
  Minimize2,
  Minus,
  Pilcrow,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Underline,
  Undo2,
  X,
} from 'lucide-react';

export interface AdminRichTextEditorProps {
  value: string;
  onChange: (nextHtml: string) => void;
  placeholder?: string;
  maxLength?: number;
  minHeightClass?: string;
  disabled?: boolean;
  className?: string;
}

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

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isLikelyHtml(input: string): boolean {
  return /<\/?(p|br|div|h[1-6]|ul|ol|li|strong|b|em|i|u|s|blockquote|pre|code|a|hr)\b[^>]*>/i.test(
    input
  );
}

function convertPlainTextToHtml(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  return trimmed
    .split(/\n{2,}/)
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

export function sanitizeRichHtml(rawHtml: string): string {
  if (!rawHtml) return '';
  if (typeof window === 'undefined') return rawHtml;
  const clean = DOMPurify.sanitize(rawHtml, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
  });
  return clean;
}

function extractPlainTextLength(html: string): number {
  if (!html) return 0;
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim().length;
}

function isSafeHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function AdminRichTextEditor({
  value,
  onChange,
  placeholder = 'متن کامل، نکات آموزشی، لیست نیازمندی‌ها و مثال‌ها را اینجا بنویسید...',
  maxLength = 15000,
  minHeightClass = 'min-h-[220px]',
  disabled = false,
  className = '',
}: AdminRichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastEmittedRef = useRef<string>('');
  const savedSelectionRef = useRef<Range | null>(null);

  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [expanded, setExpanded] = useState(false);
  const [linkPopoverOpen, setLinkPopoverOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkText, setLinkText] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [isEmpty, setIsEmpty] = useState(() => extractPlainTextLength(value) === 0);

  // Sync external value changes (e.g. switching exercise to edit or form reset)
  useEffect(() => {
    const el = editorRef.current;
    if (!el || mode !== 'edit') return;

    if (value === lastEmittedRef.current) {
      return;
    }

    const hydratedHtml = value
      ? isLikelyHtml(value)
        ? sanitizeRichHtml(value)
        : convertPlainTextToHtml(value)
      : '';

    el.innerHTML = hydratedHtml;
    lastEmittedRef.current = value;
    setIsEmpty(extractPlainTextLength(hydratedHtml) === 0);
  }, [value, mode]);

  const emitChange = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const raw = el.innerHTML;
    const plainLen = extractPlainTextLength(raw);
    if (plainLen === 0 && !raw.includes('<hr') && !raw.includes('<pre')) {
      lastEmittedRef.current = '';
      setIsEmpty(true);
      onChange('');
      return;
    }
    const clean = sanitizeRichHtml(raw);
    const bounded = maxLength && clean.length > maxLength ? clean.slice(0, maxLength) : clean;
    lastEmittedRef.current = bounded;
    setIsEmpty(plainLen === 0);
    onChange(bounded);
  }, [maxLength, onChange]);

  const saveSelection = () => {
    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0) {
      savedSelectionRef.current = selection.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = () => {
    const selection = window.getSelection();
    if (selection && savedSelectionRef.current) {
      selection.removeAllRanges();
      selection.addRange(savedSelectionRef.current);
    }
  };

  const execCommand = (command: string, commandValue?: string) => {
    if (disabled || mode !== 'edit') return;
    editorRef.current?.focus();
    document.execCommand(command, false, commandValue);
    emitChange();
  };

  const handleInsertInlineCode = () => {
    if (disabled || mode !== 'edit') return;
    editorRef.current?.focus();
    const selection = window.getSelection();
    const selectedText = selection?.toString().trim() || 'code';
    const html = `<code dir="ltr">${escapeHtml(selectedText)}</code>&nbsp;`;
    document.execCommand('insertHTML', false, html);
    emitChange();
  };

  const handleInsertCodeBlock = () => {
    if (disabled || mode !== 'edit') return;
    editorRef.current?.focus();
    const selection = window.getSelection();
    const selectedText = selection?.toString() || '// مثال کد\nconst result = true;';
    const html = `<pre dir="ltr"><code>${escapeHtml(selectedText)}</code></pre><p><br></p>`;
    document.execCommand('insertHTML', false, html);
    emitChange();
  };

  const handleOpenLinkPopover = () => {
    if (disabled || mode !== 'edit') return;
    saveSelection();
    const selection = window.getSelection();
    setLinkText(selection?.toString() || '');
    setLinkUrl('https://');
    setLinkError(null);
    setLinkPopoverOpen(true);
  };

  const handleInsertLink = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = linkUrl.trim();
    if (!isSafeHttpUrl(trimmedUrl)) {
      setLinkError('آدرس لینک باید با https:// یا http:// یا / شروع شود.');
      return;
    }
    editorRef.current?.focus();
    restoreSelection();
    const label = linkText.trim() || trimmedUrl;
    const html = `<a href="${escapeHtml(trimmedUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`;
    document.execCommand('insertHTML', false, html);
    setLinkPopoverOpen(false);
    setLinkError(null);
    emitChange();
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const htmlData = e.clipboardData.getData('text/html');
    const textData = e.clipboardData.getData('text/plain');
    if (htmlData) {
      e.preventDefault();
      const cleaned = sanitizeRichHtml(htmlData);
      document.execCommand('insertHTML', false, cleaned);
      emitChange();
    } else if (textData) {
      e.preventDefault();
      const html = escapeHtml(textData).replace(/\n/g, '<br>');
      document.execCommand('insertHTML', false, html);
      emitChange();
    }
  };

  const plainCharCount = extractPlainTextLength(value);
  const wordCount = value
    ? value
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean).length
    : 0;

  const toolbarBtnClass =
    'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-200/80 hover:text-slate-950 disabled:opacity-40 transition-colors';

  const previewHtml = value
    ? isLikelyHtml(value)
      ? sanitizeRichHtml(value)
      : convertPlainTextToHtml(value)
    : '';

  return (
    <div
      className={`rounded-xl border border-slate-300 bg-white overflow-hidden transition-shadow focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-600/15 ${
        expanded ? 'fixed inset-4 z-[90] flex flex-col shadow-2xl' : ''
      } ${className}`}
    >
      {/* Rich Formatting Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-2.5 py-2 shrink-0">
        <div className="flex flex-wrap items-center gap-0.5">
          {/* Headings & Paragraph */}
          <button
            type="button"
            disabled={disabled || mode !== 'edit'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('formatBlock', 'P')}
            title="پاراگراف معمولی"
            className={toolbarBtnClass}
          >
            <Pilcrow className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={disabled || mode !== 'edit'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('formatBlock', 'H2')}
            title="تیتر بخش (H2)"
            className={toolbarBtnClass}
          >
            <Heading2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={disabled || mode !== 'edit'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('formatBlock', 'H3')}
            title="زیرتیتر (H3)"
            className={toolbarBtnClass}
          >
            <Heading3 className="w-4 h-4" />
          </button>

          <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />

          {/* Text Formatting */}
          <button
            type="button"
            disabled={disabled || mode !== 'edit'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('bold')}
            title="پررنگ (Bold)"
            className={toolbarBtnClass}
          >
            <Bold className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={disabled || mode !== 'edit'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('italic')}
            title="مورب (Italic)"
            className={toolbarBtnClass}
          >
            <Italic className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={disabled || mode !== 'edit'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('underline')}
            title="زیرخط (Underline)"
            className={toolbarBtnClass}
          >
            <Underline className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={disabled || mode !== 'edit'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('strikeThrough')}
            title="خط‌خورده"
            className={toolbarBtnClass}
          >
            <Strikethrough className="w-4 h-4" />
          </button>

          <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />

          {/* Lists & Quote */}
          <button
            type="button"
            disabled={disabled || mode !== 'edit'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('insertUnorderedList')}
            title="لیست نقطه‌ای"
            className={toolbarBtnClass}
          >
            <List className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={disabled || mode !== 'edit'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('insertOrderedList')}
            title="لیست شماره‌دار"
            className={toolbarBtnClass}
          >
            <ListOrdered className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={disabled || mode !== 'edit'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('formatBlock', 'BLOCKQUOTE')}
            title="نکته / نقل‌قول"
            className={toolbarBtnClass}
          >
            <Quote className="w-4 h-4" />
          </button>

          <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />

          {/* Code & Link */}
          <button
            type="button"
            disabled={disabled || mode !== 'edit'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleInsertInlineCode}
            title="کد درون‌خطی"
            className={toolbarBtnClass}
          >
            <Code className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={disabled || mode !== 'edit'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleInsertCodeBlock}
            title="درج بلوک کد"
            className={toolbarBtnClass}
          >
            <FileCode2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={disabled || mode !== 'edit'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleOpenLinkPopover}
            title="درج لینک"
            className={toolbarBtnClass}
          >
            <Link2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={disabled || mode !== 'edit'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('insertHorizontalRule')}
            title="خط جداکننده"
            className={toolbarBtnClass}
          >
            <Minus className="w-4 h-4" />
          </button>

          <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />

          {/* History & Clear */}
          <button
            type="button"
            disabled={disabled || mode !== 'edit'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('undo')}
            title="بازگشت (Undo)"
            className={toolbarBtnClass}
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={disabled || mode !== 'edit'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('redo')}
            title="تکرار (Redo)"
            className={toolbarBtnClass}
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={disabled || mode !== 'edit'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('removeFormat')}
            title="حذف فرمت متن انتخاب‌شده"
            className={toolbarBtnClass}
          >
            <RemoveFormatting className="w-4 h-4" />
          </button>
        </div>

        {/* Mode & Expand Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setMode('edit')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                mode === 'edit'
                  ? 'bg-[#042A1B] text-white'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              ویرایشگر
            </button>
            <button
              type="button"
              onClick={() => setMode('preview')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
                mode === 'preview'
                  ? 'bg-[#042A1B] text-white'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              <Eye className="w-3 h-3" />
              <span>پیش‌نمایش</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            title={expanded ? 'خروج از تمام‌صفحه' : 'بزرگ‌نمایی ویرایشگر'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-950 transition-colors"
          >
            {expanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Inline Link Insert Popover (Zero window.prompt) */}
      {linkPopoverOpen && (
        <form
          onSubmit={handleInsertLink}
          className="border-b border-emerald-200 bg-emerald-50/60 px-3 py-2.5 flex flex-wrap items-center gap-2 text-xs"
        >
          <input
            type="text"
            value={linkText}
            onChange={(e) => setLinkText(e.target.value)}
            placeholder="عنوان لینک (اختیاری)"
            className="flex-1 min-w-[140px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
          />
          <input
            type="url"
            dir="ltr"
            value={linkUrl}
            onChange={(e) => {
              setLinkUrl(e.target.value);
              setLinkError(null);
            }}
            placeholder="https://example.com"
            className="flex-1 min-w-[190px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:border-emerald-600 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-lg bg-[#042A1B] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#063b26] transition-colors"
          >
            درج لینک
          </button>
          <button
            type="button"
            onClick={() => setLinkPopoverOpen(false)}
            aria-label="بستن"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-500 hover:text-slate-900"
          >
            <X className="w-3.5 h-3.5" />
          </button>
          {linkError && <p className="w-full text-[11px] font-semibold text-rose-700">{linkError}</p>}
        </form>
      )}

      {/* Editable WYSIWYG Canvas OR Styled Preview */}
      {mode === 'edit' ? (
        <div
          className={`relative bg-white ${
            expanded ? 'flex-1 overflow-y-auto' : `${minHeightClass} max-h-[420px] overflow-y-auto`
          }`}
        >
          {isEmpty && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 top-3.5 text-sm text-slate-400 select-none"
            >
              {placeholder}
            </div>
          )}
          <div
            ref={editorRef}
            contentEditable={!disabled}
            suppressContentEditableWarning
            dir="rtl"
            role="textbox"
            aria-multiline="true"
            onInput={emitChange}
            onBlur={emitChange}
            onPaste={handlePaste}
            className={`w-full px-4 py-3.5 text-sm leading-7 text-slate-800 outline-none ${minHeightClass} [&_h2]:text-lg [&_h2]:font-extrabold [&_h2]:text-slate-950 [&_h2]:mt-4 [&_h2]:mb-2 [&_h3]:text-base [&_h3]:font-bold [&_h3]:text-slate-900 [&_h3]:mt-3 [&_h3]:mb-1.5 [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pr-5 [&_ul]:my-2 [&_ol]:list-decimal [&_ol]:pr-5 [&_ol]:my-2 [&_li]:my-1 [&_blockquote]:border-r-2 [&_blockquote]:border-emerald-500 [&_blockquote]:bg-emerald-50/50 [&_blockquote]:px-3 [&_blockquote]:py-2 [&_blockquote]:my-2.5 [&_blockquote]:rounded-l-lg [&_blockquote]:text-slate-700 [&_code]:font-mono [&_code]:text-xs [&_code]:bg-emerald-50 [&_code]:text-emerald-900 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_pre]:bg-[#0d131a] [&_pre]:text-slate-100 [&_pre]:p-3 [&_pre]:rounded-xl [&_pre]:my-2.5 [&_pre]:overflow-x-auto [&_pre_code]:bg-transparent [&_pre_code]:text-slate-100 [&_pre_code]:p-0 [&_a]:text-emerald-700 [&_a]:underline [&_hr]:my-4 [&_hr]:border-slate-200`}
          />
        </div>
      ) : (
        <div
          dir="rtl"
          className={`bg-slate-50/50 px-5 py-4 text-sm leading-7 text-slate-800 ${
            expanded ? 'flex-1 overflow-y-auto' : `${minHeightClass} max-h-[420px] overflow-y-auto`
          } [&_h2]:text-lg [&_h2]:font-extrabold [&_h2]:text-slate-950 [&_h2]:mt-4 [&_h2]:mb-2 [&_h3]:text-base [&_h3]:font-bold [&_h3]:text-slate-900 [&_h3]:mt-3 [&_h3]:mb-1.5 [&_p]:mb-2.5 [&_ul]:list-disc [&_ul]:pr-5 [&_ul]:my-2 [&_ol]:list-decimal [&_ol]:pr-5 [&_ol]:my-2 [&_li]:my-1 [&_blockquote]:border-r-2 [&_blockquote]:border-emerald-500 [&_blockquote]:bg-emerald-50/60 [&_blockquote]:px-3.5 [&_blockquote]:py-2.5 [&_blockquote]:my-3 [&_blockquote]:rounded-l-lg [&_code]:font-mono [&_code]:text-xs [&_code]:bg-emerald-50 [&_code]:text-emerald-900 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_pre]:bg-[#0d131a] [&_pre]:text-slate-100 [&_pre]:p-3.5 [&_pre]:rounded-xl [&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre_code]:bg-transparent [&_pre_code]:text-slate-100 [&_pre_code]:p-0 [&_a]:text-emerald-700 [&_a]:underline [&_hr]:my-4 [&_hr]:border-slate-200`}
          dangerouslySetInnerHTML={{
            __html:
              previewHtml || '<p class="text-slate-400">هنوز متنی برای پیش‌نمایش وارد نشده است.</p>',
          }}
        />
      )}

      {/* Status Footer */}
      <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-500 shrink-0 tabular-nums">
        <span>ویرایشگر متن پیشرفته (Rich Text)</span>
        <div className="flex items-center gap-3">
          <span>{wordCount.toLocaleString('fa-IR')} کلمه</span>
          <span>
            {plainCharCount.toLocaleString('fa-IR')} کاراکتر متن ·{' '}
            {value.length.toLocaleString('fa-IR')} / {maxLength.toLocaleString('fa-IR')}
          </span>
        </div>
      </div>
    </div>
  );
}
