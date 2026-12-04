'use client';

import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastVariant = 'success' | 'error' | 'info';

export interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
  durationMs?: number;
}

interface ToastContextValue {
  showToast: (message: string, variant?: ToastVariant, durationMs?: number) => void;
  success: (message: string, durationMs?: number) => void;
  error: (message: string, durationMs?: number) => void;
  info: (message: string, durationMs?: number) => void;
  dismissToast: (id: string) => void;
}

const noopToast: ToastContextValue = {
  showToast: () => {},
  success: () => {},
  error: () => {},
  info: () => {},
  dismissToast: () => {},
};

const ToastContext = createContext<ToastContextValue>(noopToast);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, variant: ToastVariant = 'info', durationMs = 4200) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, variant, durationMs }]);

      const timer = setTimeout(() => {
        timersRef.current.delete(id);
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, durationMs);
      timersRef.current.set(id, timer);
    },
    []
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      showToast,
      success: (message, durationMs) => showToast(message, 'success', durationMs),
      error: (message, durationMs) => showToast(message, 'error', durationMs ?? 5200),
      info: (message, durationMs) => showToast(message, 'info', durationMs),
      dismissToast,
    }),
    [showToast, dismissToast]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-none fixed bottom-5 left-4 right-4 sm:left-6 sm:right-auto z-[70] flex flex-col gap-2.5 sm:w-full sm:max-w-sm"
      >
        {toasts.map((toast) => {
          const styles =
            toast.variant === 'success'
              ? {
                  box: 'border-emerald-200 bg-white text-slate-900 shadow-lg shadow-emerald-950/10',
                  iconWrap: 'bg-emerald-50 text-emerald-700',
                  Icon: CheckCircle2,
                }
              : toast.variant === 'error'
                ? {
                    box: 'border-rose-200 bg-white text-slate-900 shadow-lg shadow-rose-950/10',
                    iconWrap: 'bg-rose-50 text-rose-700',
                    Icon: AlertCircle,
                  }
                : {
                    box: 'border-slate-200 bg-white text-slate-900 shadow-lg shadow-slate-950/10',
                    iconWrap: 'bg-slate-100 text-slate-700',
                    Icon: Info,
                  };
          const IconComponent = styles.Icon;

          return (
            <div
              key={toast.id}
              role="status"
              className={`pointer-events-auto flex items-start gap-3 rounded-2xl border px-3.5 py-3 transition-all ${styles.box}`}
            >
              <span
                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${styles.iconWrap}`}
              >
                <IconComponent className="h-4 w-4" />
              </span>
              <p className="flex-1 text-[13px] font-medium leading-6 text-slate-800">
                {toast.message}
              </p>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="بستن اعلان"
                className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}
