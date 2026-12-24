'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Briefcase, CheckCircle2, PlayCircle, Sparkles } from 'lucide-react';
import { formatFaNumber, interviewClient } from '../../lib/interview-client';

export default function RoadmapInterviewCapstone() {
  const [readiness, setReadiness] = useState<{
    totalQuestions: number;
    masteredCount: number;
    readinessPercent: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await interviewClient.listQuestions({ limit: 1 });
        if (active) {
          setReadiness({
            totalQuestions: res.userSummary.totalQuestions,
            masteredCount: res.userSummary.masteredCount,
            readinessPercent: res.userSummary.readinessPercent,
          });
        }
      } catch {
        // Keep static high-converting CTA even if request fails
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="rounded-3xl border border-slate-200/90 bg-gradient-to-br from-violet-50/70 via-white to-slate-50 text-slate-900 p-6 sm:p-8 lg:p-10 relative overflow-hidden shadow-sm">
      <div className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-violet-200/35 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-16 h-64 w-64 rounded-full bg-emerald-100/40 blur-3xl" />

      <div className="relative grid lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-8 space-y-3.5">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold text-violet-700">
            <Briefcase className="h-4 w-4" />
            <span>فاز پایانی: آمادگی مصاحبه و ورود به بازار کار</span>
          </div>

          <h2 className="text-xl sm:text-3xl font-black text-slate-900 leading-tight text-balance">
            بعد از اتمام نقشه راه، خودت را برای مصاحبه واقعی محک بزن
          </h2>

          <p className="text-xs sm:text-sm text-slate-600 max-w-2xl leading-7">
            بانک سوالات ۴ فازه تکا شامل سوالات غربالگری جونیور، تله‌های فنی میدلول، چالش‌های کدنویسی زنده در سندباکس ایزوله و شبیه‌ساز مصاحبه زمان‌دار است.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href="/interview-bank"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-extrabold transition-colors shadow-sm"
            >
              <span>ورود به بانک سوالات مصاحبه</span>
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <Link
              href="/interview-bank/mock"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-bold transition-colors"
            >
              <PlayCircle className="h-4 w-4 text-violet-600" />
              <span>شروع شبیه‌ساز مصاحبه</span>
            </Link>
          </div>
        </div>

        <div className="lg:col-span-4">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 space-y-3 shadow-sm">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                <Sparkles className="h-3.5 w-3.5 text-violet-600" />
                <span>شاخص آمادگی مصاحبه شما</span>
              </span>
              <span className="font-black text-violet-700 tabular-nums">
                {formatFaNumber(readiness?.readinessPercent ?? 0)}٪
              </span>
            </div>

            <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-l from-violet-600 to-indigo-500 transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(0, readiness?.readinessPercent ?? 0))}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums pt-1">
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                <span>{formatFaNumber(readiness?.masteredCount ?? 0)} سوال مسلط شده</span>
              </span>
              <span>از {formatFaNumber(readiness?.totalQuestions ?? 0)} سوال</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
