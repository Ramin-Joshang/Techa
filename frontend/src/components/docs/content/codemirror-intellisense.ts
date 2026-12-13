import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
  snippetCompletion,
  startCompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from '@codemirror/autocomplete';
import { html, htmlLanguage } from '@codemirror/lang-html';
import { css, cssLanguage } from '@codemirror/lang-css';
import {
  javascript,
  javascriptLanguage,
  jsxLanguage,
  tsxLanguage,
  typescriptLanguage,
} from '@codemirror/lang-javascript';
import { sql } from '@codemirror/lang-sql';
import { type Extension } from '@codemirror/state';
import {
  drawSelection,
  EditorView,
  keymap,
  placeholder as cmPlaceholder,
  tooltips,
} from '@codemirror/view';

// ---------------------------------------------------------------------------
// 1. Tailwind CSS IntelliSense Dictionary & Context-Aware Completion Source
// ---------------------------------------------------------------------------

interface TailwindUtilityEntry {
  label: string;
  detail: string;
  boost?: number;
}

const TAILWIND_VARIANT_PREFIXES: TailwindUtilityEntry[] = [
  { label: 'sm:', detail: '@media (min-width: 640px)', boost: 4 },
  { label: 'md:', detail: '@media (min-width: 768px)', boost: 4 },
  { label: 'lg:', detail: '@media (min-width: 1024px)', boost: 4 },
  { label: 'xl:', detail: '@media (min-width: 1280px)', boost: 3 },
  { label: '2xl:', detail: '@media (min-width: 1536px)', boost: 2 },
  { label: 'hover:', detail: ':hover state', boost: 5 },
  { label: 'focus:', detail: ':focus state', boost: 5 },
  { label: 'focus-visible:', detail: ':focus-visible state', boost: 3 },
  { label: 'active:', detail: ':active state', boost: 4 },
  { label: 'dark:', detail: 'dark mode variant', boost: 4 },
  { label: 'disabled:', detail: ':disabled state', boost: 3 },
  { label: 'group-hover:', detail: '.group:hover &', boost: 3 },
  { label: 'first:', detail: ':first-child', boost: 2 },
  { label: 'last:', detail: ':last-child', boost: 2 },
];

