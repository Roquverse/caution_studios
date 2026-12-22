'use client';

import React, { useState } from 'react';
import { Button } from '@caution/ui';
import { ArrowRight, Lock, Mail, ArrowUpRight, Play, Disc3, ShieldCheck, Check, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';

const USER_PORTAL_URL = process.env.NEXT_PUBLIC_USER_URL || 'https://app.cautionstudioz.com';
const ADMIN_PORTAL_URL = process.env.NEXT_PUBLIC_ADMIN_URL || 'https://admin.cautionstudioz.com';
const CREATOR_PORTAL_URL = process.env.NEXT_PUBLIC_CREATOR_URL || 'https://creator.cautionstudioz.com';
const WEB_URL = process.env.NEXT_PUBLIC_WEB_URL || 'https://cautionstudioz.com';

type RoleProfile = { primary_role?: string | null; roles?: string[] | null } | null;

function canAccessCreatorPortal(profile: RoleProfile, meta: any): boolean {
  const roles = Array.isArray(profile?.roles) ? profile.roles.map((r) => String(r).toLowerCase()) : [];
  const primary = String(profile?.primary_role || '').toLowerCase();
  if (primary === 'admin' || roles.includes('admin')) return true;
  if (primary === 'producer' || roles.includes('producer')) return true;
  if (profile) return false;
  const metaPrimary = String(meta?.primary_role || meta?.role || '').toLowerCase();
  const metaRoles: string[] = Array.isArray(meta?.roles) ? meta.roles.map((r: any) => String(r).toLowerCase()) : [];
  return metaPrimary === 'producer' || metaPrimary === 'admin' || metaRoles.includes('producer') || metaRoles.includes('admin');
}

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMessage('');

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
      });

      if (error) {
        setErrorMessage(error.message);
        setIsLoading(false);
        return;
      }

      let profile: RoleProfile = null;
      if (data.user?.id) {
        const { data: profileRow } = await supabase
          .from('profiles')
          .select('primary_role, roles')
          .eq('id', data.user.id)
          .maybeSingle();
        profile = profileRow;
      }
      const isCreatorUser = canAccessCreatorPortal(profile, data.user?.user_metadata);
      const isAdminEmail = email.toLowerCase().includes('admin');

      const urlParams = new URLSearchParams(window.location.search);
      const redirectParam = urlParams.get('redirect');

      const defaultTarget = isAdminEmail
        ? ADMIN_PORTAL_URL
        : isCreatorUser
        ? CREATOR_PORTAL_URL
        : USER_PORTAL_URL;

      let targetUrl = defaultTarget;
      if (redirectParam) {
        try {
          const parsedRedirect = new URL(redirectParam, window.location.href);
          const isAuthOrigin =
            parsedRedirect.origin === window.location.origin ||
            parsedRedirect.hostname.startsWith('auth.');
          const isAuthPath =
            parsedRedirect.pathname.startsWith('/login') ||
            parsedRedirect.pathname.startsWith('/register') ||
            parsedRedirect.pathname.startsWith('/signin') ||
            parsedRedirect.pathname.startsWith('/signup');
          const creatorDestination =
            parsedRedirect.hostname.startsWith('creator.') ||
            parsedRedirect.origin === new URL(CREATOR_PORTAL_URL).origin;
          if (!isCreatorUser && creatorDestination) {
            targetUrl = USER_PORTAL_URL;
          } else if (!isAuthOrigin && !isAuthPath) {
            targetUrl = parsedRedirect.toString();
          }
        } catch {
          targetUrl = defaultTarget;
        }
      }

      if (data?.session) {
        const session = data.session;
        if (typeof document !== 'undefined') {
          const isProd = window.location.hostname.includes('cautionstudioz.com');
          const domainStr = isProd ? '; domain=.cautionstudioz.com; Secure' : '';
          document.cookie = `sb-token=${encodeURIComponent(session.access_token)}; path=/; max-age=604800; SameSite=Lax${domainStr}`;
          document.cookie = `sb-refresh=${encodeURIComponent(session.refresh_token)}; path=/; max-age=604800; SameSite=Lax${domainStr}`;
        }
        try {
          const url = new URL(targetUrl, window.location.href);
          if (!url.pathname) url.pathname = '/';
          url.searchParams.set('sb_token', session.access_token);
          url.searchParams.set('sb_refresh', session.refresh_token);

          const expiresIn = session.expires_in || 3600;
          const expiresAt = session.expires_at || Math.floor(Date.now() / 1000) + expiresIn;
          const hashParams = new URLSearchParams();
          hashParams.set('access_token', session.access_token);
          hashParams.set('refresh_token', session.refresh_token);
          hashParams.set('expires_in', String(expiresIn));
          hashParams.set('expires_at', String(expiresAt));
          hashParams.set('token_type', 'bearer');
          url.hash = hashParams.toString();
          targetUrl = url.toString();
        } catch (e) {}
      }

      window.location.replace(targetUrl);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to sign in. Please try again.');
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#07090D] text-white selection:bg-[#04564f] selection:text-white">
      {/* Left Column: Rich Multi-Image Studio Showcase (Desktop Only) */}
      <div className="hidden lg:flex lg:w-1/2 bg-[#0A0D14] p-6 sm:p-10 lg:p-14 flex-col justify-between border-r border-white/[0.08]">
        <div>
          {/* Top Bar with Brand & Telemetry Badge */}
          <div className="flex items-center justify-between">
            <a href={WEB_URL} className="inline-block">
              <img
                src="/logo.png"
                alt="Caution Studio"
                className="h-8 w-auto object-contain brightness-0 invert"
                style={{ width: 140 }}
              />
            </a>

            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-[4px] bg-white/[0.04] border border-white/[0.08] text-[11px] font-mono text-gray-400 uppercase tracking-widest">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2dd4bf] animate-pulse" />
              <span>Studio Clearance</span>
            </div>
          </div>

          {/* Heading */}
          <div className="mt-8 mb-6">
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-[-0.03em] leading-tight max-w-lg">
              Royalty-free music for world-class storytellers
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-gray-400 leading-relaxed max-w-md">
              Unlimited downloads, multi-track stems, and instant copyright clearance for YouTube, TikTok, commercials, and DSP releases.
            </p>
          </div>

          {/* Primary Featured Image Showcase (Hero Mixing Console) */}
          <div className="relative rounded-[8px] overflow-hidden border border-white/10 bg-[#07090D] group max-w-lg">
            <div className="aspect-[16/9] w-full overflow-hidden relative">
              <img
                src="/images/studio_mixing_console.jpg"
                alt="Caution Studio Analog Mixing Board"
                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0A0D14] via-black/30 to-black/20" />

              {/* Top Tag */}
              <div className="absolute top-3 left-3 flex items-center gap-2">
                <span className="font-mono text-[10px] text-white/90 bg-black/80 backdrop-blur-md px-2.5 py-1 rounded-[4px] border border-white/10 uppercase tracking-wider flex items-center gap-1.5">
                  <Disc3 className="h-3 w-3 text-[#2dd4bf]" />
                  96kHz Analog Console
                </span>
              </div>

              {/* Bottom Telemetry HUD */}
              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] text-white bg-black/80 backdrop-blur-md px-2.5 py-1 rounded-[4px] border border-white/10">
                    MASTER TRACK // 24-BIT LOSSLESS
                  </span>
                </div>
                <span className="text-[10px] font-mono text-[#2dd4bf] font-bold bg-black/80 px-2 py-1 rounded-[4px] border border-white/10">
                  ● 124 BPM
                </span>
              </div>
            </div>
          </div>

          {/* Secondary Multi-Image Grid (Curated Releases) */}
          <div className="mt-4 grid grid-cols-3 gap-3 max-w-lg">
            {/* Image 1 */}
            <div className="group relative rounded-[6px] overflow-hidden border border-white/[0.08] bg-[#07090D]">
              <div className="aspect-square w-full overflow-hidden relative">
                <img
                  src="/images/african_producer_beats.jpg"
                  alt="African Producer Studio Session"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
                <div className="absolute bottom-1.5 left-2 right-2">
                  <p className="text-[11px] font-bold text-white truncate">Afrobeats Lab</p>
                  <p className="text-[9px] font-mono text-gray-400">118 BPM • Producer</p>
                </div>
              </div>
            </div>

            {/* Image 2 */}
            <div className="group relative rounded-[6px] overflow-hidden border border-white/[0.08] bg-[#07090D]">
              <div className="aspect-square w-full overflow-hidden relative">
                <img
                  src="/images/artist_studio_mic.jpg"
                  alt="African Vocal Recording Session"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
                <div className="absolute bottom-1.5 left-2 right-2">
                  <p className="text-[11px] font-bold text-white truncate">Vocal Session</p>
                  <p className="text-[9px] font-mono text-gray-400">92 BPM • Afro-R&B</p>
                </div>
              </div>
            </div>

            {/* Image 3 */}
            <div className="group relative rounded-[6px] overflow-hidden border border-white/[0.08] bg-[#07090D]">
              <div className="aspect-square w-full overflow-hidden relative">
                <img
                  src="/images/golden_clef.jpg"
                  alt="Golden Clef Symphony"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
                <div className="absolute bottom-1.5 left-2 right-2">
                  <p className="text-[11px] font-bold text-white truncate">Soothe Mind</p>
                  <p className="text-[9px] font-mono text-gray-400">84 BPM • Soul</p>
                </div>
              </div>
            </div>
          </div>

          {/* Studio Specs Indicator Strip */}
          <div className="mt-5 grid grid-cols-3 gap-2 max-w-lg pt-4 border-t border-white/[0.06] text-[11px] text-gray-400 font-mono">
            <div className="flex items-center gap-1.5">
              <Check className="h-3 w-3 text-[#2dd4bf]" />
              <span>Full Stems (.ZIP)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Check className="h-3 w-3 text-[#2dd4bf]" />
              <span>Content ID Cleared</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Check className="h-3 w-3 text-[#2dd4bf]" />
              <span>Commercial License</span>
            </div>
          </div>
        </div>

        {/* Bottom Social Proof */}
        <div className="mt-8 pt-5 border-t border-white/[0.08] flex items-center justify-between text-xs text-gray-500">
          <span>Used by 40,000+ creators worldwide</span>
          <a href={WEB_URL} className="text-gray-400 hover:text-white flex items-center gap-1 transition-colors">
            Back to website <ArrowUpRight className="h-3 w-3" />
          </a>
        </div>
      </div>

      {/* Right Column: Clean Flat Form (Zero Shadows) */}
      <div className="w-full lg:w-1/2 min-h-screen flex flex-col justify-between p-6 sm:p-10 lg:p-16 bg-[#07090D]">
        {/* Mobile-Only Top Brand Bar */}
        <div className="lg:hidden flex items-center justify-between mb-8 pt-2">
          <a href={WEB_URL} className="inline-block">
            <img
              src="/logo.png"
              alt="Caution Studio"
              className="h-8 w-auto object-contain brightness-0 invert"
              style={{ width: 140 }}
            />
          </a>

          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-[4px] bg-white/[0.04] border border-white/[0.08] text-[11px] font-mono text-gray-400 uppercase tracking-widest">
            <span className="h-1.5 w-1.5 rounded-full bg-[#2dd4bf] animate-pulse" />
            <span>Studio Clearance</span>
          </div>
        </div>

        <div className="max-w-md w-full mx-auto my-auto">
          <div className="mb-8">
            <h1 className="text-2xl font-black text-white tracking-[-0.02em]">
              Welcome back
            </h1>
            <p className="mt-1 text-xs text-gray-400">
              Sign in to manage your licenses, audio stems, and streaming credits.
            </p>
          </div>

          {errorMessage && (
            <div className="mb-6 p-3.5 rounded-[6px] bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-gray-400 mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                required
                placeholder="creator@studio.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-11 px-3.5 rounded-[6px] bg-[#0F131C] border border-white/[0.1] text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#04564f] transition-colors"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-[11px] font-mono uppercase tracking-wider text-gray-400">
                  Password
                </label>
                <a href="/forgot-password" className="text-[11px] text-[#2dd4bf] hover:underline">
                  Forgot password?
                </a>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="••••••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full h-11 pl-3.5 pr-10 rounded-[6px] bg-[#0F131C] border border-white/[0.1] text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#2dd4bf] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-3.5 text-gray-400 hover:text-white transition-colors cursor-pointer"
                  title={showPassword ? 'Hide password' : 'Show password'}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="pt-2">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                isLoading={isLoading}
                className="w-full h-11 rounded-[6px] bg-[#04564f] hover:bg-[#03453f] text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer border-0 shadow-none"
              >
                Sign In to Account
              </Button>
            </div>
          </form>

          <p className="mt-8 text-center text-xs text-gray-500">
            Don&apos;t have an account?{' '}
            <a href="/register" className="text-[#2dd4bf] font-semibold hover:underline">
              Start Free Now
            </a>
          </p>

          <div className="mt-4 pt-4 border-t border-white/[0.08] text-center">
            <a
              href={`${CREATOR_PORTAL_URL}/login`}
              className="text-xs text-gray-400 hover:text-[#2dd4bf] transition-colors inline-flex items-center gap-1"
            >
              <span>Producer / Creator Studio Login</span>
              <ArrowUpRight className="h-3 w-3" />
            </a>
          </div>
        </div>

        {/* Mobile-Only Bottom Social Proof Bar */}
        <div className="lg:hidden mt-10 pt-5 border-t border-white/[0.08] flex items-center justify-between text-xs text-gray-500">
          <span>Used by 40,000+ creators worldwide</span>
          <a href={WEB_URL} className="text-gray-400 hover:text-white flex items-center gap-1 transition-colors">
            Back to website <ArrowUpRight className="h-3 w-3" />
          </a>
        </div>
      </div>
    </div>
  );
}
