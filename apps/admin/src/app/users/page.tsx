'use client';

import React, { useState, useEffect } from 'react';
import { AdminShell } from '../../components/AdminShell';
import { supabase } from '../../lib/supabaseClient';
import {
  Users,
  Crown,
  Search,
  RefreshCw,
  Mail,
  Shield,
  CheckCircle2,
  Calendar,
  X,
  Sliders,
  Mic2,
  ShieldCheck,
  ChevronDown,
  Loader2,
  KeyRound,
  Eye,
  EyeOff,
  Wand2,
  Copy,
  Check,
  AlertCircle,
  Trash2,
  UserX,
  UserCheck,
  RotateCcw,
  AlertTriangle,
  Clock
} from 'lucide-react';

export interface UserProfile {
  id: string;
  handle: string;
  display_name: string;
  avatar_url?: string;
  bio?: string;
  roles: string[];
  primary_role?: string;
  plan: 'expired' | 'plus' | 'pro' | 'free';
  email: string;
  created_at: string;
  is_deactivated?: boolean;
  period_resets_at?: string;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [planFilter, setPlanFilter] = useState<'all' | 'unsubscribed' | 'plus' | 'pro'>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | 'artist' | 'producer' | 'admin'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'deactivated'>('all');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // Deactivate Modal State
  const [deactivateModalUser, setDeactivateModalUser] = useState<UserProfile | null>(null);
  const [deactivating, setDeactivating] = useState(false);