const TAILWIND_BASE_UTILITIES: TailwindUtilityEntry[] = [
  // Display & Layout
  { label: 'flex', detail: 'display: flex', boost: 10 },
  { label: 'inline-flex', detail: 'display: inline-flex', boost: 9 },
  { label: 'grid', detail: 'display: grid', boost: 10 },
  { label: 'inline-grid', detail: 'display: inline-grid', boost: 5 },
  { label: 'block', detail: 'display: block', boost: 8 },
  { label: 'inline-block', detail: 'display: inline-block', boost: 7 },
  { label: 'inline', detail: 'display: inline', boost: 5 },
  { label: 'hidden', detail: 'display: none', boost: 8 },
  { label: 'container', detail: 'max-width container', boost: 6 },
  { label: 'relative', detail: 'position: relative', boost: 8 },
  { label: 'absolute', detail: 'position: absolute', boost: 8 },
  { label: 'fixed', detail: 'position: fixed', boost: 7 },
  { label: 'sticky', detail: 'position: sticky', boost: 6 },
  { label: 'inset-0', detail: 'inset: 0px', boost: 7 },
  { label: 'top-0', detail: 'top: 0px' },
  { label: 'right-0', detail: 'right: 0px' },
  { label: 'bottom-0', detail: 'bottom: 0px' },
  { label: 'left-0', detail: 'left: 0px' },

  // Flexbox & Grid
  { label: 'flex-col', detail: 'flex-direction: column', boost: 9 },
  { label: 'flex-row', detail: 'flex-direction: row', boost: 8 },
  { label: 'flex-wrap', detail: 'flex-wrap: wrap', boost: 8 },
  { label: 'flex-1', detail: 'flex: 1 1 0%', boost: 8 },
  { label: 'shrink-0', detail: 'flex-shrink: 0', boost: 7 },
  { label: 'grow', detail: 'flex-grow: 1' },
  { label: 'items-center', detail: 'align-items: center', boost: 10 },
  { label: 'items-start', detail: 'align-items: flex-start', boost: 7 },
  { label: 'items-end', detail: 'align-items: flex-end', boost: 7 },
  { label: 'items-stretch', detail: 'align-items: stretch' },
  { label: 'items-baseline', detail: 'align-items: baseline' },
  { label: 'justify-center', detail: 'justify-content: center', boost: 10 },
  { label: 'justify-between', detail: 'justify-content: space-between', boost: 10 },
  { label: 'justify-start', detail: 'justify-content: flex-start', boost: 7 },
  { label: 'justify-end', detail: 'justify-content: flex-end', boost: 7 },
  { label: 'justify-around', detail: 'justify-content: space-around' },
  { label: 'justify-evenly', detail: 'justify-content: space-evenly' },
  { label: 'place-items-center', detail: 'place-items: center', boost: 6 },
  { label: 'grid-cols-1', detail: 'repeat(1, minmax(0, 1fr))', boost: 7 },
  { label: 'grid-cols-2', detail: 'repeat(2, minmax(0, 1fr))', boost: 8 },
  { label: 'grid-cols-3', detail: 'repeat(3, minmax(0, 1fr))', boost: 8 },
  { label: 'grid-cols-4', detail: 'repeat(4, minmax(0, 1fr))', boost: 7 },
  { label: 'grid-cols-6', detail: 'repeat(6, minmax(0, 1fr))' },
  { label: 'grid-cols-12', detail: 'repeat(12, minmax(0, 1fr))' },
  { label: 'col-span-2', detail: 'grid-column: span 2' },
  { label: 'col-span-3', detail: 'grid-column: span 3' },
  { label: 'col-span-full', detail: 'grid-column: 1 / -1' },

  // Gap & Spacing
  { label: 'gap-1', detail: 'gap: 0.25rem' },
  { label: 'gap-2', detail: 'gap: 0.5rem', boost: 8 },
  { label: 'gap-3', detail: 'gap: 0.75rem', boost: 8 },
  { label: 'gap-4', detail: 'gap: 1rem', boost: 9 },
  { label: 'gap-6', detail: 'gap: 1.5rem', boost: 7 },
  { label: 'gap-8', detail: 'gap: 2rem' },
  { label: 'space-y-2', detail: 'vertical stack 0.5rem' },
  { label: 'space-y-3', detail: 'vertical stack 0.75rem' },
  { label: 'space-y-4', detail: 'vertical stack 1rem', boost: 7 },
  { label: 'space-y-6', detail: 'vertical stack 1.5rem' },
  { label: 'p-0', detail: 'padding: 0px' },
  { label: 'p-2', detail: 'padding: 0.5rem', boost: 7 },
  { label: 'p-3', detail: 'padding: 0.75rem', boost: 7 },
  { label: 'p-4', detail: 'padding: 1rem', boost: 9 },
  { label: 'p-5', detail: 'padding: 1.25rem', boost: 7 },
  { label: 'p-6', detail: 'padding: 1.5rem', boost: 8 },
  { label: 'p-8', detail: 'padding: 2rem' },
  { label: 'px-2', detail: 'padding-inline: 0.5rem' },
  { label: 'px-3', detail: 'padding-inline: 0.75rem', boost: 7 },
  { label: 'px-4', detail: 'padding-inline: 1rem', boost: 9 },
  { label: 'px-6', detail: 'padding-inline: 1.5rem', boost: 7 },
  { label: 'py-1', detail: 'padding-block: 0.25rem' },
  { label: 'py-2', detail: 'padding-block: 0.5rem', boost: 8 },
  { label: 'py-3', detail: 'padding-block: 0.75rem', boost: 7 },
  { label: 'py-4', detail: 'padding-block: 1rem' },
  { label: 'm-0', detail: 'margin: 0px' },
  { label: 'm-auto', detail: 'margin: auto' },
  { label: 'mx-auto', detail: 'margin-inline: auto', boost: 9 },
  { label: 'mt-2', detail: 'margin-top: 0.5rem' },
  { label: 'mt-4', detail: 'margin-top: 1rem', boost: 7 },
  { label: 'mt-6', detail: 'margin-top: 1.5rem' },
  { label: 'mb-2', detail: 'margin-bottom: 0.5rem' },
  { label: 'mb-4', detail: 'margin-bottom: 1rem', boost: 7 },
  { label: 'mb-6', detail: 'margin-bottom: 1.5rem' },

  // Sizing
  { label: 'w-full', detail: 'width: 100%', boost: 9 },
  { label: 'w-auto', detail: 'width: auto' },
  { label: 'w-fit', detail: 'width: fit-content' },
  { label: 'w-screen', detail: 'width: 100vw' },
  { label: 'w-1/2', detail: 'width: 50%' },
  { label: 'h-full', detail: 'height: 100%', boost: 8 },
  { label: 'h-screen', detail: 'height: 100vh', boost: 7 },
  { label: 'min-h-screen', detail: 'min-height: 100vh', boost: 8 },
  { label: 'max-w-sm', detail: 'max-width: 24rem' },
  { label: 'max-w-md', detail: 'max-width: 28rem', boost: 7 },
  { label: 'max-w-lg', detail: 'max-width: 32rem', boost: 7 },
  { label: 'max-w-xl', detail: 'max-width: 36rem', boost: 7 },
  { label: 'max-w-2xl', detail: 'max-width: 42rem', boost: 7 },
  { label: 'max-w-4xl', detail: 'max-width: 56rem' },
  { label: 'max-w-6xl', detail: 'max-width: 72rem' },
  { label: 'aspect-square', detail: 'aspect-ratio: 1 / 1' },
  { label: 'aspect-video', detail: 'aspect-ratio: 16 / 9' },

  // Typography
  { label: 'text-xs', detail: 'font-size: 0.75rem', boost: 8 },
  { label: 'text-sm', detail: 'font-size: 0.875rem', boost: 9 },
  { label: 'text-base', detail: 'font-size: 1rem', boost: 8 },
  { label: 'text-lg', detail: 'font-size: 1.125rem', boost: 8 },
  { label: 'text-xl', detail: 'font-size: 1.25rem', boost: 8 },
  { label: 'text-2xl', detail: 'font-size: 1.5rem', boost: 8 },
  { label: 'text-3xl', detail: 'font-size: 1.875rem', boost: 7 },
  { label: 'text-4xl', detail: 'font-size: 2.25rem' },
  { label: 'font-normal', detail: 'font-weight: 400' },
  { label: 'font-medium', detail: 'font-weight: 500', boost: 7 },
  { label: 'font-semibold', detail: 'font-weight: 600', boost: 8 },
  { label: 'font-bold', detail: 'font-weight: 700', boost: 9 },
  { label: 'font-extrabold', detail: 'font-weight: 800', boost: 7 },
  { label: 'font-mono', detail: 'font-family: monospace' },
  { label: 'text-center', detail: 'text-align: center', boost: 8 },
  { label: 'text-right', detail: 'text-align: right', boost: 7 },
  { label: 'text-left', detail: 'text-align: left' },
  { label: 'leading-relaxed', detail: 'line-height: 1.625' },
  { label: 'leading-tight', detail: 'line-height: 1.25' },
  { label: 'tracking-tight', detail: 'letter-spacing: -0.025em' },
  { label: 'truncate', detail: 'overflow: hidden; text-overflow: ellipsis' },
  { label: 'uppercase', detail: 'text-transform: uppercase' },
  { label: 'underline', detail: 'text-decoration: underline' },
  { label: 'line-through', detail: 'text-decoration: line-through' },

  // Colors (Text, Background, Border)
  { label: 'text-white', detail: 'color: #ffffff', boost: 9 },
  { label: 'text-black', detail: 'color: #000000' },
  { label: 'text-slate-400', detail: 'color: #94a3b8' },
  { label: 'text-slate-500', detail: 'color: #64748b' },
  { label: 'text-slate-600', detail: 'color: #475569', boost: 7 },
  { label: 'text-slate-700', detail: 'color: #334155', boost: 7 },
  { label: 'text-slate-900', detail: 'color: #0f172a', boost: 8 },
  { label: 'text-emerald-500', detail: 'color: #10b981' },
  { label: 'text-emerald-600', detail: 'color: #059669', boost: 7 },
  { label: 'text-emerald-700', detail: 'color: #047857' },
  { label: 'text-sky-500', detail: 'color: #0ea5e9' },
  { label: 'text-blue-600', detail: 'color: #2563eb' },
  { label: 'text-indigo-600', detail: 'color: #4f46e5' },
  { label: 'text-amber-600', detail: 'color: #d97706' },
  { label: 'text-rose-600', detail: 'color: #e11d48' },
  { label: 'text-red-600', detail: 'color: #dc2626' },

  { label: 'bg-white', detail: 'background-color: #ffffff', boost: 9 },
  { label: 'bg-black', detail: 'background-color: #000000' },
  { label: 'bg-transparent', detail: 'background-color: transparent' },
  { label: 'bg-slate-50', detail: 'background-color: #f8fafc', boost: 7 },
  { label: 'bg-slate-100', detail: 'background-color: #f1f5f9', boost: 8 },
  { label: 'bg-slate-800', detail: 'background-color: #1e293b', boost: 7 },
  { label: 'bg-slate-900', detail: 'background-color: #0f172a', boost: 8 },
  { label: 'bg-emerald-50', detail: 'background-color: #ecfdf5' },
  { label: 'bg-emerald-500', detail: 'background-color: #10b981', boost: 7 },
  { label: 'bg-emerald-600', detail: 'background-color: #059669', boost: 8 },
  { label: 'bg-emerald-700', detail: 'background-color: #047857' },
  { label: 'bg-sky-500', detail: 'background-color: #0ea5e9' },
  { label: 'bg-blue-500', detail: 'background-color: #3b82f6' },
  { label: 'bg-blue-600', detail: 'background-color: #2563eb', boost: 7 },
  { label: 'bg-indigo-600', detail: 'background-color: #4f46e5' },
  { label: 'bg-amber-500', detail: 'background-color: #f59e0b' },
  { label: 'bg-rose-500', detail: 'background-color: #f43f5e' },
  { label: 'bg-red-500', detail: 'background-color: #ef4444' },
  { label: 'bg-gradient-to-r', detail: 'linear-gradient(to right, ...)' },
  { label: 'bg-gradient-to-br', detail: 'linear-gradient(to bottom right, ...)' },

  // Borders, Radius, Shadows, Effects
  { label: 'border', detail: 'border-width: 1px', boost: 9 },
  { label: 'border-2', detail: 'border-width: 2px' },
  { label: 'border-0', detail: 'border-width: 0px' },
  { label: 'border-b', detail: 'border-bottom-width: 1px' },
  { label: 'border-t', detail: 'border-top-width: 1px' },
  { label: 'border-dashed', detail: 'border-style: dashed' },
  { label: 'border-slate-200', detail: 'border-color: #e2e8f0', boost: 8 },
  { label: 'border-slate-300', detail: 'border-color: #cbd5e1' },
  { label: 'border-slate-700', detail: 'border-color: #334155' },
  { label: 'border-emerald-500', detail: 'border-color: #10b981' },
  { label: 'border-blue-500', detail: 'border-color: #3b82f6' },
  { label: 'rounded', detail: 'border-radius: 0.25rem' },
  { label: 'rounded-md', detail: 'border-radius: 0.375rem', boost: 7 },
  { label: 'rounded-lg', detail: 'border-radius: 0.5rem', boost: 9 },
  { label: 'rounded-xl', detail: 'border-radius: 0.75rem', boost: 9 },
  { label: 'rounded-2xl', detail: 'border-radius: 1rem', boost: 8 },
  { label: 'rounded-full', detail: 'border-radius: 9999px', boost: 9 },
  { label: 'shadow-sm', detail: 'subtle box-shadow', boost: 7 },
  { label: 'shadow', detail: 'default box-shadow', boost: 7 },
  { label: 'shadow-md', detail: 'medium box-shadow', boost: 8 },
  { label: 'shadow-lg', detail: 'large box-shadow', boost: 8 },
  { label: 'shadow-xl', detail: 'extra-large box-shadow' },
  { label: 'ring-2', detail: 'box-shadow focus ring 2px' },
  { label: 'backdrop-blur-md', detail: 'backdrop-filter: blur(12px)' },
  { label: 'opacity-0', detail: 'opacity: 0' },
  { label: 'opacity-50', detail: 'opacity: 0.5' },
  { label: 'opacity-75', detail: 'opacity: 0.75' },
  { label: 'opacity-100', detail: 'opacity: 1' },

  // Transitions, Transforms, Interactivity, Overflow, Z-index
  { label: 'transition', detail: 'transition common properties', boost: 7 },
  { label: 'transition-all', detail: 'transition: all 150ms', boost: 8 },
  { label: 'transition-colors', detail: 'transition colors 150ms', boost: 9 },
  { label: 'transition-transform', detail: 'transition transform 150ms' },
  { label: 'duration-200', detail: 'transition-duration: 200ms' },
  { label: 'duration-300', detail: 'transition-duration: 300ms' },
  { label: 'scale-95', detail: 'transform: scale(0.95)' },
  { label: 'scale-105', detail: 'transform: scale(1.05)' },
  { label: 'cursor-pointer', detail: 'cursor: pointer', boost: 9 },
  { label: 'select-none', detail: 'user-select: none' },
  { label: 'outline-none', detail: 'outline: 2px solid transparent' },
  { label: 'overflow-hidden', detail: 'overflow: hidden', boost: 8 },
  { label: 'overflow-auto', detail: 'overflow: auto' },
  { label: 'overflow-x-auto', detail: 'overflow-x: auto' },
  { label: 'overflow-y-auto', detail: 'overflow-y: auto' },
  { label: 'object-cover', detail: 'object-fit: cover' },
  { label: 'object-contain', detail: 'object-fit: contain' },
  { label: 'z-10', detail: 'z-index: 10' },
  { label: 'z-20', detail: 'z-index: 20' },
  { label: 'z-50', detail: 'z-index: 50' },
];

