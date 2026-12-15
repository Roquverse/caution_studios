'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  CreditCard,
  Check,
  Download,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Search,
  Cast
} from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { UserShell } from '../../components/UserShell';
import { UserProfileData } from '../../components/UserDropdown';
import { resolveEffectivePlan } from '../../lib/subscription';

interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  date: string;
  rawDate: string;
  amountNgn: number;
  formattedAmount: string;
  status: string;
  items?: any[];
  pdfUrl?: string;
}

export default function UserBillingPage() {
  const [profile, setProfile] = useState<UserProfileData | null>(null);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    async function loadBillingData() {
      try {
        setLoading(true);
        let userId: string | undefined;
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          userId = session.user.id;
        }

        const url = userId ? `/api/billing?userId=${encodeURIComponent(userId)}` : '/api/billing';
        const res = await fetch(url, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data.profile) {
            setProfile(data.profile);
          }
          if (data.invoices) {
            setInvoices(data.invoices);
          }
        }
      } catch (err) {
        console.warn('Failed to load real billing data:', err);
      } finally {
        setLoading(false);
      }
    }

    loadBillingData();
  }, []);

  const effectivePlan = resolveEffectivePlan(profile);
  const isPro = effectivePlan === 'pro';
  const isPlus = effectivePlan === 'plus';
  const isSubscribed = isPro || isPlus;

  return (
    <UserShell activePath="/settings">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Breadcrumb / Back button */}
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs text-gray-400 hover:text-white transition-colors group"
          >
            <ChevronLeft className="h-4 w-4 text-gray-500 group-hover:text-white transition-colors" />
            <span>Back to Studio Dashboard</span>
          </Link>

          <span className="text-[11px] font-mono text-gray-500 uppercase tracking-widest">
            ACCOUNT / BILLING
          </span>
        </div>

        {/* Hero Title */}
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight flex items-center gap-3">
            <span>Subscription & Billing</span>
            {isPro ? (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#2dd4bf]/15 text-[#2dd4bf] border border-[#2dd4bf]/30">
                PRO ACTIVE
              </span>
            ) : isPlus ? (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#e53935]/15 text-[#e53935] border border-[#e53935]/30">
                PLUS ACTIVE
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/10 text-amber-300 border border-amber-500/30">
                MEMBERSHIP REQUIRED
              </span>
            )}
          </h1>
          <p className="text-xs text-gray-400">
            Real-time billing telemetry and official tax receipts synchronized with the database.
          </p>
        </div>

        {/* Current Plan Overview Card */}
        <div className="p-6 rounded-2xl bg-[#121316] border border-white/[0.06] flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative overflow-hidden">
          <div className="space-y-2 z-10">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-[#e53935]" />
              <h2 className="text-lg font-bold text-white">
                {isPro
                  ? 'Caution Pro Tier'
                  : isPlus
                  ? 'Caution Plus Tier'
                  : 'Membership Required'}
              </h2>
            </div>
            <p className="text-xs text-gray-400 leading-relaxed max-w-lg">
              {isPro
                ? 'Full Pro studio license clearance enabled with unlimited downloads, zero ads, in-browser Studio Suite enabled, and full trackout WAV stems.'
                : isPlus
                ? 'Caution Plus license clearance enabled with 62 beats per month, ad-supported downloads, and commercial synchronization rights.'
                : 'Caution Studio is an exclusive paid platform. Activate your Caution Plus (₦3,000) or Caution Pro (₦10,000) membership to unlock full access.'}
            </p>
            <div className="pt-2 flex items-center gap-3 font-mono text-xs">
              <span className="text-xl font-black text-white">
                {isPro ? '₦10,000' : isPlus ? '₦3,000' : 'Inactive'}
              </span>
              <span className="text-gray-400">
                {isSubscribed ? '/ month (auto-renews via Paystack)' : '— Select a paid plan to activate'}
              </span>
            </div>
          </div>

          <div className="shrink-0 flex items-center gap-3 z-10">
            <Link
              href="/subscriptions"
              className="px-5 py-2.5 rounded-full bg-[#e53935] hover:bg-[#d32f2f] text-white text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-all shadow-lg shadow-red-500/20 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{isSubscribed ? 'Manage Membership' : 'Subscribe Now'}</span>
            </Link>
          </div>

          <div className="absolute right-0 top-0 bottom-0 w-64 bg-gradient-to-l from-[#e53935]/5 to-transparent pointer-events-none" />
        </div>

        {/* Invoices History Table */}
        <div className="p-6 rounded-2xl bg-[#121316] border border-white/[0.06] space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider font-mono text-white">
                Billing History & Tax Receipts
              </h3>
              <p className="text-[11px] text-gray-500 mt-0.5">
                All invoices retrieved directly from the database
              </p>
            </div>
            <span className="text-xs text-gray-500 font-mono">Currency: NGN (₦)</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.06] text-gray-400 font-mono uppercase tracking-wider">
                  <th className="pb-3">Invoice</th>
                  <th className="pb-3">Date</th>
                  <th className="pb-3">Amount</th>
                  <th className="pb-3">Status</th>
                  <th className="pb-3 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-gray-500 font-mono">
                      Fetching real database orders...
                    </td>
                  </tr>
                ) : invoices.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-gray-500 font-mono">
                      No invoices found in database.
                    </td>
                  </tr>
                ) : (
                  invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-3.5 font-mono text-gray-300 font-medium">
                        {inv.invoiceNumber}
                      </td>
                      <td className="py-3.5 text-gray-400">{inv.date}</td>
                      <td className="py-3.5 font-bold text-white font-mono">
                        {inv.formattedAmount}
                      </td>
                      <td className="py-3.5">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                          inv.status === 'PAID'
                            ? 'bg-green-500/15 text-green-400 border-green-500/30'
                            : 'bg-amber-500/10 text-amber-300 border-amber-500/20'
                        }`}>
                          {inv.status}
                        </span>
                      </td>
                      <td className="py-3.5 text-right">
                        <a
                          href={inv.pdfUrl || `/api/billing/receipt?id=${inv.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs text-[#e53935] hover:text-[#ff5252] hover:underline font-semibold cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>PDF</span>
                        </a>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </UserShell>
  );
}
