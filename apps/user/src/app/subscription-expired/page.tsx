import { redirect } from 'next/navigation';
import { isAppSubscriptionExpired } from '@caution/types';
import { AppSubscriptionExpiredScreen } from '@caution/ui';

export default function SubscriptionExpiredPage() {
  if (!isAppSubscriptionExpired()) {
    redirect('/');
  }

  return <AppSubscriptionExpiredScreen appName="Artist & Listener App" />;
}
