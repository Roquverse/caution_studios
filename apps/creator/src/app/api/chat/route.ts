import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { supabase as publicSupabase, getServiceRoleClient } from '../../../lib/supabaseClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const KNOWN_ADMIN_IDS = [
  'c855e1b8-b34c-4b1d-986b-373e70ec423f', // admin@cautionstudioz.com (Studio Admin)
  '9db03bfb-2dc1-42dd-888c-32daa24fe93a'  // admin@caution.studio
];

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://yvsoqighrijqqnojelgp.supabase.co';
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inl2c29xaWdocmlqcXFub2plbGdwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEwMjcxMzYsImV4cCI6MjEwNjYwMzEzNn0.eBZi2DiW5BKP2Fi_-uFnJkKuCvFOHXfzY91tPbqfuZ0';

function parseCookie(cookieHeader: string, name: string): string | null {
  if (!cookieHeader) return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]+)`));
  if (!match || !match[1]) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

async function resolveAuthenticatedUser(req: NextRequest): Promise<{ id: string; email?: string } | null> {
  const authHeader = req.headers.get('authorization');
  const bearerToken = authHeader ? authHeader.replace(/^Bearer\s+/i, '').trim() : '';

  if (bearerToken && bearerToken !== 'undefined' && bearerToken !== 'null') {
    try {
      const { data: { user } } = await publicSupabase.auth.getUser(bearerToken);
      if (user?.id) return { id: user.id, email: user.email };
    } catch {}
  }

  const cookieHeader = req.headers.get('cookie') || '';
  const cookieToken = parseCookie(cookieHeader, 'sb-token');
  if (cookieToken && cookieToken !== 'undefined' && cookieToken !== 'null') {
    try {
      const { data: { user } } = await publicSupabase.auth.getUser(cookieToken);
      if (user?.id) return { id: user.id, email: user.email };
    } catch {}
  }

  const refreshToken = parseCookie(cookieHeader, 'sb-refresh');
  if (refreshToken && refreshToken !== 'undefined' && refreshToken !== 'null') {
    try {
      const tempClient = createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false } });
      const { data } = await tempClient.auth.refreshSession({ refresh_token: refreshToken });
      if (data?.user?.id) return { id: data.user.id, email: data.user.email };
    } catch {}
  }

  return null;
}

function safeTime(dateVal: unknown, fallback = 'Support'): string {
  if (!dateVal) return fallback;
  try {
    const d = new Date(String(dateVal));
    if (Number.isNaN(d.getTime())) return fallback;
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return fallback;
  }
}

function resolveUserRoleLabel(roles?: unknown, meta?: any): 'Admin' | 'Producer' | 'Artist' {
  const roleArr: string[] = Array.isArray(roles) ? roles.map((r) => String(r).toLowerCase()) : [];
  const metaPrimary = String(meta?.primary_role || meta?.role || '').toLowerCase();
  const metaRoles: string[] = Array.isArray(meta?.roles) ? meta.roles.map((r: any) => String(r).toLowerCase()) : [];
  const all = new Set([...roleArr, ...metaRoles, ...(metaPrimary ? [metaPrimary] : [])]);
  if (all.has('admin') || all.has('superadmin')) return 'Admin';
  if (all.has('producer')) return 'Producer';
  return 'Artist';
}

export async function GET(req: NextRequest) {
  try {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser?.id) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const userId = authUser.id;
    const supabase = getServiceRoleClient();

    // 1. Resolve Admin IDs
    const { data: adminUsers } = await supabase
      .from('admin_users')
      .select('user_id, email, is_active')
      .eq('is_active', true);

    const adminIds = new Set<string>(KNOWN_ADMIN_IDS);
    let primaryAdminId = KNOWN_ADMIN_IDS[0];

    for (const a of adminUsers || []) {
      if (!a.user_id || a.user_id === '64d47dcb-3d1f-41dd-8400-46f39c5b0750') continue;
      adminIds.add(a.user_id);
      if (a.email === 'admin@cautionstudioz.com' || a.email === 'admin@caution.studio') {
        primaryAdminId = a.user_id;
      }
    }
    adminIds.delete('64d47dcb-3d1f-41dd-8400-46f39c5b0750');

    // 2. Fetch all chats involving this user (service role bypasses RLS quirks)
    const { data: chatsData, error: chatsErr } = await supabase
      .from('chats')
      .select('*')
      .or(`sender_id.eq.${userId},recipient_id.eq.${userId}`)
      .order('created_at', { ascending: true });

    if (chatsErr) {
      return NextResponse.json({ error: chatsErr.message }, { status: 500 });
    }

    // 3. Fetch profiles & auth users so we can resolve thread names AND provide Users directory
    const { data: profilesData } = await supabase
      .from('profiles')
      .select('id, display_name, handle, avatar_url, roles, created_at')
      .order('created_at', { ascending: false });

    const authMetaMap = new Map<string, { email?: string; name?: string; handle?: string; user_metadata?: any }>();
    try {
      let page = 1;
      const perPage = 1000;
      let hasMore = true;
      while (hasMore) {
        const { data: authList, error: listErr } = await supabase.auth.admin.listUsers({ page, perPage });
        const users = authList?.users || [];
        for (const u of users) {
          if (!u.id) continue;
          const m = u.user_metadata || {};
          authMetaMap.set(u.id, {
            email: u.email || '',
            name: m.display_name || m.full_name || m.name || '',
            handle: m.handle || '',
            user_metadata: m
          });
        }
        if (listErr || users.length < perPage) {
          hasMore = false;
        } else {
          page += 1;
        }
      }
    } catch {}

    const profileMap = new Map<string, any>();
    for (const p of profilesData || []) {
      if (p?.id) profileMap.set(p.id, p);
    }

    const isMessageAdminSupport = (msg: any) => {
      if (!msg?.sender_id || !msg?.recipient_id) return false;
      return (
        adminIds.has(msg.sender_id) ||
        adminIds.has(msg.recipient_id) ||
        msg.sender_id === msg.recipient_id
      );
    };

    // 4. Group messages by counterpart thread
    const threadMap = new Map<string, any[]>();
    for (const msg of chatsData || []) {
      const threadKey = isMessageAdminSupport(msg)
        ? primaryAdminId
        : msg.sender_id === userId
        ? msg.recipient_id
        : msg.sender_id;

      if (!threadKey) continue;
      if (!threadMap.has(threadKey)) threadMap.set(threadKey, []);
      threadMap.get(threadKey)!.push(msg);
    }

    // Always pin Official Caution Studio Executive Admin thread
    if (!threadMap.has(primaryAdminId) && userId !== primaryAdminId) {
      threadMap.set(primaryAdminId, []);
    }

    const resolveParticipantDisplay = (otherId: string) => {
      const prof = profileMap.get(otherId);
      const auth = authMetaMap.get(otherId);
      const isAdmin = otherId === primaryAdminId || adminIds.has(otherId);

      if (isAdmin) {
        return {
          isAdmin: true,
          name: 'Caution Studio Executive Admin',
          handle: '@caution_admin',
          avatar: '/images/caution_admin_avatar.png',
          roleLabel: 'Admin' as const,
          project: 'Platform Operations & Support'
        };
      }

      const rawName = (prof?.display_name || auth?.name || prof?.handle || auth?.handle || '').trim();
      const fallbackEmailName = auth?.email ? auth.email.split('@')[0] : '';
      const name = rawName || fallbackEmailName || `Studio User (${otherId.slice(0, 5)})`;
      const rawHandle = (prof?.handle || auth?.handle || fallbackEmailName || 'user').replace(/^@/, '');
      const roleLabel = resolveUserRoleLabel(prof?.roles, auth?.user_metadata);

      return {
        isAdmin: false,
        name,
        handle: `@${rawHandle}`,
        avatar: prof?.avatar_url || '',
        roleLabel,
        project: roleLabel === 'Producer' ? 'Producer Collaboration' : 'Artist / Studio Collaboration'
      };
    };

    const threads: any[] = [];
    threadMap.forEach((msgs, otherId) => {
      const info = resolveParticipantDisplay(otherId);
      const lastMsg = msgs[msgs.length - 1];
      const timeStr = lastMsg ? safeTime(lastMsg.created_at, 'Now') : info.isAdmin ? 'Support' : 'New';

      let lastPreview =
        lastMsg?.content ||
        (info.isAdmin
          ? 'Direct conversation with Caution Studio Executive Admin'
          : `Chat with ${info.name}`);
      if (lastMsg?.media_type === 'image') lastPreview = '📷 [Image attachment]';
      else if (lastMsg?.media_type === 'audio') lastPreview = '🎵 [Audio voice message]';

      threads.push({
        counterpartId: otherId,
        artistName: info.name,
        artistHandle: info.handle,
        avatar: info.avatar,
        roleLabel: info.roleLabel,
        lastMessage: lastPreview,
        time: timeStr,
        unread: false,
        project: info.project,
        isAdmin: info.isAdmin,
        messages: msgs
      });
    });

    threads.sort((a, b) => {
      if (a.isAdmin && !b.isAdmin) return -1;
      if (!a.isAdmin && b.isAdmin) return 1;
      const timeA = a.messages.length > 0 ? new Date(a.messages[a.messages.length - 1].created_at || 0).getTime() || 0 : 0;
      const timeB = b.messages.length > 0 ? new Date(b.messages[b.messages.length - 1].created_at || 0).getTime() || 0 : 0;
      return timeB - timeA;
    });

    // 5. Build Users Directory (Admin + Producers + Artists) for "Users / New Chat" drawer/modal
    const seenUserIds = new Set<string>();
    const usersDirectory: any[] = [];

    if (userId !== primaryAdminId) {
      seenUserIds.add(primaryAdminId);
      usersDirectory.push({
        id: primaryAdminId,
        display_name: 'Caution Studio Executive Admin',
        handle: '@caution_admin',
        avatar_url: '/images/caution_admin_avatar.png',
        role: 'Admin',
        isAdmin: true
      });
    }

    for (const p of profilesData || []) {
      if (!p?.id || p.id === userId || seenUserIds.has(p.id) || adminIds.has(p.id)) continue;
      seenUserIds.add(p.id);
      const info = resolveParticipantDisplay(p.id);
      usersDirectory.push({
        id: p.id,
        display_name: info.name,
        handle: info.handle,
        avatar_url: info.avatar,
        role: info.roleLabel,
        isAdmin: false
      });
    }

    return NextResponse.json(
      {
        userId,
        primaryAdminId,
        allAdminIds: Array.from(adminIds),
        threads,
        users: usersDirectory
      },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  } catch (err: any) {
    console.error('Error in Creator GET /api/chat:', err);
    return NextResponse.json({ error: err?.message || 'Internal error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser?.id) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const body = await req.json();
    const {
      recipientId,
      content,
      mediaUrl,
      mediaKey,
      mediaType,
      mediaName,
      mediaSize,
      isAdminRecipient
    } = body;

    if (!recipientId) {
      return NextResponse.json({ error: 'recipientId is required' }, { status: 400 });
    }

    const trimmedContent = typeof content === 'string' ? content.trim() : '';
    if (!trimmedContent && !mediaUrl) {
      return NextResponse.json({ error: 'Message content or media attachment is required' }, { status: 400 });
    }

    const isRecipientAdmin = Boolean(isAdminRecipient) || KNOWN_ADMIN_IDS.includes(recipientId);
    if (!isRecipientAdmin && trimmedContent) {
      const hasPhoneOrEmail = /(\+?\d{10,14}|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/.test(
        trimmedContent
      );
      if (hasPhoneOrEmail) {
        return NextResponse.json(
          {
            error:
              'Caution Studio Contact Protection: External phone numbers and emails are masked. Please coordinate stems and licensing directly inside Caution Studio.'
          },
          { status: 400 }
        );
      }
    }

    const supabase = getServiceRoleClient();
    const { data: insertedMsg, error: insertErr } = await supabase
      .from('chats')
      .insert({
        sender_id: authUser.id,
        recipient_id: recipientId,
        content: trimmedContent || null,
        media_url: mediaUrl || null,
        media_key: mediaKey || null,
        media_type: mediaType || null,
        media_name: mediaName || null,
        media_size: mediaSize || null,
        is_encrypted: !isRecipientAdmin,
        has_contact_info: false
      })
      .select('*')
      .single();

    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, message: insertedMsg });
  } catch (err: any) {
    console.error('Error in Creator POST /api/chat:', err);
    return NextResponse.json({ error: err?.message || 'Failed to send message' }, { status: 500 });
  }
}
