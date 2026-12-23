import type { Metadata } from 'next';
import AccountNotificationsClient from './AccountNotificationsClient';

export const metadata: Metadata = {
  title: 'اعلان‌های من | پنل کاربری تکا',
  description: 'مشاهده کدهای تخفیف اختصاصی، بازخورد تمرین‌ها، وضعیت سفارش‌ها و اطلاعیه‌های آموزشی تکا.',
  robots: { index: false, follow: false },
};

export default function AccountNotificationsPage() {
  return <AccountNotificationsClient />;
}
