import React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Compass,
  MessageSquareText,
  ShieldCheck,
  ThumbsUp,
} from 'lucide-react';
import type { LandingQaPulseItemDto } from '@techa/shared';
import { QA_SCOPE_LABELS } from '../../lib/qa-client';
import { formatPersianInt } from '../../lib/roadmaps-placement-client';

interface LandingQaPulseProps {
  items: LandingQaPulseItemDto[];
}

const QA_SURFACES = [
  {
    icon: BookOpen,
    iconTone: 'bg-blue-50 text-blue-600 border-blue-100',
    title: 'پرسش و پاسخ دقیقاً زیر هر درس',
    desc: 'سوالات مرتبط با همان درس و خط کد خودکار دسته‌بندی می‌شوند تا سریع به جواب برسی.',
  },
  {
    icon: Compass,
    iconTone: 'bg-indigo-50 text-indigo-600 border-indigo-100',
    title: 'پرسش‌های پیش از خرید در صفحه دوره',
    desc: 'قبل از ثبت‌نام، دیدگاه دانشجویان و پاسخ‌های شفاف مدرس درباره دوره را بررسی کن.',
  },
  {
    icon: MessageSquareText,
    iconTone: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    title: 'مرکز عمومی پرسش و پاسخ برنامه‌نویسی',
    desc: 'سوالات آزاد، چالش‌های پروژه واقعی و جستجوی هوشمند در پاسخ‌های حل‌شده.',
  },
];

export default function LandingQaPulse({ items }: LandingQaPulseProps) {
  const hasLiveQa = items.length > 0;

  return (
    <section
      aria-label="انجمن پرسش و پاسخ یکپارچه تکا"
      className="relative border-y border-slate-200/70 bg-slate-50/90 py-16 text-slate-900 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
          {/* Intro Column */}
          <div className="lg:col-span-5">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-indigo-600">
              <MessageSquareText className="h-4 w-4" />
              <span>پرسش و پاسخ یکپارچه</span>
            </div>
            <h2 className="mt-2.5 text-balance text-2xl font-black leading-[1.25] text-slate-900 sm:text-4xl">
              هیچ‌وقت روی یک خطای ساده متوقف نمی‌مانی
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-[15px]">
              یک موتور واحد پرسش و پاسخ که زیر هر درس، داخل صفحه دوره‌ها و در مرکز عمومی Q&amp;A با
              حریم خصوصی هوشمند برای درس‌های خریداری‌شده در دسترس است.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href="/qa"
                className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-xs font-bold text-white shadow-sm transition-colors hover:bg-slate-800"
              >
                <span>ورود به مرکز پرسش و پاسخ</span>
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <Link
                href="/qa?ask=1"
                className="inline-flex items-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-3 text-xs font-bold text-slate-800 transition-colors hover:border-indigo-300 hover:bg-indigo-50/40"
              >
                <span>طرح سوال جدید</span>
              </Link>
            </div>
          </div>

          {/* White Feed or 3-Surface Showcase */}
          <div className="lg:col-span-7">
            {hasLiveQa ? (
              <div className="space-y-3">
                {items.map((q) => {
                  const isSolved = q.status === 'solved';
                  return (
                    <Link
                      key={q.id}
                      href={`/qa/${q.slug}`}
                      className="group block rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)] transition-all hover:border-indigo-300 hover:shadow-md"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 font-semibold text-slate-700">
                            {QA_SCOPE_LABELS[q.scope] || 'عمومی'}
                          </span>
                          {isSolved && (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" />
                              حل‌شده
                            </span>
                          )}
                          {q.hasInstructorReply && (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-bold text-indigo-700">
                              <ShieldCheck className="h-3 w-3" />
                              پاسخ مدرس
                            </span>
                          )}
                        </div>
                        {q.courseTitle && (
                          <span className="truncate text-[10px] text-slate-500">
                            {q.courseTitle}
                          </span>
                        )}
                      </div>

                      <h3 className="mt-3 text-sm font-extrabold leading-6 text-slate-900 transition-colors group-hover:text-indigo-700">
                        {q.title}
                      </h3>

                      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-500">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-700">{q.author.name}</span>
                          {q.tags.slice(0, 3).map((tag) => (
                            <span
                              key={tag}
                              dir="ltr"
                              className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                        <div className="flex items-center gap-3 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <ThumbsUp className="h-3.5 w-3.5 text-slate-400" />
                            {formatPersianInt(q.upvotesCount)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MessageSquareText className="h-3.5 w-3.5 text-slate-400" />
                            {formatPersianInt(q.answersCount)} پاسخ
                          </span>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3.5">
                {QA_SURFACES.map((surface) => {
                  const Icon = surface.icon;
                  return (
                    <div
                      key={surface.title}
                      className="flex items-start gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)] transition-all hover:border-indigo-300 hover:shadow-md"
                    >
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${surface.iconTone}`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-extrabold text-slate-900">{surface.title}</h3>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {surface.desc}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
