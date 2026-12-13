import React from 'react';
import { Lock, ShieldAlert, CreditCard, Clock } from 'lucide-react';

export interface AppSubscriptionExpiredScreenProps {
  appName?: string;
}

export function AppSubscriptionExpiredScreen({ appName }: AppSubscriptionExpiredScreenProps) {
  return (
    <div className="min-h-screen w-full bg-[#07080b] text-zinc-100 flex flex-col items-center justify-center px-4 py-12 relative overflow-hidden">
      {/* Subtle ambient background glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 h-96 w-96 rounded-full bg-red-600/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 left-1/2 -translate-x-1/2 h-80 w-80 rounded-full bg-amber-500/10 blur-3xl"
      />

      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-white/10 bg-[#111318]/95 p-7 sm:p-9 shadow-2xl backdrop-blur-xl text-center space-y-6">
        {/* Brand Logo */}
        <div className="flex flex-col items-center gap-3">
          <div className="h-14 w-14 rounded-2xl bg-black/60 border border-white/10 flex items-center justify-center overflow-hidden shadow-lg">
            <img
              src="/logo.png"
              alt="Caution Studio"
              className="h-10 w-10 object-contain"
            />
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-red-400">
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>Subscription Expired · Service Suspended</span>
          </span>
        </div>

        {/* Heading & Explanation */}
        <div className="space-y-2.5">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            App Subscription Due
          </h1>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Access to{' '}
            <span className="text-zinc-200 font-semibold">
              {appName ? `Caution Studio (${appName})` : 'Caution Studio'}
            </span>{' '}
            and all connected platform pages has been temporarily suspended because the application subscription is due.
          </p>
        </div>

        {/* Status Details Box */}
        <div className="rounded-xl border border-white/[0.08] bg-black/40 p-4 text-left space-y-3">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 rounded-lg bg-red-500/10 p-1.5 text-red-400 shrink-0">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-semibold text-zinc-200">All Pages &amp; Services Locked</p>
              <p className="text-xs text-zinc-400 mt-0.5">
                All application routes, dashboards, catalogs, and APIs are blocked across the platform until renewal is completed.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="mt-0.5 rounded-lg bg-amber-500/10 p-1.5 text-amber-400 shrink-0">
              <CreditCard className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-semibold text-zinc-200">How to Restore Access</p>
              <p className="text-xs text-zinc-400 mt-0.5">
                Once the overdue subscription payment is confirmed, full access across all apps will be restored immediately.
              </p>
            </div>
          </div>
        </div>

        {/* Footer Status */}
        <div className="pt-2 border-t border-white/[0.06] flex items-center justify-center gap-2 text-xs text-zinc-500">
          <Clock className="h-3.5 w-3.5 text-zinc-500" />
          <span>Awaiting subscription payment verification</span>
        </div>
      </div>
    </div>
  );
}
