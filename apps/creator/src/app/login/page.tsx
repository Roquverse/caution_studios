'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '../../lib/supabaseClient';
import { Eye, EyeOff, AlertCircle, CheckCircle2, Loader2, Sparkles, ArrowRight } from 'lucide-react';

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

function artistAppUrl(): string {
  if (process.env.NEXT_PUBLIC_USER_URL) return process.env.NEXT_PUBLIC_USER_URL;
  if (typeof window !== 'undefined' && window.location.hostname.includes('cautionstudioz.com')) {
    return 'https://app.cautionstudioz.com';
  }
  return 'http://localhost:3002';
}

function clearSharedAuthCookies() {
  if (typeof document === 'undefined') return;
  const isProd = window.location.hostname.includes('cautionstudioz.com');
  const domainStr = isProd ? '; domain=.cautionstudioz.com' : '';
  document.cookie = `sb-token=; path=/; max-age=0${domainStr}`;
  document.cookie = `sb-refresh=; path=/; max-age=0${domainStr}`;
}

function CreatorLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkingExisting, setCheckingExisting] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    const errorParam = searchParams.get('error');
    if (errorParam === 'unauthorized' || errorParam === 'artist_restricted') {
      setErrorMsg('Access Denied: Creator Studio is reserved exclusively for Music Producers. Artists cannot access the creator portal.');
    }

    if (searchParams.get('registered') === 'true') {
      const registeredEmail = searchParams.get('email');
      if (registeredEmail) {
        setEmail(decodeURIComponent(registeredEmail));
      }
      setSuccessMsg('Producer account registered successfully! Please enter your password to access your Creator Studio.');
    }
  }, [searchParams]);

  useEffect(() => {
    async function checkExistingSession() {
      try {
        let session = (await supabase.auth.getSession()).data.session;

        // Restore from cookie if needed
        if (!session?.user && typeof document !== 'undefined') {
          const matchToken = document.cookie.match(/(?:^|;\s*)sb-token=([^;]*)/);
          const matchRefresh = document.cookie.match(/(?:^|;\s*)sb-refresh=([^;]*)/);
          const cookieToken = matchToken ? decodeURIComponent(matchToken[1]) : null;
          const cookieRefresh = matchRefresh ? decodeURIComponent(matchRefresh[1]) : null;

          if (cookieToken && cookieRefresh) {
            try {
              const { data: restored } = await supabase.auth.setSession({
                access_token: cookieToken,
                refresh_token: cookieRefresh
              });
              if (restored?.session?.user) {
                session = restored.session;
              }
            } catch (e) {
              console.warn('Failed restoring creator session from cookie:', e);
            }
          }
        }

        if (session?.user) {
          const { data: profile } = await supabase
            .from('profiles')
            .select('primary_role, roles')
            .eq('id', session.user.id)
            .maybeSingle();

          if (!canAccessCreatorPortal(profile, session.user.user_metadata)) {
            window.location.replace(artistAppUrl());
            return;
          }

          router.replace('/');
          return;
        }
      } catch (e) {
        console.error('Session check error:', e);
      } finally {
        setCheckingExisting(false);
      }
    }

    checkExistingSession();
  }, [router]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');

    const cleanEmail = email.trim().toLowerCase();

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password
      });

      if (error || !data.user || !data.session) {
        setErrorMsg(error?.message || 'Invalid email or password. Please verify your credentials.');
        setLoading(false);
        return;
      }

      // Synchronize session cookies across domains
      if (typeof document !== 'undefined' && data.session) {
        const isProd = window.location.hostname.includes('cautionstudioz.com');
        const domainStr = isProd ? '; domain=.cautionstudioz.com' : '';
        document.cookie = `sb-token=${data.session.access_token}; path=/; max-age=604800; SameSite=Lax${domainStr}`;
        document.cookie = `sb-refresh=${data.session.refresh_token}; path=/; max-age=604800; SameSite=Lax${domainStr}`;
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('primary_role, roles')
        .eq('id', data.user.id)
        .maybeSingle();

      if (!canAccessCreatorPortal(profile, data.user.user_metadata)) {
        clearSharedAuthCookies();
        await supabase.auth.signOut();
        setErrorMsg('Artist accounts cannot sign in here. Creator Studio is for producer accounts. Use the app to sign in as an artist.');
        setLoading(false);
        return;
      }

      setSuccessMsg('Signed in successfully. Redirecting to Creator Studio...');
      setTimeout(() => {
        router.replace('/');
      }, 350);
    } catch (err: any) {
      setErrorMsg('Authentication error. Please try again.');
      setLoading(false);
    }
  };


  if (checkingExisting) {
    return (
      <div className="flex items-center justify-center p-8">
        <Loader2 className="h-6 w-6 animate-spin text-zinc-500" />
      </div>
    );
  }

  return (
    <div className="w-full max-w-sm space-y-6">
      <div className="flex flex-col items-center space-y-2 text-center">
        <Link href="/" className="inline-block mb-3">
          <img
            src="/logo.png"
            alt="Caution Studio"
            className="h-8 w-auto object-contain brightness-0 invert"
            style={{ width: 150 }}
          />
        </Link>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#e53935]/10 border border-[#e53935]/20 text-[#e53935] text-xs font-semibold mb-1">
          <Sparkles className="h-3 w-3" />
          <span>Creator Portal</span>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
          Creator Login
        </h1>
        <p className="text-sm text-zinc-400">
          Enter your producer credentials to manage beats & royalties
        </p>
      </div>

      <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-6 shadow-sm">
        {errorMsg && (
          <div className="mb-4 rounded-md border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span className="leading-snug">{errorMsg}</span>
            </div>
            {errorMsg.includes('Artist') && (
              <div className="mt-2.5 pt-2 border-t border-red-500/20 flex justify-end">
                <a
                  href={process.env.NEXT_PUBLIC_USER_URL || 'https://cautionstudioz.com'}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#e53935] hover:underline"
                >
                  <span>Go to Artist Portal</span>
                  <ArrowRight className="h-3 w-3" />
                </a>
              </div>
            )}
          </div>
        )}

        {successMsg && (
          <div className="mb-4 rounded-md border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-400 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div className="space-y-2">
            <label
              htmlFor="email"
              className="text-sm font-medium leading-none text-zinc-200 peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
            >
              Email address
            </label>
            <input
              id="email"
              type="email"
              required
              autoFocus
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              disabled={loading}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="producer@studio.com"
              className="flex h-9 w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 py-1 text-sm text-zinc-100 shadow-sm transition-colors placeholder:text-zinc-500 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-400 disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="password"
                className="text-sm font-medium leading-none text-zinc-200 peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
              >
                Password
              </label>
              <a
                href={process.env.NEXT_PUBLIC_AUTH_URL ? `${process.env.NEXT_PUBLIC_AUTH_URL}/forgot-password` : 'https://auth.cautionstudioz.com/forgot-password'}
                className="text-xs text-zinc-400 hover:text-[#e53935] transition-colors"
              >
                Forgot password?
              </a>
            </div>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                disabled={loading}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="flex h-9 w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 py-1 pr-9 text-sm text-zinc-100 shadow-sm transition-colors placeholder:text-zinc-500 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-400 disabled:cursor-not-allowed disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                tabIndex={-1}
                className="absolute right-2.5 top-2.5 text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-400 disabled:pointer-events-none disabled:opacity-50 bg-zinc-100 text-zinc-900 shadow hover:bg-zinc-200 h-9 px-4 py-2 w-full mt-2 cursor-pointer font-semibold"
          >
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                <span>Signing in...</span>
              </>
            ) : (
              'Sign in to Creator Studio'
            )}
          </button>
        </form>


      </div>

      <div className="text-center space-y-2">
        <p className="text-xs text-zinc-400">
          Don&apos;t have a creator account?{' '}
          <a
            href={process.env.NEXT_PUBLIC_AUTH_URL ? `${process.env.NEXT_PUBLIC_AUTH_URL}/register?role=producer` : 'https://auth.cautionstudioz.com/register?role=producer'}
            className="text-[#e53935] hover:underline font-semibold"
          >
            Join as a Producer (3-Month Free)
          </a>
        </p>
        <p className="px-8 text-center text-xs text-zinc-500">
          Caution Studio Creator Operations
        </p>
      </div>
    </div>
  );
}

export default function CreatorLoginPage() {
  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex items-center justify-center p-4">
      <Suspense fallback={
        <div className="flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-zinc-500" />
        </div>
      }>
        <CreatorLoginForm />
      </Suspense>
    </div>
  );
}
