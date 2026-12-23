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
    <section className="rounded-3xl border border-[#7AE36A]/25 bg-[#042A1B] text-white p-6 sm:p-8 lg:p-10 relative overflow-hidden shadow-2xl">
      <div className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-[#7AE36A]/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-16 h-64 w-64 rounded-full bg-emerald-400/10 blur-3xl" />

      <div className="relative grid lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-8 space-y-3.5">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[#7AE36A]">
            <Briefcase className="h-4 w-4" />
            <span>فاز پایانی: آمادگی مصاحبه و ورود به بازار کار</span>
          </div>

          <h2 className="text-xl sm:text-3xl font-black text-white leading-tight text-balance">
            بعد از اتمام نقشه راه، خودت را برای مصاحبه واقعی محک بزن
          </h2>

          <p className="text-xs sm:text-sm text-slate-200/85 max-w-2xl leading-7">
            بانک سوالات ۴ فازه تکا شامل سوالات غربالگری جونیور، تله‌های فنی میدلول، چالش‌های کدنویسی زنده در سندباکس ایزوله و شبیه‌ساز مصاحبه زمان‌دار است.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href="/interview-bank"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#7AE36A] hover:bg-[#6ad45a] text-[#042A1B] text-sm font-extrabold transition-colors"
            >
              <span>ورود به بانک سوالات مصاحبه</span>
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <Link
              href="/interview-bank/mock"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 text-white text-sm font-bold transition-colors"
            >
              <PlayCircle className="h-4 w-4 text-[#7AE36A]" />
              <span>شروع شبیه‌ساز مصاحبه</span>
            </Link>
          </div>
        </div>

        <div className="lg:col-span-4">
          <div className="rounded-2xl border border-white/15 bg-white/[0.06] backdrop-blur-md p-5 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5 font-bold text-white">
                <Sparkles className="h-3.5 w-3.5 text-[#7AE36A]" />
                <span>شاخص آمادگی مصاحبه شما</span>
              </span>
              <span className="font-black text-[#7AE36A] tabular-nums">
                {formatFaNumber(readiness?.readinessPercent ?? 0)}٪
              </span>
            </div>

            <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-l from-[#7AE36A] to-emerald-400 transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(0, readiness?.readinessPercent ?? 0))}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-300 tabular-nums pt-1">
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#7AE36A]" />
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
