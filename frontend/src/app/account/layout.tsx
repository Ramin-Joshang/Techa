import type { Metadata } from 'next';
import AccountShell from '../../components/account/AccountShell';

export const metadata: Metadata = {
  title: 'حساب کاربری',
  description: 'داشبورد یادگیری، دوره‌های من، نشان‌شده‌ها، یادداشت‌ها و تنظیمات امنیت حساب در تکا.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return <AccountShell>{children}</AccountShell>;
}