/**
 * Checks whether the cursor is currently inside an HTML `class="..."` or JSX `className="..."`
 * attribute value, returning the current space-delimited token range if so.
 */
function detectClassAttributeContext(
  lineBeforeCursor: string
): { token: string; tokenLength: number } | null {
  const attrMatch = /(?:^|[\s<])(?:class|className)\s*=\s*(?:(?:"([^"]*))|(?:'([^']*))|(?:\{\s*`([^`]*)))$/.exec(
    lineBeforeCursor
  );
  if (!attrMatch) return null;

  const insideValue = attrMatch[1] ?? attrMatch[2] ?? attrMatch[3] ?? '';
  const tokenMatch = /([^\s"'`]*)$/.exec(insideValue);
  const token = tokenMatch ? tokenMatch[1] : '';
  return { token, tokenLength: token.length };
}

export function tailwindCompletionSource(context: CompletionContext): CompletionResult | null {
  const line = context.state.doc.lineAt(context.pos);
  const lineBeforeCursor = line.text.slice(0, context.pos - line.from);
  const classCtx = detectClassAttributeContext(lineBeforeCursor);
  if (!classCtx) return null;

  const { token, tokenLength } = classCtx;
  if (!token && !context.explicit) return null;

  const from = context.pos - tokenLength;
  const lastColonIdx = token.lastIndexOf(':');
  const variantPrefix = lastColonIdx >= 0 ? token.slice(0, lastColonIdx + 1) : '';
  const query = (lastColonIdx >= 0 ? token.slice(lastColonIdx + 1) : token).toLowerCase();

  const options: Completion[] = [];

  for (const variant of TAILWIND_VARIANT_PREFIXES) {
    if (!query || variant.label.startsWith(query)) {
      options.push({
        label: `${variantPrefix}${variant.label}`,
        type: 'keyword',
        detail: variant.detail,
        boost: (variant.boost ?? 2) + (query && variant.label.startsWith(query) ? 2 : 0),
      });
    }
  }

  for (const util of TAILWIND_BASE_UTILITIES) {
    if (!query || util.label.includes(query)) {
      const startsWithBonus = query && util.label.startsWith(query) ? 5 : 0;
      options.push({
        label: `${variantPrefix}${util.label}`,
        type: 'class',
        detail: util.detail,
        boost: (util.boost ?? 1) + startsWithBonus,
      });
    }
  }

  if (options.length === 0) return null;

  return {
    from,
    options,
    validFor: /^[\w:-[\]/.#]*$/,
  };
}

// ---------------------------------------------------------------------------
// 2. HTML5 Snippets & Common Attributes Completion Source
// ---------------------------------------------------------------------------

const HTML_SNIPPETS: Completion[] = [
  snippetCompletion(
    `<!DOCTYPE html>\n<html lang="fa" dir="rtl">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>\${1:عنوان صفحه}</title>\n</head>\n<body>\n  \${2}\n</body>\n</html>`,
    {
      label: '!',
      type: 'keyword',
      detail: 'ساختار پایه HTML5 (RTL)',
      boost: 20,
    }
  ),
  snippetCompletion('<link rel="stylesheet" href="${1:styles.css}" />', {
    label: 'link:css',
    type: 'keyword',
    detail: 'اتصال فایل CSS',
    boost: 15,
  }),
  snippetCompletion('<script src="${1:script.js}"></script>', {
    label: 'script:src',
    type: 'keyword',
    detail: 'اتصال فایل JS',
    boost: 15,
  }),
  snippetCompletion('<div class="${1}">\n  ${2}\n</div>', {
    label: 'div',
    type: 'type',
    detail: '<div> container',
    boost: 10,
  }),
  snippetCompletion('<section class="${1}">\n  ${2}\n</section>', {
    label: 'section',
    type: 'type',
    detail: 'بخش معنایی HTML5',
    boost: 8,
  }),
  snippetCompletion('<header class="${1}">\n  ${2}\n</header>', {
    label: 'header',
    type: 'type',
    detail: 'سربرگ صفحه',
    boost: 8,
  }),
  snippetCompletion('<nav class="${1}">\n  ${2}\n</nav>', {
    label: 'nav',
    type: 'type',
    detail: 'منوی ناوبری',
    boost: 8,
  }),
  snippetCompletion('<main class="${1}">\n  ${2}\n</main>', {
    label: 'main',
    type: 'type',
    detail: 'محتوای اصلی',
    boost: 8,
  }),
  snippetCompletion('<article class="${1}">\n  ${2}\n</article>', {
    label: 'article',
    type: 'type',
    detail: 'محتوای مستقل',
    boost: 7,
  }),
  snippetCompletion('<footer class="${1}">\n  ${2}\n</footer>', {
    label: 'footer',
    type: 'type',
    detail: 'پاورقی صفحه',
    boost: 7,
  }),
  snippetCompletion('<button type="${1:button}" class="${2}">${3:کلیک کنید}</button>', {
    label: 'button',
    type: 'type',
    detail: 'دکمه تعاملی',
    boost: 9,
  }),
  snippetCompletion('<input type="${1:text}" placeholder="${2}" class="${3}" />', {
    label: 'input',
    type: 'type',
    detail: 'فیلد ورودی',
    boost: 9,
  }),
  snippetCompletion('<form class="${1}">\n  ${2}\n</form>', {
    label: 'form',
    type: 'type',
    detail: 'فرم HTML',
    boost: 8,
  }),
  snippetCompletion('<img src="${1}" alt="${2}" class="${3}" />', {
    label: 'img',
    type: 'type',
    detail: 'تصویر با alt',
    boost: 8,
  }),
  snippetCompletion('<a href="${1:#}" class="${2}">${3:لینک}</a>', {
    label: 'a',
    type: 'type',
    detail: 'لینک متنی',
    boost: 8,
  }),
  snippetCompletion('<ul class="${1}">\n  <li>${2}</li>\n</ul>', {
    label: 'ul',
    type: 'type',
    detail: 'لیست نامرتب',
    boost: 7,
  }),
];

const HTML_COMMON_ATTRIBUTES: Completion[] = [
  snippetCompletion('class="${1}"', { label: 'class', type: 'property', detail: 'CSS / Tailwind classes', boost: 12 }),
  snippetCompletion('id="${1}"', { label: 'id', type: 'property', detail: 'شناسه یکتا', boost: 10 }),
  snippetCompletion('dir="${1:rtl}"', { label: 'dir', type: 'property', detail: 'جهت متن (rtl / ltr)', boost: 8 }),
  snippetCompletion('lang="${1:fa}"', { label: 'lang', type: 'property', detail: 'زبان سند', boost: 7 }),
  snippetCompletion('placeholder="${1}"', { label: 'placeholder', type: 'property', detail: 'متن راهنمای ورودی', boost: 8 }),
  snippetCompletion('aria-label="${1}"', { label: 'aria-label', type: 'property', detail: 'برچسب دسترس‌پذیری', boost: 7 }),
  snippetCompletion('href="${1}"', { label: 'href', type: 'property', detail: 'نشانی مقصد لینک', boost: 9 }),
  snippetCompletion('src="${1}"', { label: 'src', type: 'property', detail: 'منبع تصویر یا اسکریپت', boost: 9 }),
  snippetCompletion('alt="${1}"', { label: 'alt', type: 'property', detail: 'متن جایگزین تصویر', boost: 8 }),
  snippetCompletion('type="${1:text}"', { label: 'type', type: 'property', detail: 'نوع ورودی یا دکمه', boost: 8 }),
  snippetCompletion('name="${1}"', { label: 'name', type: 'property', detail: 'نام فیلد فرم', boost: 7 }),
  snippetCompletion('value="${1}"', { label: 'value', type: 'property', detail: 'مقدار فیلد', boost: 7 }),
  snippetCompletion('data-${1:key}="${2}"', { label: 'data-', type: 'property', detail: 'ویژگی سفارشی data-*', boost: 6 }),
];

export function htmlExtraCompletionSource(context: CompletionContext): CompletionResult | null {
  const tw = tailwindCompletionSource(context);
  if (tw) return tw;

  const line = context.state.doc.lineAt(context.pos);
  const before = line.text.slice(0, context.pos - line.from);

  // Inside an open HTML tag (e.g. `<div cl`)
  const lastOpen = before.lastIndexOf('<');
  const lastClose = before.lastIndexOf('>');
  if (lastOpen > lastClose && /<\w+\s+[\w-]*$/.test(before.slice(lastOpen))) {
    const attrWord = context.matchBefore(/[\w-]+/);
    if (!attrWord && !context.explicit) return null;
    return {
      from: attrWord ? attrWord.from : context.pos,
      options: HTML_COMMON_ATTRIBUTES,
      validFor: /^[\w-]*$/,
    };
  }

  // Emmet-like snippets outside tags (e.g. `!`, `link:css`, `div`)
  const bangMatch = context.matchBefore(/!$/);
  if (bangMatch) {
    return {
      from: bangMatch.from,
      options: [HTML_SNIPPETS[0]],
    };
  }

  if (lastOpen <= lastClose) {
    const word = context.matchBefore(/[a-zA-Z][\w:-]*/);
    if (!word && !context.explicit) return null;
    const prefix = word ? word.text.toLowerCase() : '';
    const filtered = prefix
      ? HTML_SNIPPETS.filter((s) => s.label.toLowerCase().startsWith(prefix))
      : HTML_SNIPPETS;
    if (filtered.length === 0) return null;
    return {
      from: word ? word.from : context.pos,
      options: filtered,
      validFor: /^[a-zA-Z][\w:-]*$/,
    };
  }

  return null;
}

// ---------------------------------------------------------------------------
// 3. JavaScript / TypeScript / DOM IntelliSense Completion Source
// ---------------------------------------------------------------------------

const JS_RECEIVER_MEMBERS: Record<string, Completion[]> = {
  document: [
    snippetCompletion('querySelector("${1}")', { label: 'querySelector', type: 'method', detail: 'Element | null', boost: 12 }),
    snippetCompletion('querySelectorAll("${1}")', { label: 'querySelectorAll', type: 'method', detail: 'NodeListOf<Element>', boost: 11 }),
    snippetCompletion('getElementById("${1}")', { label: 'getElementById', type: 'method', detail: 'HTMLElement | null', boost: 12 }),
    snippetCompletion('getElementsByClassName("${1}")', { label: 'getElementsByClassName', type: 'method', detail: 'HTMLCollection' }),
    snippetCompletion('createElement("${1:div}")', { label: 'createElement', type: 'method', detail: 'HTMLElement', boost: 11 }),
    snippetCompletion('addEventListener("${1:DOMContentLoaded}", (${2:e}) => {\n  ${3}\n})', { label: 'addEventListener', type: 'method', detail: 'void', boost: 10 }),
    { label: 'body', type: 'property', detail: 'HTMLElement' },
    { label: 'head', type: 'property', detail: 'HTMLHeadElement' },
    { label: 'title', type: 'property', detail: 'string' },
    { label: 'documentElement', type: 'property', detail: 'HTMLElement' },
    { label: 'forms', type: 'property', detail: 'HTMLCollection' },
  ],
  console: [
    snippetCompletion('log(${1})', { label: 'log', type: 'method', detail: 'چاپ در کنسول', boost: 15 }),
    snippetCompletion('warn(${1})', { label: 'warn', type: 'method', detail: 'هشدار در کنسول', boost: 10 }),
    snippetCompletion('error(${1})', { label: 'error', type: 'method', detail: 'خطا در کنسول', boost: 10 }),
    snippetCompletion('info(${1})', { label: 'info', type: 'method', detail: 'اطلاعات در کنسول', boost: 8 }),
    snippetCompletion('table(${1})', { label: 'table', type: 'method', detail: 'نمایش جدولی', boost: 7 }),
    snippetCompletion('clear()', { label: 'clear', type: 'method', detail: 'پاک کردن کنسول', boost: 6 }),
  ],
  Math: [
    snippetCompletion('floor(${1:x})', { label: 'floor', type: 'method', detail: 'number', boost: 11 }),
    snippetCompletion('ceil(${1:x})', { label: 'ceil', type: 'method', detail: 'number', boost: 10 }),
    snippetCompletion('round(${1:x})', { label: 'round', type: 'method', detail: 'number', boost: 11 }),
    snippetCompletion('random()', { label: 'random', type: 'method', detail: '0..1', boost: 12 }),
    snippetCompletion('max(${1:a}, ${2:b})', { label: 'max', type: 'method', detail: 'number', boost: 10 }),
    snippetCompletion('min(${1:a}, ${2:b})', { label: 'min', type: 'method', detail: 'number', boost: 10 }),
    snippetCompletion('abs(${1:x})', { label: 'abs', type: 'method', detail: 'number', boost: 9 }),
    snippetCompletion('pow(${1:base}, ${2:exp})', { label: 'pow', type: 'method', detail: 'number' }),
    snippetCompletion('sqrt(${1:x})', { label: 'sqrt', type: 'method', detail: 'number' }),
    snippetCompletion('trunc(${1:x})', { label: 'trunc', type: 'method', detail: 'number' }),
    { label: 'PI', type: 'constant', detail: '3.141592653589793' },
  ],
  JSON: [
    snippetCompletion('stringify(${1:value}, null, 2)', { label: 'stringify', type: 'method', detail: 'string', boost: 12 }),
    snippetCompletion('parse(${1:text})', { label: 'parse', type: 'method', detail: 'any', boost: 12 }),
  ],
  Object: [
    snippetCompletion('keys(${1:obj})', { label: 'keys', type: 'method', detail: 'string[]', boost: 12 }),
    snippetCompletion('values(${1:obj})', { label: 'values', type: 'method', detail: 'unknown[]', boost: 11 }),
    snippetCompletion('entries(${1:obj})', { label: 'entries', type: 'method', detail: '[string, unknown][]', boost: 11 }),
    snippetCompletion('assign({}, ${1:source})', { label: 'assign', type: 'method', detail: 'target', boost: 9 }),
    snippetCompletion('fromEntries(${1:entries})', { label: 'fromEntries', type: 'method', detail: 'Record' }),
    snippetCompletion('freeze(${1:obj})', { label: 'freeze', type: 'method', detail: 'Readonly<T>' }),
    snippetCompletion('hasOwn(${1:obj}, "${2:key}")', { label: 'hasOwn', type: 'method', detail: 'boolean' }),
  ],
  Array: [
    snippetCompletion('isArray(${1:value})', { label: 'isArray', type: 'method', detail: 'boolean', boost: 12 }),
    snippetCompletion('from(${1:iterable})', { label: 'from', type: 'method', detail: 'T[]', boost: 10 }),
    snippetCompletion('of(${1})', { label: 'of', type: 'method', detail: 'T[]' }),
  ],
  Promise: [
    snippetCompletion('all([${1}])', { label: 'all', type: 'method', detail: 'Promise<T[]>', boost: 12 }),
    snippetCompletion('allSettled([${1}])', { label: 'allSettled', type: 'method', detail: 'Promise<Result[]>' }),
    snippetCompletion('race([${1}])', { label: 'race', type: 'method', detail: 'Promise<T>' }),
    snippetCompletion('resolve(${1})', { label: 'resolve', type: 'method', detail: 'Promise<T>' }),
    snippetCompletion('reject(${1})', { label: 'reject', type: 'method', detail: 'Promise<never>' }),
  ],
  localStorage: [
    snippetCompletion('getItem("${1:key}")', { label: 'getItem', type: 'method', detail: 'string | null', boost: 12 }),
    snippetCompletion('setItem("${1:key}", ${2:value})', { label: 'setItem', type: 'method', detail: 'void', boost: 12 }),
    snippetCompletion('removeItem("${1:key}")', { label: 'removeItem', type: 'method', detail: 'void', boost: 10 }),
    snippetCompletion('clear()', { label: 'clear', type: 'method', detail: 'void' }),
  ],
  sessionStorage: [
    snippetCompletion('getItem("${1:key}")', { label: 'getItem', type: 'method', detail: 'string | null', boost: 12 }),
    snippetCompletion('setItem("${1:key}", ${2:value})', { label: 'setItem', type: 'method', detail: 'void', boost: 12 }),
    snippetCompletion('removeItem("${1:key}")', { label: 'removeItem', type: 'method', detail: 'void', boost: 10 }),
    snippetCompletion('clear()', { label: 'clear', type: 'method', detail: 'void' }),
  ],
  window: [
    snippetCompletion('alert(${1:"پیام"})', { label: 'alert', type: 'method', detail: 'پنجره پیام', boost: 10 }),
    snippetCompletion('confirm(${1:"آیا مطمئن هستید؟"})', { label: 'confirm', type: 'method', detail: 'boolean', boost: 10 }),
    snippetCompletion('prompt(${1:"نام خود را وارد کنید:"}, ${2:""})', { label: 'prompt', type: 'method', detail: 'string | null', boost: 10 }),
    snippetCompletion('addEventListener("${1:resize}", (${2:e}) => {\n  ${3}\n})', { label: 'addEventListener', type: 'method', detail: 'void' }),
    snippetCompletion('setTimeout(() => {\n  ${1}\n}, ${2:1000})', { label: 'setTimeout', type: 'method', detail: 'number' }),
    snippetCompletion('setInterval(() => {\n  ${1}\n}, ${2:1000})', { label: 'setInterval', type: 'method', detail: 'number' }),
    { label: 'location', type: 'property', detail: 'Location' },
    { label: 'innerWidth', type: 'property', detail: 'number' },
    { label: 'innerHeight', type: 'property', detail: 'number' },
    { label: 'localStorage', type: 'property', detail: 'Storage' },
  ],
  Date: [
    snippetCompletion('now()', { label: 'now', type: 'method', detail: 'number (ms)', boost: 12 }),
    snippetCompletion('parse("${1}")', { label: 'parse', type: 'method', detail: 'number' }),
  ],
  Number: [
    snippetCompletion('isNaN(${1:val})', { label: 'isNaN', type: 'method', detail: 'boolean', boost: 10 }),
    snippetCompletion('isInteger(${1:val})', { label: 'isInteger', type: 'method', detail: 'boolean', boost: 10 }),
    snippetCompletion('parseInt(${1:str}, 10)', { label: 'parseInt', type: 'method', detail: 'number' }),
    snippetCompletion('parseFloat(${1:str})', { label: 'parseFloat', type: 'method', detail: 'number' }),
  ],
};

const JS_COMMON_INSTANCE_MEMBERS: Completion[] = [
  // Array methods
  snippetCompletion('map((${1:item}) => ${2})', { label: 'map', type: 'method', detail: 'Array.map', boost: 12 }),
  snippetCompletion('filter((${1:item}) => ${2})', { label: 'filter', type: 'method', detail: 'Array.filter', boost: 12 }),
  snippetCompletion('forEach((${1:item}) => {\n  ${2}\n})', { label: 'forEach', type: 'method', detail: 'Array.forEach', boost: 11 }),
  snippetCompletion('reduce((${1:acc}, ${2:item}) => ${3}, ${4:0})', { label: 'reduce', type: 'method', detail: 'Array.reduce', boost: 10 }),
  snippetCompletion('find((${1:item}) => ${2})', { label: 'find', type: 'method', detail: 'Array.find', boost: 10 }),
  snippetCompletion('some((${1:item}) => ${2})', { label: 'some', type: 'method', detail: 'Array.some', boost: 8 }),
  snippetCompletion('every((${1:item}) => ${2})', { label: 'every', type: 'method', detail: 'Array.every', boost: 8 }),
  snippetCompletion('includes(${1:value})', { label: 'includes', type: 'method', detail: 'boolean', boost: 10 }),
  snippetCompletion('indexOf(${1:value})', { label: 'indexOf', type: 'method', detail: 'number' }),
  snippetCompletion('push(${1:item})', { label: 'push', type: 'method', detail: 'Array.push', boost: 10 }),
  snippetCompletion('pop()', { label: 'pop', type: 'method', detail: 'Array.pop' }),
  snippetCompletion('slice(${1:0}, ${2})', { label: 'slice', type: 'method', detail: 'Array / String' }),
  snippetCompletion('splice(${1:index}, ${2:1})', { label: 'splice', type: 'method', detail: 'Array.splice' }),
  snippetCompletion('sort((a, b) => ${1:a - b})', { label: 'sort', type: 'method', detail: 'Array.sort' }),
  snippetCompletion('join("${1:, }")', { label: 'join', type: 'method', detail: 'string' }),
  snippetCompletion('flat(${1:1})', { label: 'flat', type: 'method', detail: 'Array.flat' }),
  { label: 'length', type: 'property', detail: 'number', boost: 12 },

  // String methods
  snippetCompletion('trim()', { label: 'trim', type: 'method', detail: 'String.trim', boost: 9 }),
  snippetCompletion('split("${1: }")', { label: 'split', type: 'method', detail: 'string[]', boost: 9 }),
  snippetCompletion('replace(${1:search}, ${2:replacement})', { label: 'replace', type: 'method', detail: 'string' }),
  snippetCompletion('replaceAll(${1:search}, ${2:replacement})', { label: 'replaceAll', type: 'method', detail: 'string' }),
  snippetCompletion('startsWith("${1}")', { label: 'startsWith', type: 'method', detail: 'boolean' }),
  snippetCompletion('endsWith("${1}")', { label: 'endsWith', type: 'method', detail: 'boolean' }),
  snippetCompletion('toLowerCase()', { label: 'toLowerCase', type: 'method', detail: 'string' }),
  snippetCompletion('toUpperCase()', { label: 'toUpperCase', type: 'method', detail: 'string' }),
  snippetCompletion('toLocaleString("${1:fa-IR}")', { label: 'toLocaleString', type: 'method', detail: 'string' }),

  // DOM Element methods & properties
  snippetCompletion('addEventListener("${1:click}", (${2:e}) => {\n  ${3}\n})', { label: 'addEventListener', type: 'method', detail: 'DOM Event', boost: 12 }),
  snippetCompletion('querySelector("${1}")', { label: 'querySelector', type: 'method', detail: 'Element | null', boost: 9 }),
  snippetCompletion('querySelectorAll("${1}")', { label: 'querySelectorAll', type: 'method', detail: 'NodeList' }),
  { label: 'classList', type: 'property', detail: 'DOMTokenList', boost: 11 },
  { label: 'textContent', type: 'property', detail: 'string', boost: 11 },
  { label: 'innerHTML', type: 'property', detail: 'string', boost: 10 },
  { label: 'style', type: 'property', detail: 'CSSStyleDeclaration', boost: 10 },
  { label: 'value', type: 'property', detail: 'string', boost: 10 },
  { label: 'checked', type: 'property', detail: 'boolean' },
  { label: 'dataset', type: 'property', detail: 'DOMStringMap' },
  snippetCompletion('setAttribute("${1:name}", "${2:value}")', { label: 'setAttribute', type: 'method', detail: 'void' }),
  snippetCompletion('getAttribute("${1:name}")', { label: 'getAttribute', type: 'method', detail: 'string | null' }),
  snippetCompletion('appendChild(${1:node})', { label: 'appendChild', type: 'method', detail: 'Node' }),
  snippetCompletion('append(${1:node})', { label: 'append', type: 'method', detail: 'void' }),
  snippetCompletion('remove()', { label: 'remove', type: 'method', detail: 'void' }),
  snippetCompletion('focus()', { label: 'focus', type: 'method', detail: 'void' }),
  snippetCompletion('preventDefault()', { label: 'preventDefault', type: 'method', detail: 'Event', boost: 9 }),
  { label: 'target', type: 'property', detail: 'EventTarget' },

  // classList / Promise / Response helpers
  snippetCompletion('add("${1:className}")', { label: 'add', type: 'method', detail: 'DOMTokenList / Set' }),
  snippetCompletion('toggle("${1:className}")', { label: 'toggle', type: 'method', detail: 'DOMTokenList' }),
  snippetCompletion('contains("${1:className}")', { label: 'contains', type: 'method', detail: 'boolean' }),
  snippetCompletion('then((${1:res}) => {\n  ${2}\n})', { label: 'then', type: 'method', detail: 'Promise.then' }),
  snippetCompletion('catch((${1:err}) => {\n  ${2}\n})', { label: 'catch', type: 'method', detail: 'Promise.catch' }),
  snippetCompletion('json()', { label: 'json', type: 'method', detail: 'Promise<any>' }),
];

const JS_GLOBALS_AND_SNIPPETS: Completion[] = [
  // Snippets
  snippetCompletion('console.log(${1});', { label: 'clg', type: 'keyword', detail: 'console.log(...)', boost: 15 }),
  snippetCompletion('function ${1:name}(${2:params}) {\n  ${3}\n}', { label: 'fn', type: 'keyword', detail: 'تعریف تابع', boost: 12 }),
  snippetCompletion('const ${1:name} = (${2:params}) => {\n  ${3}\n};', { label: 'afn', type: 'keyword', detail: 'Arrow Function', boost: 12 }),
  snippetCompletion('if (${1:condition}) {\n  ${2}\n}', { label: 'if', type: 'keyword', detail: 'شرط if', boost: 10 }),
  snippetCompletion('if (${1:condition}) {\n  ${2}\n} else {\n  ${3}\n}', { label: 'ife', type: 'keyword', detail: 'شرط if / else', boost: 10 }),
  snippetCompletion('for (let ${1:i} = 0; ${1:i} < ${2:length}; ${1:i}++) {\n  ${3}\n}', { label: 'for', type: 'keyword', detail: 'حلقه for', boost: 10 }),
  snippetCompletion('for (const ${1:item} of ${2:items}) {\n  ${3}\n}', { label: 'forof', type: 'keyword', detail: 'حلقه for...of', boost: 10 }),
  snippetCompletion('try {\n  ${1}\n} catch (${2:error}) {\n  console.error(${2:error});\n}', { label: 'try', type: 'keyword', detail: 'try / catch', boost: 10 }),
  snippetCompletion('${1:element}.addEventListener("${2:click}", (${3:e}) => {\n  ${4}\n});', { label: 'ael', type: 'keyword', detail: 'addEventListener', boost: 11 }),

  // Browser & ES2024 Globals
  { label: 'document', type: 'variable', detail: 'Document API', boost: 12 },
  { label: 'window', type: 'variable', detail: 'Window API', boost: 11 },
  { label: 'console', type: 'variable', detail: 'Console API', boost: 12 },
  { label: 'Math', type: 'class', detail: 'ES Math', boost: 10 },
  { label: 'JSON', type: 'class', detail: 'JSON.parse / stringify', boost: 10 },
  { label: 'Object', type: 'class', detail: 'ES Object', boost: 9 },
  { label: 'Array', type: 'class', detail: 'ES Array', boost: 9 },
  { label: 'String', type: 'class', detail: 'ES String', boost: 8 },
  { label: 'Number', type: 'class', detail: 'ES Number', boost: 8 },
  { label: 'Boolean', type: 'class', detail: 'ES Boolean' },
  { label: 'Promise', type: 'class', detail: 'ES Promise', boost: 9 },
  { label: 'Set', type: 'class', detail: 'ES Set' },
  { label: 'Map', type: 'class', detail: 'ES Map' },
  { label: 'Date', type: 'class', detail: 'ES Date', boost: 8 },
  { label: 'RegExp', type: 'class', detail: 'ES RegExp' },
  { label: 'URL', type: 'class', detail: 'Web URL API' },
  { label: 'FormData', type: 'class', detail: 'Web FormData API' },
  { label: 'localStorage', type: 'variable', detail: 'Web Storage', boost: 9 },
  { label: 'sessionStorage', type: 'variable', detail: 'Web Storage' },
  snippetCompletion('fetch("${1:https://...}")', { label: 'fetch', type: 'function', detail: 'Promise<Response>', boost: 10 }),
  snippetCompletion('setTimeout(() => {\n  ${1}\n}, ${2:1000})', { label: 'setTimeout', type: 'function', detail: 'Timer', boost: 9 }),
  snippetCompletion('setInterval(() => {\n  ${1}\n}, ${2:1000})', { label: 'setInterval', type: 'function', detail: 'Interval', boost: 8 }),
  snippetCompletion('clearTimeout(${1:id})', { label: 'clearTimeout', type: 'function', detail: 'void' }),
  snippetCompletion('clearInterval(${1:id})', { label: 'clearInterval', type: 'function', detail: 'void' }),
  snippetCompletion('alert(${1:"سلام دنیا!"})', { label: 'alert', type: 'function', detail: 'نمایش پیام', boost: 9 }),
  snippetCompletion('confirm(${1:"آیا ادامه می‌دهید؟"})', { label: 'confirm', type: 'function', detail: 'تاییدیه (boolean)', boost: 9 }),
  snippetCompletion('prompt(${1:"مقدار را وارد کنید:"}, ${2:""})', { label: 'prompt', type: 'function', detail: 'دریافت ورودی (string | null)', boost: 9 }),
  snippetCompletion('parseInt(${1:str}, 10)', { label: 'parseInt', type: 'function', detail: 'number' }),
  snippetCompletion('parseFloat(${1:str})', { label: 'parseFloat', type: 'function', detail: 'number' }),
  { label: 'const', type: 'keyword', detail: 'ES6 variable' },
  { label: 'let', type: 'keyword', detail: 'ES6 variable' },
  { label: 'async', type: 'keyword', detail: 'async function' },
  { label: 'await', type: 'keyword', detail: 'await Promise' },
  { label: 'return', type: 'keyword', detail: 'return statement' },

  // Common React Hooks (helpful inside JSX/TSX sandboxes)
  snippetCompletion('const [${1:state}, set${1:State}] = useState(${2:initial});', { label: 'useState', type: 'function', detail: 'React Hook', boost: 9 }),
  snippetCompletion('useEffect(() => {\n  ${1}\n}, [${2}]);', { label: 'useEffect', type: 'function', detail: 'React Hook', boost: 9 }),
  snippetCompletion('const ${1:value} = useMemo(() => ${2}, [${3}]);', { label: 'useMemo', type: 'function', detail: 'React Hook' }),
  snippetCompletion('const ${1:fn} = useCallback((${2}) => {\n  ${3}\n}, [${4}]);', { label: 'useCallback', type: 'function', detail: 'React Hook' }),
  snippetCompletion('const ${1:ref} = useRef(${2:null});', { label: 'useRef', type: 'function', detail: 'React Hook' }),
];

export function jsCompletionSource(context: CompletionContext): CompletionResult | null {
  // Support Tailwind IntelliSense inside JSX className="..."
  const tw = tailwindCompletionSource(context);
  if (tw) return tw;

  // Dot-member access: `document.qu` or `items.ma`
  const memberMatch = context.matchBefore(/([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)?/);
  if (memberMatch) {
    const dotIdx = memberMatch.text.indexOf('.');
    const receiver = memberMatch.text.slice(0, dotIdx);
    const propPrefix = memberMatch.text.slice(dotIdx + 1);
    const from = memberMatch.from + dotIdx + 1;
    const members = JS_RECEIVER_MEMBERS[receiver] || JS_COMMON_INSTANCE_MEMBERS;

    return {
      from,
      options: members,
      validFor: /^[A-Za-z_$][\w$]*$/,
      ...(propPrefix ? {} : {}),
    };
  }

  const word = context.matchBefore(/[A-Za-z_$][\w$]*/);
  if (!word && !context.explicit) return null;

  return {
    from: word ? word.from : context.pos,
    options: JS_GLOBALS_AND_SNIPPETS,
    validFor: /^[A-Za-z_$][\w$]*$/,
  };
}

// ---------------------------------------------------------------------------
// 4. Modern CSS Properties & Values Completion Source
// ---------------------------------------------------------------------------

const CSS_MODERN_PROPERTIES: Completion[] = [
  snippetCompletion('display: ${1:flex};', { label: 'display', type: 'property', detail: 'flex / grid / block', boost: 12 }),
  snippetCompletion('flex-direction: ${1:column};', { label: 'flex-direction', type: 'property', detail: 'row | column', boost: 10 }),
  snippetCompletion('justify-content: ${1:center};', { label: 'justify-content', type: 'property', detail: 'flex alignment', boost: 10 }),
  snippetCompletion('align-items: ${1:center};', { label: 'align-items', type: 'property', detail: 'cross-axis alignment', boost: 10 }),
  snippetCompletion('gap: ${1:1rem};', { label: 'gap', type: 'property', detail: 'flex/grid gap', boost: 11 }),
  snippetCompletion('grid-template-columns: repeat(${1:3}, minmax(0, 1fr));', { label: 'grid-template-columns', type: 'property', detail: 'CSS Grid columns', boost: 10 }),
  snippetCompletion('place-items: ${1:center};', { label: 'place-items', type: 'property', detail: 'align & justify', boost: 8 }),
  snippetCompletion('backdrop-filter: blur(${1:12px});', { label: 'backdrop-filter', type: 'property', detail: 'glassmorphism', boost: 9 }),
  snippetCompletion('aspect-ratio: ${1:16 / 9};', { label: 'aspect-ratio', type: 'property', detail: 'width / height ratio', boost: 9 }),
  snippetCompletion('border-radius: ${1:12px};', { label: 'border-radius', type: 'property', detail: 'rounded corners', boost: 10 }),
  snippetCompletion('box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.15);', { label: 'box-shadow', type: 'property', detail: 'elevation shadow', boost: 9 }),
  snippetCompletion('transition: ${1:all} ${2:200ms} ease;', { label: 'transition', type: 'property', detail: 'smooth animation', boost: 9 }),
  snippetCompletion('transform: ${1:translateY(-2px)};', { label: 'transform', type: 'property', detail: '2D/3D transform', boost: 8 }),
  snippetCompletion('object-fit: ${1:cover};', { label: 'object-fit', type: 'property', detail: 'image fit', boost: 8 }),
  snippetCompletion('background-color: ${1:#0f172a};', { label: 'background-color', type: 'property', detail: 'color', boost: 9 }),
  snippetCompletion('color: ${1:#ffffff};', { label: 'color', type: 'property', detail: 'text color', boost: 9 }),
  snippetCompletion('padding: ${1:1rem};', { label: 'padding', type: 'property', detail: 'inner spacing', boost: 9 }),
  snippetCompletion('margin: ${1:0 auto};', { label: 'margin', type: 'property', detail: 'outer spacing', boost: 9 }),
  snippetCompletion('position: ${1:relative};', { label: 'position', type: 'property', detail: 'positioning', boost: 8 }),
  snippetCompletion('z-index: ${1:10};', { label: 'z-index', type: 'property', detail: 'stack order', boost: 7 }),
  snippetCompletion('overflow: ${1:hidden};', { label: 'overflow', type: 'property', detail: 'scroll / hidden', boost: 8 }),
  snippetCompletion('cursor: ${1:pointer};', { label: 'cursor', type: 'property', detail: 'mouse cursor', boost: 8 }),
];

const CSS_PROPERTY_VALUES: Record<string, Completion[]> = {
  display: [
    { label: 'flex', type: 'keyword', detail: 'Flexbox container', boost: 12 },
    { label: 'inline-flex', type: 'keyword', boost: 9 },
    { label: 'grid', type: 'keyword', detail: 'CSS Grid container', boost: 12 },
    { label: 'block', type: 'keyword', boost: 8 },
    { label: 'inline-block', type: 'keyword', boost: 7 },
    { label: 'none', type: 'keyword', boost: 8 },
  ],
  'flex-direction': [
    { label: 'row', type: 'keyword', boost: 10 },
    { label: 'column', type: 'keyword', boost: 10 },
    { label: 'row-reverse', type: 'keyword' },
    { label: 'column-reverse', type: 'keyword' },
  ],
  'justify-content': [
    { label: 'center', type: 'keyword', boost: 12 },
    { label: 'space-between', type: 'keyword', boost: 12 },
    { label: 'flex-start', type: 'keyword', boost: 8 },
    { label: 'flex-end', type: 'keyword', boost: 8 },
    { label: 'space-around', type: 'keyword' },
    { label: 'space-evenly', type: 'keyword' },
  ],
  'align-items': [
    { label: 'center', type: 'keyword', boost: 12 },
    { label: 'flex-start', type: 'keyword', boost: 8 },
    { label: 'flex-end', type: 'keyword', boost: 8 },
    { label: 'stretch', type: 'keyword' },
    { label: 'baseline', type: 'keyword' },
  ],
  position: [
    { label: 'relative', type: 'keyword', boost: 10 },
    { label: 'absolute', type: 'keyword', boost: 10 },
    { label: 'fixed', type: 'keyword', boost: 8 },
    { label: 'sticky', type: 'keyword', boost: 8 },
    { label: 'static', type: 'keyword' },
  ],
  overflow: [
    { label: 'hidden', type: 'keyword', boost: 10 },
    { label: 'auto', type: 'keyword', boost: 10 },
    { label: 'scroll', type: 'keyword' },
    { label: 'visible', type: 'keyword' },
    { label: 'clip', type: 'keyword' },
  ],
  'object-fit': [
    { label: 'cover', type: 'keyword', boost: 10 },
    { label: 'contain', type: 'keyword', boost: 10 },
    { label: 'fill', type: 'keyword' },
  ],
  cursor: [
    { label: 'pointer', type: 'keyword', boost: 12 },
    { label: 'default', type: 'keyword' },
    { label: 'not-allowed', type: 'keyword' },
    { label: 'grab', type: 'keyword' },
  ],
};

const CSS_VALUE_FUNCTIONS: Completion[] = [
  snippetCompletion('var(--${1:token})', { label: 'var()', type: 'function', detail: 'CSS custom property', boost: 10 }),
  snippetCompletion('clamp(${1:1rem}, ${2:2vw}, ${3:2rem})', { label: 'clamp()', type: 'function', detail: 'fluid sizing', boost: 9 }),
  snippetCompletion('calc(${1:100%} - ${2:2rem})', { label: 'calc()', type: 'function', detail: 'CSS calculation', boost: 9 }),
  snippetCompletion('linear-gradient(${1:135deg}, ${2:#042A1B}, ${3:#10b981})', { label: 'linear-gradient()', type: 'function', detail: 'gradient', boost: 8 }),
  snippetCompletion('rgba(${1:15}, ${2:23}, ${3:42}, ${4:0.8})', { label: 'rgba()', type: 'function', detail: 'color with alpha', boost: 8 }),
];

export function cssExtraCompletionSource(context: CompletionContext): CompletionResult | null {
  const line = context.state.doc.lineAt(context.pos);
  const before = line.text.slice(0, context.pos - line.from);

  // Value position: `display: fl`
  const valueMatch = /([a-z-]+)\s*:\s*([^;{}]*)$/.exec(before);
  if (valueMatch) {
    const prop = valueMatch[1].toLowerCase();
    const tokenMatch = /([\w-]*)$/.exec(valueMatch[2]);
    const token = tokenMatch ? tokenMatch[1] : '';
    if (!token && !context.explicit) return null;

    const specific = CSS_PROPERTY_VALUES[prop] || [];
    const options = [...specific, ...CSS_VALUE_FUNCTIONS];
    return {
      from: context.pos - token.length,
      options,
      validFor: /^[\w-]*$/,
    };
  }

  // Property name position
  const propWord = context.matchBefore(/[a-z][\w-]*/);
  if (!propWord && !context.explicit) return null;

  return {
    from: propWord ? propWord.from : context.pos,
    options: CSS_MODERN_PROPERTIES,
    validFor: /^[a-z][\w-]*$/,
  };
}

// ---------------------------------------------------------------------------
// 5. Unified CodeMirror 6 Extension Factory (Selection Fix + IntelliSense)
// ---------------------------------------------------------------------------

export interface TechaCodeMirrorOptions {
  language?: string;
  filePath?: string;
  fontSize?: number;
  wordWrap?: boolean;
  placeholder?: string;
  lineHeight?: string;
  contentPadding?: string;
  onRun?: () => void;
  onFormat?: () => void;
}

export function createTechaCodeMirrorExtensions(options: TechaCodeMirrorOptions): Extension[] {
  const {
    language,
    filePath,
    fontSize = 13,
    wordWrap = false,
    placeholder,
    lineHeight = '1.6',
    contentPadding,
    onRun,
    onFormat,
  } = options;

  const normalizedLang = (language || '').trim().toLowerCase();
  const ext = (filePath || '').split('.').pop()?.toLowerCase() || '';
  const key = normalizedLang || ext;

  const languageExtensions: Extension[] = [];

  if (key === 'html' || key === 'htm' || key === 'xml' || key === 'svg') {
    languageExtensions.push(
      html({ autoCloseTags: true, matchClosingTags: true }),
      htmlLanguage.data.of({ autocomplete: htmlExtraCompletionSource }),
      cssLanguage.data.of({ autocomplete: cssExtraCompletionSource }),
      javascriptLanguage.data.of({ autocomplete: jsCompletionSource })
    );
  } else if (key === 'css' || key === 'scss' || key === 'sass' || key === 'less') {
    languageExtensions.push(
      css(),
      cssLanguage.data.of({ autocomplete: cssExtraCompletionSource })
    );
  } else if (key === 'sql' || key === 'postgres' || key === 'postgresql' || key === 'mysql') {
    languageExtensions.push(sql());
  } else if (key === 'ts' || key === 'tsx' || key === 'typescript') {
    languageExtensions.push(
      javascript({ jsx: true, typescript: true }),
      typescriptLanguage.data.of({ autocomplete: jsCompletionSource }),
      tsxLanguage.data.of({ autocomplete: jsCompletionSource })
    );
  } else if (
    key === 'js' ||
    key === 'jsx' ||
    key === 'javascript' ||
    key === 'json' ||
    !normalizedLang
  ) {
    languageExtensions.push(
      javascript({ jsx: true, typescript: false }),
      javascriptLanguage.data.of({ autocomplete: jsCompletionSource }),
      jsxLanguage.data.of({ autocomplete: jsCompletionSource })
    );
  }

  const techaTheme = EditorView.theme(
    {
      '&': {
        height: '100%',
        maxHeight: '100%',
        fontSize: `${fontSize}px`,
        backgroundColor: '#0d131a',
        color: '#e2e8f0',
        direction: 'ltr',
        textAlign: 'left',
      },
      '.cm-scroller': {
        overflow: 'auto',
        direction: 'ltr',
        textAlign: 'left',
        fontFamily: 'var(--font-mono), ui-monospace, SFMono-Regular, Menlo, monospace',
        lineHeight,
      },
      '.cm-content': {
        direction: 'ltr',
        textAlign: 'left',
        caretColor: '#7AE36A',
        ...(contentPadding ? { padding: contentPadding } : {}),
      },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: '#7AE36A',
      },
      '.cm-line': {
        direction: 'ltr',
        textAlign: 'left',
      },
      '.cm-gutters': {
        backgroundColor: '#0a0f15',
        borderRight: '1px solid rgba(30, 41, 59, 0.9)',
        color: '#64748b',
        direction: 'ltr',
        minWidth: '40px',
      },
      '.cm-activeLineGutter': {
        backgroundColor: 'rgba(56, 189, 248, 0.1)',
        color: '#7dd3fc',
      },
      '.cm-activeLine': {
        backgroundColor: 'rgba(148, 163, 184, 0.06)',
      },
      '.cm-selectionBackground': {
        backgroundColor: 'rgba(56, 189, 248, 0.18)',
      },
      '&.cm-focused .cm-selectionBackground': {
        backgroundColor: 'rgba(56, 189, 248, 0.3)',
      },
      '.cm-selectionMatch': {
        backgroundColor: 'rgba(56, 189, 248, 0.16)',
      },
      '.cm-placeholder': {
        color: '#475569',
        fontStyle: 'italic',
      },
    },
    { dark: true }
  );

  const shortcutBindings = [
    ...closeBracketsKeymap,
    ...completionKeymap,
    {
      key: 'Ctrl-Space',
      run: startCompletion,
    },
    {
      key: 'Mod-s',
      preventDefault: true,
      run: () => {
        onFormat?.();
        return true;
      },
    },
  ];

  if (onRun) {
    shortcutBindings.push({
      key: 'Mod-Enter',
      run: () => {
        onRun();
        return true;
      },
    });
  }

  const extensions: Extension[] = [
    ...languageExtensions,
    drawSelection(),
    closeBrackets(),
    autocompletion({
      activateOnTyping: true,
      maxRenderedOptions: 25,
      icons: true,
      closeOnBlur: true,
    }),
    tooltips({
      parent: typeof document !== 'undefined' ? document.body : undefined,
    }),
    techaTheme,
    keymap.of(shortcutBindings),
  ];

  if (wordWrap) {
    extensions.push(EditorView.lineWrapping);
  }
  if (placeholder) {
    extensions.push(cmPlaceholder(placeholder));
  }

  return extensions;
}
