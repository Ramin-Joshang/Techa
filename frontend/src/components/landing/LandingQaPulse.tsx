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
    title: 'پرسش و پاسخ دقیقاً زیر هر درس',
    desc: 'سوالات مرتبط با همان درس و خط کد خودکار دسته‌بندی می‌شوند تا سریع به جواب برسی.',
  },
  {
    icon: Compass,
    title: 'پرسش‌های پیش از خرید در صفحه دوره',
    desc: 'قبل از ثبت‌نام، دیدگاه دانشجویان و پاسخ‌های شفاف مدرس درباره دوره را بررسی کن.',
  },
  {
    icon: MessageSquareText,
    title: 'مرکز عمومی پرسش و پاسخ برنامه‌نویسی',
    desc: 'سوالات آزاد، چالش‌های پروژه واقعی و جستجوی هوشمند در پاسخ‌های حل‌شده.',
  },
];

export default function LandingQaPulse({ items }: LandingQaPulseProps) {
  const hasLiveQa = items.length > 0;

  return (
    <section
      aria-label="انجمن پرسش و پاسخ یکپارچه تکا"
      className="relative bg-[#03140d] py-16 text-white sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
          {/* Intro Column */}
          <div className="lg:col-span-5">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-[#7AE36A]">
              <MessageSquareText className="h-4 w-4" />
              <span>پرسش و پاسخ یکپارچه</span>
            </div>
            <h2 className="mt-2.5 text-balance text-2xl font-black leading-tight text-white sm:text-4xl">
              هیچ‌وقت روی یک خطای ساده متوقف نمی‌مانی
            </h2>
            <p className="mt-3 text-sm leading-7 text-emerald-50/75 sm:text-[15px]">
              یک موتور واحد پرسش و پاسخ که زیر هر درس، داخل صفحه دوره‌ها و در مرکز عمومی Q&amp;A با
              حریم خصوصی هوشمند برای درس‌های خریداری‌شده در دسترس است.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href="/qa"
                className="inline-flex items-center gap-2 rounded-2xl border border-[#7AE36A]/40 bg-[#7AE36A]/12 px-5 py-3 text-xs font-extrabold text-[#9cf08e] transition-colors hover:bg-[#7AE36A] hover:text-[#042A1B]"
              >
                <span>ورود به مرکز پرسش و پاسخ</span>
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <Link
                href="/qa?ask=1"
                className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/[0.04] px-5 py-3 text-xs font-bold text-white transition-colors hover:border-white/30 hover:bg-white/[0.08]"
              >
                <span>طرح سوال جدید</span>
              </Link>
            </div>
          </div>

          {/* Feed or 3-View Showcase */}
          <div className="lg:col-span-7">
            {hasLiveQa ? (
              <div className="space-y-3">
                {items.map((q) => {
                  const isSolved = q.status === 'solved';
                  return (
                    <Link
                      key={q.id}
                      href={`/qa/${q.slug}`}
                      className="group block rounded-2xl border border-white/10 bg-white/[0.035] p-5 backdrop-blur-md transition-all hover:border-[#7AE36A]/35 hover:bg-white/[0.06]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-lg border border-white/12 bg-black/30 px-2 py-0.5 font-semibold text-emerald-100/80">
                            {QA_SCOPE_LABELS[q.scope] || 'عمومی'}
                          </span>
                          {isSolved && (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-[#7AE36A]/30 bg-[#7AE36A]/12 px-2 py-0.5 font-bold text-[#7AE36A]">
                              <CheckCircle2 className="h-3 w-3" />
                              حل‌شده
                            </span>
                          )}
                          {q.hasInstructorReply && (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-sky-400/30 bg-sky-500/12 px-2 py-0.5 font-bold text-sky-200">
                              <ShieldCheck className="h-3 w-3" />
                              پاسخ استاد
                            </span>
                          )}
                        </div>
                        {q.courseTitle && (
                          <span className="truncate text-[10px] text-emerald-100/55">
                            {q.courseTitle}
                          </span>
                        )}
                      </div>

                      <h3 className="mt-3 text-sm font-extrabold leading-6 text-white transition-colors group-hover:text-[#9cf08e]">
                        {q.title}
                      </h3>

                      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 text-[11px] text-emerald-100/65">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-emerald-100/80">{q.author.name}</span>
                          {q.tags.slice(0, 3).map((tag) => (
                            <span
                              key={tag}
                              dir="ltr"
                              className="rounded-md bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-emerald-200/75"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                        <div className="flex items-center gap-3 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <ThumbsUp className="h-3.5 w-3.5 text-[#7AE36A]/80" />
                            {formatPersianInt(q.upvotesCount)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MessageSquareText className="h-3.5 w-3.5 text-emerald-200/70" />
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
                      className="flex items-start gap-4 rounded-2xl border border-white/10 bg-white/[0.035] p-5 backdrop-blur-md transition-colors hover:border-[#7AE36A]/30"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#7AE36A]/25 bg-[#7AE36A]/10 text-[#7AE36A]">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-extrabold text-white">{surface.title}</h3>
                        <p className="mt-1.5 text-xs leading-6 text-emerald-100/70">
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
