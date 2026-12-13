import type { Metadata } from 'next';
import './globals.css';
import { isAppSubscriptionExpired } from '@caution/types';
import { AppSubscriptionExpiredScreen } from '@caution/ui';

export const metadata: Metadata = {
  title: 'Creator Studio | Caution Studio',
  description: 'Manage beat catalog, track sales & streaming royalties, Paystack payouts, and artist collaborations.',
  icons: {
    icon: '/logo.png',
    shortcut: '/logo.png',
    apple: '/logo.png'
  }
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&family=JetBrains+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#09090b] text-zinc-100 selection:bg-[#e53935] selection:text-white antialiased">
        {isAppSubscriptionExpired() ? (
          <AppSubscriptionExpiredScreen appName="Creator Studio" />
        ) : (
          children
        )}
      </body>
    </html>
  );
}
