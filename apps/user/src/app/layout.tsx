import type { Metadata } from 'next';
import './globals.css';
import { isAppSubscriptionExpired } from '@caution/types';
import { AppSubscriptionExpiredScreen } from '@caution/ui';
import { UserAuthGuard } from '../components/UserAuthGuard';
import { AudioPlayerProvider } from '../context/AudioPlayerContext';

export const metadata: Metadata = {
  title: 'Creator Portal | Caution Studio',
  description: 'Manage your royalty-free music licenses, downloads, and channel clearances.',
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
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#111214] text-[#eceef2] selection:bg-[#e53935] selection:text-white">
        {isAppSubscriptionExpired() ? (
          <AppSubscriptionExpiredScreen appName="Artist & Listener App" />
        ) : (
          <UserAuthGuard>
            <AudioPlayerProvider>
              {children}
            </AudioPlayerProvider>
          </UserAuthGuard>
        )}
      </body>
    </html>
  );
}
