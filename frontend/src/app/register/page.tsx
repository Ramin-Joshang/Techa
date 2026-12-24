import React from 'react';
import type { Metadata } from 'next';
import RegisterForm from './RegisterForm';
import { buildPageMetadata } from '../../lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'ثبت‌نام در پلتفرم | تکا (TECHA)',
  description: 'عضویت در پلتفرم آموزش و مستندات مهندسی تکا',
  path: '/register',
  noIndex: true,
});

export default async function RegisterPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-emerald-50/30 text-slate-900 flex items-center justify-center px-4 py-16 relative overflow-hidden">
      {/* Subtle Light Ambient Glow */}
      <div className="absolute top-1/4 -right-24 w-96 h-96 bg-emerald-200/30 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 -left-24 w-96 h-96 bg-indigo-100/40 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-lg relative z-10">
        <RegisterForm />
      </div>
    </main>
  );
}
