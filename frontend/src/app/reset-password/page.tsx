import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import ResetPasswordForm from './ResetPasswordForm';
import { Loader2 } from 'lucide-react';
import { buildPageMetadata } from '../../lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'تغییر رمز عبور | تکا ۲.۰',
  description: 'ثبت رمز عبور جدید پس از تایید کد پیامکی',
  path: '/reset-password',
  noIndex: true,
});

export default function ResetPasswordPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-emerald-50/30 flex flex-col justify-center items-center px-4 py-12 relative overflow-hidden">
      {/* Subtle light glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-emerald-200/30 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md relative z-10">
        <Suspense
          fallback={
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-slate-600 shadow-sm flex flex-col items-center justify-center">
              <Loader2 className="w-8 h-8 text-emerald-600 animate-spin mb-4" />
              <p className="text-sm">در حال بارگذاری فرم تغییر رمز عبور...</p>
            </div>
          }
        >
          <ResetPasswordForm />
        </Suspense>
      </div>
    </main>
  );
}
