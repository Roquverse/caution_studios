'use client';

import React, { useEffect } from 'react';
import { AdminShell } from '../../components/AdminShell';
import { MessageSquare, RefreshCw } from 'lucide-react';

export default function AdminChatError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Admin Chat ErrorBoundary:', error);
  }, [error]);

  return (
    <AdminShell activePath="/chat">
      <div className="h-[calc(100dvh-140px)] min-h-[420px] flex flex-col items-center justify-center bg-[#07090D] border border-zinc-800 rounded-xl p-6 text-center space-y-4">
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400">
          <MessageSquare className="h-6 w-6" />
        </div>
        <div className="space-y-1 max-w-sm">
          <h2 className="text-base font-bold text-white">Chat temporarily unavailable</h2>
          <p className="text-xs text-zinc-400">
            {error?.message || 'An unexpected error occurred while loading producer messages.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2dd4bf] text-[#042f2e] text-xs font-bold hover:bg-[#2dd4bf]/90 transition-colors cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Reload Chat</span>
        </button>
      </div>
    </AdminShell>
  );
}
