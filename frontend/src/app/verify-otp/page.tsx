import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import VerifyOtpForm from './VerifyOtpForm';
import { Loader2 } from 'lucide-react';
import { buildPageMetadata } from '../../lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'تأیید کد اعتبارسنجی پیامکی | تکا ۲.۰',
  description: 'اعتبارسنجی شماره موبایل و ورود امن به پلتفرم تکا',
  path: '/verify-otp',
  noIndex: true,
});

export default function VerifyOtpPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-emerald-50/30 flex flex-col justify-center items-center px-4 py-12 relative overflow-hidden">
      {/* Subtle light glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-emerald-200/30 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md relative z-10">
        <Suspense
          fallback={
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-slate-600 shadow-sm flex flex-col items-center justify-center">
              <Loader2 className="w-8 h-8 text-emerald-600 animate-spin mb-4" />
              <p className="text-sm">در حال بارگذاری صفحه اعتبارسنجی...</p>
            </div>
          }
        >
          <VerifyOtpForm />
        </Suspense>
      </div>
    </main>
  );
}
