'use client';

import React, { useState } from 'react';
import { CoursePublicDto } from '@techa/shared';
import {
  BookOpen,
  Code2,
  Cpu,
  FileCode2,
  Terminal,
  Database,
  Layers,
  Globe,
} from 'lucide-react';
import { resolvePublicMediaUrl } from '../../lib/format-duration';

interface CourseCoverMediaProps {
  title: string;
  slug?: string;
  coverStorageKey?: string | null;
  icon?: CoursePublicDto['icon'];
  className?: string;
}

const SLUG_THEMES: Array<{ match: string; gradient: string; accent: string; iconBg: string; label: string }> = [
  { match: 'react', gradient: 'from-emerald-50 via-teal-50/80 to-slate-50', accent: 'text-emerald-600', iconBg: 'bg-white border-emerald-200/80', label: 'text-emerald-700/70' },
  { match: 'next', gradient: 'from-slate-100 via-slate-50 to-white', accent: 'text-slate-900', iconBg: 'bg-white border-slate-200', label: 'text-slate-600' },
  { match: 'typescript', gradient: 'from-indigo-50 via-sky-50/80 to-slate-50', accent: 'text-indigo-600', iconBg: 'bg-white border-indigo-200/80', label: 'text-indigo-700/70' },
  { match: 'js', gradient: 'from-amber-50 via-yellow-50/70 to-slate-50', accent: 'text-amber-600', iconBg: 'bg-white border-amber-200/80', label: 'text-amber-700/70' },
  { match: 'css', gradient: 'from-sky-50 via-cyan-50/70 to-slate-50', accent: 'text-sky-600', iconBg: 'bg-white border-sky-200/80', label: 'text-sky-700/70' },
  { match: 'html', gradient: 'from-orange-50 via-amber-50/60 to-slate-50', accent: 'text-orange-600', iconBg: 'bg-white border-orange-200/80', label: 'text-orange-700/70' },
  { match: 'sql', gradient: 'from-violet-50 via-indigo-50/70 to-slate-50', accent: 'text-violet-600', iconBg: 'bg-white border-violet-200/80', label: 'text-violet-700/70' },
];

function getVisualTheme(slug?: string) {
  const lower = (slug || '').toLowerCase();
  return (
    SLUG_THEMES.find((item) => lower.includes(item.match)) || {
      gradient: 'from-emerald-50 via-slate-50 to-indigo-50/40',
      accent: 'text-emerald-600',
      iconBg: 'bg-white border-emerald-200/80',
      label: 'text-slate-500',
    }
  );
}

export function CourseFallbackIcon({
  icon,
  slug,
  className = 'w-8 h-8',
}: {
  icon?: CoursePublicDto['icon'];
  slug?: string;
  className?: string;
}) {
  const key = `${icon?.kind === 'system' ? icon.name : ''} ${slug || ''}`.toLowerCase();
  if (key.includes('node') || key.includes('express') || key.includes('server') || key.includes('terminal')) {
    return <Terminal className={className} />;
  }
  if (key.includes('database') || key.includes('sql') || key.includes('mongo')) {
    return <Database className={className} />;
  }
  if (key.includes('typescript') || key.includes('ts')) {
    return <FileCode2 className={className} />;
  }
  if (key.includes('react') || key.includes('next') || key.includes('js') || key.includes('code')) {
    return <Code2 className={className} />;
  }
  if (key.includes('layers') || key.includes('css') || key.includes('tailwind')) {
    return <Layers className={className} />;
  }
  if (key.includes('globe') || key.includes('html') || key.includes('web')) {
    return <Globe className={className} />;
  }
  if (key.includes('cpu') || key.includes('arch')) {
    return <Cpu className={className} />;
  }
  return <BookOpen className={className} />;
}

export default function CourseCoverMedia({
  title,
  slug,
  coverStorageKey,
  icon,
  className = 'h-44',
}: CourseCoverMediaProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const coverUrl = resolvePublicMediaUrl(coverStorageKey);
  const iconMediaUrl =
    icon?.kind === 'media' ? resolvePublicMediaUrl(icon.storageKey) : null;
  const theme = getVisualTheme(slug);

  if (coverUrl && !imgFailed) {
    return (
      <div className={`relative w-full overflow-hidden bg-slate-100 ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={coverUrl}
          alt={`تصویر دوره ${title}`}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/35 via-transparent to-transparent"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative w-full overflow-hidden bg-gradient-to-br ${theme.gradient} flex items-center justify-center ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(15,23,42,0.09) 1px, transparent 0)',
          backgroundSize: '20px 20px',
        }}
      />
      <div className="relative z-10 flex flex-col items-center gap-2 px-4 text-center">
        <div className={`flex h-14 w-14 items-center justify-center rounded-2xl border backdrop-blur-sm shadow-sm ${theme.iconBg} ${theme.accent}`}>
          {iconMediaUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={iconMediaUrl}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              className="w-8 h-8 object-contain rounded"
            />
          ) : (
            <CourseFallbackIcon icon={icon} slug={slug} className="w-7 h-7" />
          )}
        </div>
        {slug && (
          <span
            dir="ltr"
            className={`text-[11px] font-mono tracking-wider uppercase font-semibold ${theme.label}`}
          >
            {slug}
          </span>
        )}
      </div>
    </div>
  );
}