  // Password Update Modal State
  const [passwordModalUser, setPasswordModalUser] = useState<UserProfile | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordCopied, setPasswordCopied] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = {};
      if (session?.access_token) {
        headers['Authorization'] = `Bearer ${session.access_token}`;
      }

      const res = await fetch('/api/users', { headers, cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users || []);
      }
    } catch (err) {
      console.error('Failed to load users:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePlan = async (user: UserProfile, nextPlan: 'expired' | 'plus' | 'pro') => {
    try {
      setUpdatingId(user.id);
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (session?.access_token) {
        headers['Authorization'] = `Bearer ${session.access_token}`;
      }

      const res = await fetch(`/api/users/${user.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ plan: nextPlan })
      });

      if (res.ok) {
        const resData = await res.json().catch(() => ({}));
        const updatedUser = resData?.user;
        const effectivePlan = nextPlan === 'expired' ? 'free' : nextPlan;
        setUsers(
          users.map((u) =>
            u.id === user.id
              ? {
                  ...u,
                  plan: updatedUser?.plan || effectivePlan,
                  period_resets_at: updatedUser?.period_resets_at ?? u.period_resets_at
                }
              : u
          )
        );
        const planLabel = nextPlan === 'pro' ? 'Caution Pro (₦10k)' : nextPlan === 'plus' ? 'Caution Plus (₦3k)' : 'Unsubscribed/Expired';
        showToast(`Plan updated to ${planLabel} for ${user.display_name}`);
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to update plan');
      }
    } catch (err: any) {
      alert(err.message || 'Error updating plan');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleUpdateRole = async (user: UserProfile, newRole: 'artist' | 'producer' | 'admin') => {
    try {
      setUpdatingId(user.id);
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (session?.access_token) {
        headers['Authorization'] = `Bearer ${session.access_token}`;
      }

      const res = await fetch(`/api/users/${user.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ role: newRole })
      });

      if (res.ok) {
        const newRoles =
          newRole === 'admin'
            ? ['admin', 'producer', 'artist']
            : newRole === 'producer'
            ? ['producer', 'artist']
            : ['artist'];

        setUsers(
          users.map((u) =>
            u.id === user.id
              ? {
                  ...u,
                  primary_role: newRole,
                  roles: newRoles
                }
              : u
          )
        );
        showToast(`Role updated to ${newRole.toUpperCase()} for ${user.display_name}`);
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to update role');
      }
    } catch (err: any) {
      alert(err.message || 'Error updating role');
    } finally {
      setUpdatingId(null);
    }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const handleOpenPasswordModal = (user: UserProfile) => {
    setPasswordModalUser(user);
    setNewPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setPasswordError(null);
    setPasswordCopied(false);
  };

  const handleClosePasswordModal = () => {
    if (passwordSaving) return;
    setPasswordModalUser(null);
    setNewPassword('');
    setConfirmPassword('');
    setPasswordError(null);
  };

  const generateStrongPassword = () => {
    const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789!@#$%&*';
    let generated = '';
    for (let i = 0; i < 14; i++) {
      generated += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setNewPassword(generated);
    setConfirmPassword(generated);
    setShowPassword(true);
    setPasswordError(null);

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(generated).then(() => {
        setPasswordCopied(true);
        setTimeout(() => setPasswordCopied(false), 3000);
      });
    }
  };

  const handleCopyPassword = () => {
    if (!newPassword) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(newPassword).then(() => {
        setPasswordCopied(true);
        setTimeout(() => setPasswordCopied(false), 3000);
      });
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordModalUser) return;

    const trimmed = newPassword.trim();
    if (trimmed.length < 6) {
      setPasswordError('Password must be at least 6 characters long.');
      return;
    }

    if (trimmed !== confirmPassword.trim()) {
      setPasswordError('Passwords do not match. Please re-enter.');
      return;
    }

    try {
      setPasswordSaving(true);
      setPasswordError(null);

      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (session?.access_token) {
        headers['Authorization'] = `Bearer ${session.access_token}`;
      }

      const res = await fetch(`/api/users/${passwordModalUser.id}/password`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ password: trimmed })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update user password');
      }

      const userName = passwordModalUser.display_name || passwordModalUser.email;
      showToast(`Password successfully updated for ${userName}!`);
      handleClosePasswordModal();
    } catch (err: any) {
      setPasswordError(err.message || 'An error occurred while saving the password.');
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleOpenDeactivateModal = (user: UserProfile) => {
    setDeactivateModalUser(user);
  };

  const handleCloseDeactivateModal = () => {
    if (deactivating) return;
    setDeactivateModalUser(null);
  };

  const handleConfirmDeactivate = async () => {
    if (!deactivateModalUser) return;
    try {
      setDeactivating(true);
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = {};
      if (session?.access_token) {
        headers['Authorization'] = `Bearer ${session.access_token}`;
      }

      const res = await fetch(`/api/users/${deactivateModalUser.id}`, {
        method: 'DELETE',
        headers
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to deactivate user');
      }

      setUsers((prev) =>
        prev.map((u) => (u.id === deactivateModalUser.id ? { ...u, is_deactivated: true } : u))
      );
      showToast(`User @${deactivateModalUser.handle} deactivated. Database records are fully preserved.`);
      handleCloseDeactivateModal();
    } catch (err: any) {
      alert(err.message || 'Error deactivating user');
    } finally {
      setDeactivating(false);
    }
  };

  const handleReactivateUser = async (user: UserProfile) => {
    try {
      setUpdatingId(user.id);
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (session?.access_token) {
        headers['Authorization'] = `Bearer ${session.access_token}`;
      }

      const res = await fetch(`/api/users/${user.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ is_deactivated: false })
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to reactivate user');
      }

      setUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, is_deactivated: false } : u))
      );
      showToast(`User @${user.handle} reactivated successfully!`);
    } catch (err: any) {
      alert(err.message || 'Error reactivating user');
    } finally {
      setUpdatingId(null);
    }
  };

  const getEffectiveRole = (u: UserProfile): 'admin' | 'producer' | 'artist' => {
    if (u.primary_role === 'admin' || (u.roles && u.roles.includes('admin'))) return 'admin';
    if (u.primary_role === 'producer' || (u.roles && u.roles.includes('producer'))) return 'producer';
    return 'artist';
  };

  const filtered = users.filter((u) => {
    const effectiveRole = getEffectiveRole(u);

    const matchesSearch =
      u.display_name.toLowerCase().includes(search.toLowerCase()) ||
      u.handle.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase()) ||
      effectiveRole.includes(search.toLowerCase());

    const matchesPlan =
      planFilter === 'all' ||
      (planFilter === 'unsubscribed'
        ? !u.plan || u.plan === 'expired' || u.plan === 'free'
        : u.plan === planFilter);
    const matchesRole = roleFilter === 'all' || effectiveRole === roleFilter;
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'active' ? !u.is_deactivated : Boolean(u.is_deactivated));

    return matchesSearch && matchesPlan && matchesRole && matchesStatus;
  });

  const activeCount = users.filter((u) => !u.is_deactivated).length;
  const deactivatedCount = users.filter((u) => u.is_deactivated).length;
  const proCount = users.filter((u) => u.plan === 'pro').length;
  const plusCount = users.filter((u) => u.plan === 'plus').length;
  const unsubscribedCount = users.filter((u) => !u.plan || u.plan === 'expired' || u.plan === 'free').length;
  const producerCount = users.filter((u) => getEffectiveRole(u) === 'producer').length;
  const artistCount = users.filter((u) => getEffectiveRole(u) === 'artist').length;
  const adminCount = users.filter((u) => getEffectiveRole(u) === 'admin').length;

  return (
    <AdminShell activePath="/users">
      <div className="space-y-6">
        {/* Toast Alert */}
        {toastMessage && (
          <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-white flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 shadow-lg">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
              <span className="text-xs font-semibold text-emerald-300">
                {toastMessage}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="text-gray-400 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              Subscribers & Users
            </h1>
            <p className="text-xs sm:text-sm text-gray-400 mt-0.5">
              Creator profiles, producers, passwords, membership status, and role assignments.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchUsers}
              className="p-2 rounded-xl border border-white/[0.06] bg-[#121316] hover:bg-white/[0.04] text-gray-300 transition-colors cursor-pointer"
              title="Refresh User Registry"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-[#e53935]' : ''}`} />
            </button>
          </div>
        </div>

        {/* Metric Cards */}
        <div className="grid gap-4 grid-cols-2 sm:grid-cols-5">
          <div className="rounded-2xl border border-white/[0.06] bg-[#12141c] p-4 sm:p-5 shadow-sm hover:border-white/[0.12] transition-colors">
            <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block">Total Accounts</span>
            <span className="text-2xl font-black text-white tracking-tight mt-1 block">
              {users.length}
            </span>
            <span className="text-[11px] text-gray-500 mt-1 block">Registered profiles</span>
          </div>

          <div className="rounded-2xl border border-emerald-500/20 bg-emerald-950/10 p-4 sm:p-5 shadow-sm hover:border-emerald-500/30 transition-colors">
            <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider block flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> Active Users
            </span>
            <span className="text-2xl font-black text-emerald-300 tracking-tight mt-1 block">
              {activeCount}
            </span>
            <span className="text-[11px] text-emerald-500/70 mt-1 block">Full access enabled</span>
          </div>

          <div className="rounded-2xl border border-red-500/20 bg-red-950/10 p-4 sm:p-5 shadow-sm hover:border-red-500/30 transition-colors">
            <span className="text-[11px] font-bold text-red-400 uppercase tracking-wider block flex items-center gap-1.5">
              <UserX className="h-3.5 w-3.5 text-red-400" /> Deactivated
            </span>
            <span className="text-2xl font-black text-red-300 tracking-tight mt-1 block">
              {deactivatedCount}
            </span>
            <span className="text-[11px] text-red-400/60 mt-1 block">Soft-deleted / suspended</span>
          </div>

          <div className="rounded-2xl border border-white/[0.06] bg-[#12141c] p-4 sm:p-5 shadow-sm hover:border-white/[0.12] transition-colors">
            <span className="text-[11px] font-bold text-amber-400 block flex items-center gap-1.5 uppercase tracking-wider">
              <Sliders className="h-3.5 w-3.5" /> Producers
            </span>
            <span className="text-2xl font-black text-white tracking-tight mt-1 block">
              {producerCount}
            </span>
            <span className="text-[11px] text-gray-500 mt-1 block">Creator studio cleared</span>
          </div>

          <div className="rounded-2xl border border-white/[0.06] bg-[#12141c] p-4 sm:p-5 shadow-sm hover:border-white/[0.12] transition-colors col-span-2 sm:col-span-1">
            <span className="text-[11px] font-bold text-sky-400 block flex items-center gap-1.5 uppercase tracking-wider">
              <Mic2 className="h-3.5 w-3.5" /> Artists
            </span>
            <span className="text-2xl font-black text-white tracking-tight mt-1 block">
              {artistCount}
            </span>
            <span className="text-[11px] text-gray-500 mt-1 block">Buyers & listeners</span>
          </div>
        </div>

        {/* Toolbar & Filters */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 p-3 rounded-lg border border-zinc-800 bg-zinc-900/50">
          <div className="relative w-full lg:w-72">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, handle, email..."
              className="w-full bg-zinc-900 border border-zinc-800 rounded-md py-1.5 pl-8 pr-7 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-zinc-700"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-2 text-zinc-500 hover:text-zinc-300"
                title="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Status Filter Chips */}
            <div className="flex items-center gap-1 border-r border-zinc-800 pr-2 mr-1">
              <span className="text-[10px] uppercase font-mono text-zinc-500 mr-1 hidden sm:inline">Status:</span>
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  statusFilter === 'all'
                    ? 'bg-zinc-800 text-white font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                All ({users.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('active')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  statusFilter === 'active'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Active ({activeCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('deactivated')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  statusFilter === 'deactivated'
                    ? 'bg-red-500/20 text-red-300 border border-red-500/40 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Deactivated ({deactivatedCount})
              </button>
            </div>

            {/* Role Filter Chips */}
            <div className="flex items-center gap-1 border-r border-zinc-800 pr-2 mr-1">
              <span className="text-[10px] uppercase font-mono text-zinc-500 mr-1 hidden sm:inline">Role:</span>
              <button
                type="button"
                onClick={() => setRoleFilter('all')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  roleFilter === 'all'
                    ? 'bg-zinc-800 text-white font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setRoleFilter('producer')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  roleFilter === 'producer'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Producers ({producerCount})
              </button>
              <button
                type="button"
                onClick={() => setRoleFilter('artist')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  roleFilter === 'artist'
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Artists ({artistCount})
              </button>
              <button
                type="button"
                onClick={() => setRoleFilter('admin')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  roleFilter === 'admin'
                    ? 'bg-[#2dd4bf]/20 text-[#2dd4bf] border border-[#2dd4bf]/40 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Admins ({adminCount})
              </button>
            </div>

            {/* Plan Filter */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPlanFilter('all')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  planFilter === 'all'
                    ? 'bg-zinc-800 text-white font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                All Plans
              </button>
              <button
                type="button"
                onClick={() => setPlanFilter('pro')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  planFilter === 'pro'
                    ? 'bg-teal-500/20 text-teal-300 border border-teal-500/40 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Pro ({proCount})
              </button>
              <button
                type="button"
                onClick={() => setPlanFilter('plus')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  planFilter === 'plus'
                    ? 'bg-zinc-800 text-[#2dd4bf] font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Plus ({plusCount})
              </button>
              <button
                type="button"
                onClick={() => setPlanFilter('unsubscribed')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  planFilter === 'unsubscribed'
                    ? 'bg-red-500/20 text-red-300 border border-red-500/30 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Expired / Unsubscribed ({unsubscribedCount})
              </button>
            </div>
          </div>
        </div>

        {/* Users Table */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-900/80 border-b border-zinc-800 text-zinc-400 font-medium uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3 px-4">User Profile</th>
                  <th className="py-3 px-4">Role Management</th>
                  <th className="py-3 px-4">Subscription Plan</th>
                  <th className="py-3 px-4">Registered Date</th>
                  <th className="py-3 px-4 text-right">Account Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-zinc-400">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <div className="h-5 w-5 border-2 border-[#2dd4bf] border-t-transparent rounded-full animate-spin" />
                        <span className="text-xs text-zinc-500">Loading user registry...</span>
                      </div>
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-zinc-500">
                      <Users className="h-8 w-8 text-zinc-700 mx-auto mb-2" />
                      <p className="font-medium text-zinc-300">No matching users found</p>
                    </td>
                  </tr>
                ) : (
                  filtered.map((u) => {
                    const isPlus = u.plan === 'plus';
                    const isPro = u.plan === 'pro';
                    const isUpdating = updatingId === u.id;
                    const effectiveRole = getEffectiveRole(u);

                    return (
                      <tr
                        key={u.id}
                        className={`transition-colors ${
                          u.is_deactivated
                            ? 'bg-red-950/15 hover:bg-red-950/25 border-l-2 border-red-500/60'
                            : 'hover:bg-zinc-800/30'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div
                              className={`h-8 w-8 rounded-full border flex items-center justify-center text-xs font-bold text-white shrink-0 overflow-hidden ${
                                u.is_deactivated
                                  ? 'bg-zinc-900 border-red-500/40 text-red-300'
                                  : 'bg-zinc-800 border-zinc-700'
                              }`}
                            >
                              {u.avatar_url ? (
                                <img
                                  src={u.avatar_url}
                                  alt={u.display_name}
                                  className={`h-full w-full object-cover ${
                                    u.is_deactivated ? 'grayscale opacity-60' : ''
                                  }`}
                                />
                              ) : (
                                u.display_name.charAt(0).toUpperCase()
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`font-semibold block truncate ${
                                    u.is_deactivated ? 'text-zinc-400 line-through' : 'text-white'
                                  }`}
                                >
                                  {u.display_name}
                                </span>
                                {u.is_deactivated && (
                                  <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-red-300 bg-red-500/20 px-1.5 py-0.5 rounded border border-red-500/30">
                                    Deactivated
                                  </span>
                                )}
                              </div>
                              <span className="text-[10px] text-zinc-500 font-mono block truncate">
                                @{u.handle} • {u.email}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Interactive Role Assignment */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            {effectiveRole === 'admin' ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2dd4bf] bg-[#2dd4bf]/10 px-2.5 py-0.5 rounded-md border border-[#2dd4bf]/30">
                                <ShieldCheck className="h-3 w-3" /> Admin
                              </span>
                            ) : effectiveRole === 'producer' ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300 bg-amber-500/10 px-2.5 py-0.5 rounded-md border border-amber-500/30">
                                <Sliders className="h-3 w-3" /> Producer
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-300 bg-sky-500/10 px-2.5 py-0.5 rounded-md border border-sky-500/30">
                                <Mic2 className="h-3 w-3" /> Artist
                              </span>
                            )}

                            {/* Dropdown to change role */}
                            <div className="relative inline-block">
                              <select
                                disabled={isUpdating}
                                value={effectiveRole}
                                onChange={(e) =>
                                  handleUpdateRole(u, e.target.value as 'artist' | 'producer' | 'admin')
                                }
                                className="bg-zinc-800 hover:bg-zinc-750 text-zinc-200 border border-zinc-700 text-[11px] rounded px-2 py-0.5 pr-6 cursor-pointer focus:outline-none focus:border-[#2dd4bf] appearance-none disabled:opacity-50"
                                title="Change user role"
                              >
                                <option value="artist">Role: Artist</option>
                                <option value="producer">Role: Producer</option>
                                <option value="admin">Role: Admin</option>
                              </select>
                              <ChevronDown className="h-3 w-3 text-zinc-400 absolute right-1.5 top-1.5 pointer-events-none" />
                            </div>

                            {isUpdating && (
                              <Loader2 className="h-3.5 w-3.5 text-[#2dd4bf] animate-spin shrink-0" />
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          {isPro ? (
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-teal-300 bg-teal-500/15 px-2.5 py-0.5 rounded-full border border-teal-500/40 shadow-xs">
                              <Crown className="h-3 w-3 text-teal-300" /> Caution Pro (₦10k)
                            </span>
                          ) : isPlus ? (
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#2dd4bf] bg-[#2dd4bf]/10 px-2.5 py-0.5 rounded-full border border-[#2dd4bf]/30">
                              <Crown className="h-3 w-3" /> Caution Plus (₦3k)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-400 bg-red-500/10 px-2.5 py-0.5 rounded-full border border-red-500/30">
                              Expired / Unsubscribed
                            </span>
                          )}

                          {(isPro || isPlus) && (() => {
                            const resetTime = u.period_resets_at
                              ? new Date(u.period_resets_at).getTime()
                              : u.created_at
                              ? new Date(u.created_at).getTime() + 30 * 24 * 60 * 60 * 1000
                              : Date.now() + 30 * 24 * 60 * 60 * 1000;
                            const days = Math.max(0, Math.ceil((resetTime - Date.now()) / (1000 * 60 * 60 * 24)));
                            const resetDate = new Date(resetTime).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
                            return (
                              <div className="text-[10px] text-zinc-400 font-mono mt-1 flex items-center gap-1">
                                <Clock className="h-2.5 w-2.5 text-emerald-400 shrink-0" />
                                <span>{days}d left (resets {resetDate})</span>
                              </div>
                            );
                          })()}
                        </td>

                        <td className="py-3 px-4 text-zinc-400 font-mono text-[11px]">
                          {u.created_at
                            ? new Date(u.created_at).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric'
                              })
                            : 'N/A'}
                        </td>

                        {/* Actions: Update Password + Plan Selector + Deactivate / Reactivate */}
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {/* Update Password Button */}
                            <button
                              type="button"
                              onClick={() => handleOpenPasswordModal(u)}
                              className="text-xs font-semibold px-2.5 py-1.5 rounded-md border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 hover:text-white transition-all cursor-pointer flex items-center gap-1.5 shadow-xs"
                              title={`Update password for ${u.display_name}`}
                            >
                              <KeyRound className="h-3.5 w-3.5 text-[#2dd4bf]" />
                              <span>Password</span>
                            </button>

                            {/* Plan Selection Dropdown */}
                            <div className="relative inline-block">
                              <select
                                disabled={isUpdating || u.is_deactivated}
                                value={u.plan === 'pro' ? 'pro' : u.plan === 'plus' ? 'plus' : 'expired'}
                                onChange={(e) =>
                                  handleUpdatePlan(u, e.target.value as 'expired' | 'plus' | 'pro')
                                }
                                className="bg-zinc-800 hover:bg-zinc-750 text-zinc-200 border border-zinc-700 text-xs font-medium rounded-md px-2.5 py-1.5 pr-7 cursor-pointer focus:outline-none focus:border-[#2dd4bf] appearance-none disabled:opacity-50"
                                title="Change user subscription tier"
                              >
                                <option value="expired">Expired / Unsubscribed</option>
                                <option value="plus">Plan: Caution Plus (₦3k)</option>
                                <option value="pro">Plan: Caution Pro (₦10k)</option>
                              </select>
                              <ChevronDown className="h-3.5 w-3.5 text-zinc-400 absolute right-2 top-2 pointer-events-none" />
                            </div>

                            {/* Deactivate / Reactivate Button */}
                            {u.is_deactivated ? (
                              <button
                                type="button"
                                disabled={isUpdating}
                                onClick={() => handleReactivateUser(u)}
                                className="text-xs font-semibold px-2.5 py-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 hover:text-emerald-200 transition-all cursor-pointer flex items-center gap-1.5 shadow-xs disabled:opacity-50"
                                title={`Reactivate account for ${u.display_name}`}
                              >
                                <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
                                <span>Reactivate</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isUpdating}
                                onClick={() => handleOpenDeactivateModal(u)}
                                className="text-xs font-semibold px-2.5 py-1.5 rounded-md border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 text-red-400 hover:text-red-300 transition-all cursor-pointer flex items-center gap-1.5 shadow-xs disabled:opacity-50"
                                title={`Deactivate / Soft-Delete user ${u.display_name}`}
                              >
                                <Trash2 className="h-3.5 w-3.5 text-red-400" />
                                <span>Delete</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ADMIN PASSWORD UPDATE MODAL */}
      {passwordModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="relative w-full max-w-md rounded-2xl bg-[#121316] border border-zinc-800 p-6 shadow-2xl text-white space-y-5 animate-in zoom-in-95 duration-150">
            {/* Close Button */}
            <button
              type="button"
              onClick={handleClosePasswordModal}
              disabled={passwordSaving}
              className="absolute top-4 right-4 p-1.5 text-zinc-400 hover:text-white rounded-full bg-zinc-800/60 hover:bg-zinc-800 transition-colors disabled:opacity-50"
              aria-label="Close modal"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Modal Header */}
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#04564f]/40 border border-[#2dd4bf]/40 flex items-center justify-center text-[#2dd4bf] shrink-0">
                <KeyRound className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1 pr-6">
                <h3 className="text-base font-bold text-white tracking-tight">
                  Update Account Password
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5 truncate">
                  Set a new secure password for <span className="text-white font-medium">{passwordModalUser.display_name}</span>
                </p>
              </div>
            </div>

            {/* User Details Badge */}
            <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-between">
              <div className="min-w-0 pr-2">
                <span className="text-xs font-semibold text-white block truncate">
                  {passwordModalUser.email}
                </span>
                <span className="text-[11px] text-zinc-500 font-mono block">
                  @{passwordModalUser.handle}
                </span>
              </div>
              <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase shrink-0 ${
                getEffectiveRole(passwordModalUser) === 'admin'
                  ? 'bg-[#2dd4bf]/10 text-[#2dd4bf] border border-[#2dd4bf]/30'
                  : getEffectiveRole(passwordModalUser) === 'producer'
                  ? 'bg-amber-500/10 text-amber-300 border border-amber-500/30'
                  : 'bg-sky-500/10 text-sky-300 border border-sky-500/30'
              }`}>
                {getEffectiveRole(passwordModalUser)}
              </span>
            </div>

            {/* Error Message */}
            {passwordError && (
              <div className="p-3 rounded-xl bg-red-950/40 border border-red-800/60 text-red-200 flex items-center gap-2 text-xs">
                <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
                <span>{passwordError}</span>
              </div>
            )}

            {/* Password Form */}
            <form onSubmit={handleSavePassword} className="space-y-4">
              {/* New Password */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-zinc-300">
                    New Password
                  </label>
                  <button
                    type="button"
                    onClick={generateStrongPassword}
                    className="text-[11px] text-[#2dd4bf] hover:text-[#20b8a4] flex items-center gap-1 font-medium transition-colors cursor-pointer"
                  >
                    <Wand2 className="h-3 w-3" />
                    <span>Generate Strong</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      setPasswordError(null);
                    }}
                    placeholder="Enter at least 6 characters"
                    required
                    minLength={6}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#2dd4bf] pr-20 font-mono"
                  />
                  <div className="absolute right-2 top-2 flex items-center gap-1">
                    {newPassword && (
                      <button
                        type="button"
                        onClick={handleCopyPassword}
                        className="p-1 text-zinc-400 hover:text-white rounded hover:bg-zinc-800 transition-colors"
                        title="Copy password"
                      >
                        {passwordCopied ? (
                          <Check className="h-3.5 w-3.5 text-[#2dd4bf]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="p-1 text-zinc-400 hover:text-white rounded hover:bg-zinc-800 transition-colors"
                      title={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
                {passwordCopied && (
                  <span className="text-[10px] text-[#2dd4bf] font-medium mt-1 block">
                    ✓ Password copied to clipboard!
                  </span>
                )}
              </div>

              {/* Confirm Password */}
              <div>
                <label className="text-xs font-medium text-zinc-300 block mb-1.5">
                  Confirm Password
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setPasswordError(null);
                  }}
                  placeholder="Re-enter password to confirm"
                  required
                  minLength={6}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#2dd4bf] font-mono"
                />
              </div>

              <div className="p-3 rounded-lg bg-zinc-900/60 border border-zinc-800/80 text-[11px] text-zinc-400 leading-relaxed">
                Updating this password takes effect immediately in Supabase Auth. The user/producer can immediately log in with their new credentials.
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={handleClosePasswordModal}
                  disabled={passwordSaving}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-400 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={passwordSaving || !newPassword || newPassword.length < 6}
                  className="px-5 py-2 rounded-xl bg-[#04564f] hover:bg-[#03453f] text-[#2dd4bf] text-xs font-bold uppercase tracking-wider flex items-center gap-2 border border-[#2dd4bf]/40 transition-all shadow-md cursor-pointer disabled:opacity-50"
                >
                  {passwordSaving ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Updating...</span>
                    </>
                  ) : (
                    <>
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Save Password</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DEACTIVATE CONFIRMATION MODAL (Soft-Delete) */}
      {deactivateModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="relative w-full max-w-md rounded-2xl bg-[#121316] border border-red-500/30 p-6 shadow-2xl text-white space-y-5 animate-in zoom-in-95 duration-150">
            {/* Close Button */}
            <button
              type="button"
              onClick={handleCloseDeactivateModal}
              disabled={deactivating}
              className="absolute top-4 right-4 p-1.5 text-zinc-400 hover:text-white rounded-full bg-zinc-800/60 hover:bg-zinc-800 transition-colors disabled:opacity-50"
              aria-label="Close modal"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Modal Header */}
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400 shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1 pr-6">
                <h3 className="text-base font-bold text-white tracking-tight">
                  Deactivate User Account
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Soft-delete user without deleting database records
                </p>
              </div>
            </div>

            {/* Target User Info */}
            <div className="p-3.5 rounded-xl bg-zinc-900/80 border border-zinc-800 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-sm font-bold text-white block">
                    {deactivateModalUser.display_name}
                  </span>
                  <span className="text-xs text-zinc-400 font-mono block">
                    @{deactivateModalUser.handle}
                  </span>
                </div>
                <span className="text-xs text-zinc-300 font-mono">
                  {deactivateModalUser.email}
                </span>
              </div>
            </div>

            {/* Safety Explainer Banner */}
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-200 text-xs space-y-1.5">
              <div className="font-semibold flex items-center gap-1.5 text-amber-300">
                <Shield className="h-4 w-4 shrink-0 text-amber-400" />
                <span>Safe Soft-Delete (No Data Loss)</span>
              </div>
              <p className="text-[11px] text-amber-300/80 leading-relaxed">
                This user will be immediately suspended and prevented from logging in. Their profile, uploaded beats, licenses, purchase history, and analytics will <strong>NOT</strong> be deleted from the database. You can reactivate this account at any time.
              </p>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={handleCloseDeactivateModal}
                disabled={deactivating}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-400 hover:text-white bg-zinc-800 hover:bg-zinc-700 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeactivate}
                disabled={deactivating}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-500 transition-colors flex items-center gap-2 shadow-lg shadow-red-900/20 cursor-pointer disabled:opacity-50"
              >
                {deactivating ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Deactivating...</span>
                  </>
                ) : (
                  <>
                    <UserX className="h-3.5 w-3.5" />
                    <span>Deactivate Account</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
