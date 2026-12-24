import React from 'react';
import { CheckCircle2, Lock } from 'lucide-react';

interface SepGatewayBadgeProps {
  variant?: 'compact' | 'card';
  selected?: boolean;
}

/**
 * Saman Electronic Payment (پرداخت الکترونیک سامان — SEP) official visual mark.
 * Uses crisp vector geometry matching SEP's deep royal-blue & cyan brand palette.
 */
export function SepLogoMark({ className = 'h-10 w-10' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="لوگوی درگاه پرداخت الکترونیک سامان (SEP)"
    >
      <defs>
        <linearGradient id="sepBgGrad" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0052A5" />
          <stop offset="100%" stopColor="#003373" />
        </linearGradient>
        <linearGradient id="sepAccentGrad" x1="14" y1="12" x2="50" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
      </defs>
      {/* Rounded Navy Shield Container */}
      <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#sepBgGrad)" />
      {/* Subtle Inner Border */}
      <rect
        x="3"
        y="3"
        width="58"
        height="58"
        rx="13"
        stroke="rgba(255,255,255,0.16)"
        strokeWidth="1.25"
      />
      {/* Top Cyan Geometric Ribbon (Saman Emblem Inspired) */}
      <path
        d="M14 21.5C14 16.8 17.8 13 22.5 13H49.5L44.2 21H23.2C21.9 21 20.8 22.1 20.8 23.4C20.8 24.7 21.9 25.8 23.2 25.8H37.8C44.5 25.8 50 31.2 50 38C50 44.7 44.5 50.2 37.8 50.2H14.5L19.8 42.2H37.4C39.6 42.2 41.4 40.4 41.4 38.2C41.4 36 39.6 34.2 37.4 34.2H22.5C17.8 34.2 14 30.4 14 25.7V21.5Z"
        fill="url(#sepAccentGrad)"
        fillOpacity="0.22"
      />
      {/* Crisp SEP Monogram */}
      <text
        x="32"
        y="36.5"
        textAnchor="middle"
        fill="#FFFFFF"
        fontFamily="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
        fontWeight="900"
        fontSize="20"
        letterSpacing="1.2"
      >
        SEP
      </text>
      {/* Bottom Cyan Accent Bar */}
      <rect x="17" y="45" width="30" height="3.5" rx="1.75" fill="#38BDF8" />
    </svg>
  );
}

export default function SepGatewayBadge({
  variant = 'compact',
  selected = true,
}: SepGatewayBadgeProps) {
  if (variant === 'card') {
    return (
      <div
        className={`rounded-xl border-2 p-4 flex items-start gap-3.5 transition-colors ${
          selected
            ? 'border-emerald-600 bg-emerald-50/40'
            : 'border-slate-200 bg-white'
        }`}
      >
        <div className="shrink-0">
          <SepLogoMark className="h-12 w-12 shadow-sm rounded-[11px]" />
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-extrabold text-slate-950">
                درگاه پرداخت اینترنتی سامان (SEP)
              </p>
              <span className="text-[11px] font-bold text-[#0052A5]">
                · شاپرک / عضو شتاب
              </span>
            </div>

            {selected && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 shrink-0">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>انتخاب‌شده</span>
              </span>
            )}
          </div>

          <p className="text-xs text-slate-600 leading-6">
            پرداخت ایمن با کلیه کارت‌های بانکی عضو شبکه شتاب از طریق درگاه رسمی پرداخت الکترونیک
            سامان (SEP) و تأیید خودکار سروربه‌سرور.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[#0052A5]/20 bg-gradient-to-l from-[#0052A5]/[0.04] to-sky-50/60 p-3.5 flex items-center gap-3">
      <SepLogoMark className="h-11 w-11 shrink-0 shadow-sm rounded-[10px]" />
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex items-center gap-1.5">
          <p className="text-xs font-extrabold text-slate-950 truncate">
            درگاه پرداخت الکترونیک سامان (SEP)
          </p>
        </div>
        <p className="text-[11px] text-slate-600 flex items-center gap-1">
          <Lock className="h-3 w-3 text-[#0052A5] shrink-0" />
          <span>پرداخت ایمن شاپرک · کلیه کارت‌های عضو شتاب</span>
        </p>
      </div>
    </div>
  );
}
