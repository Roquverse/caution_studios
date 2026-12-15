'use client';

import React, { useState, useEffect, useRef } from 'react';
import { CreatorShell } from '../../components/CreatorShell';
import {
  MessageSquare,
  ShieldCheck,
  Send,
  Paperclip,
  Lock,
  Music,
  Sparkles,
  Loader2,
  Play,
  Pause,
  Download,
  X,
  ArrowLeft,
  Plus,
  Search,
  RefreshCw,
  Users
} from 'lucide-react';
import { supabase } from '../../lib/supabase';

interface ChatMessage {
  id: string;
  sender_id: string;
  recipient_id: string;
  content: string | null;
  media_url?: string | null;
  media_key?: string | null;
  media_type?: 'image' | 'audio' | 'file' | null;
  media_name?: string | null;
  media_size?: number | null;
  media_duration?: number | null;
  created_at: string;
  beat_id?: string | null;
  order_id?: string | null;
}

interface ChatThread {
  counterpartId: string;
  artistName: string;
  artistHandle: string;
  avatar: string;
  lastMessage: string;
  time: string;
  unread: boolean;
  project: string;
  roleLabel?: string;
  isAdmin?: boolean;
  messages: ChatMessage[];
}

interface DirectoryUser {
  id: string;
  display_name: string;
  handle: string;
  avatar_url?: string;
  role: string;
  isAdmin?: boolean;
}

function safeText(val: unknown, fallback = ''): string {
  if (typeof val === 'string') return val;
  if (val === null || val === undefined) return fallback;
  return String(val);
}

function safeTime(dateVal: unknown, fallback = ''): string {
  if (!dateVal) return fallback;
  try {
    const d = new Date(String(dateVal));
    if (Number.isNaN(d.getTime())) return fallback;
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return fallback;
  }
}

export default function StudioChatPage() {
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const currentUserIdRef = useRef<string | null>(null);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeCounterpartId, setActiveCounterpartId] = useState<string | null>(null);
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [threadSearch, setThreadSearch] = useState('');
  const [isUsersModalOpen, setIsUsersModalOpen] = useState(false);
  const [directoryUsers, setDirectoryUsers] = useState<DirectoryUser[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);

  // Staged Media Attachment
  const [stagedFile, setStagedFile] = useState<File | null>(null);
  const [stagedPreviewUrl, setStagedPreviewUrl] = useState<string | null>(null);
  const [stagedFileType, setStagedFileType] = useState<'image' | 'audio' | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Audio Playback
  const [playingAudioUrl, setPlayingAudioUrl] = useState<string | null>(null);
  const [audioCurrentTime, setAudioCurrentTime] = useState<number>(0);
  const [audioDuration, setAudioDuration] = useState<number>(0);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  // Image Lightbox
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);

  // WebSocket Realtime & Typing State
  const [isPeerTyping, setIsPeerTyping] = useState(false);
  const [isConnectedWs, setIsConnectedWs] = useState(false);
  const wsChannelRef = useRef<any>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Designated Executive Admin IDs
  const adminIdsRef = useRef<Set<string>>(
    new Set([
      'c855e1b8-b34c-4b1d-986b-373e70ec423f', // Studio Admin (admin@cautionstudioz.com)
      '9db03bfb-2dc1-42dd-888c-32daa24fe93a'  // Caution Admin (admin@caution.studio)
    ])
  );
  const primaryAdminIdRef = useRef<string>('c855e1b8-b34c-4b1d-986b-373e70ec423f');
  const activeCounterpartIdRef = useRef<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const scrollToBottom = () => {
    try {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    } catch {}
  };

  useEffect(() => {
    activeCounterpartIdRef.current = activeCounterpartId;
  }, [activeCounterpartId]);

  useEffect(() => {
    if (currentUserId) currentUserIdRef.current = currentUserId;
  }, [currentUserId]);

  // Checks whether a message belongs to the official executive admin support thread
  const isMessageAdminSupport = (msg: { sender_id?: string; recipient_id?: string }) => {
    if (!msg.sender_id || !msg.recipient_id) return false;
    return (
      adminIdsRef.current.has(msg.sender_id) ||
      adminIdsRef.current.has(msg.recipient_id) ||
      msg.sender_id === msg.recipient_id // System automated beat purchase notifications
    );
  };

  const getCookieValue = (name: string): string | null => {
    if (typeof document === 'undefined') return null;
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]+)`));
    if (!match || !match[1]) return null;
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
  };

  const resolveCreatorAuthToken = async (): Promise<string | null> => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) return session.access_token;
    } catch {}

    const cookieToken = getCookieValue('sb-token');
    const cookieRefresh = getCookieValue('sb-refresh');
    if (cookieToken && cookieRefresh) {
      try {
        const { data: restored } = await supabase.auth.setSession({
          access_token: cookieToken,
          refresh_token: cookieRefresh
        });
        if (restored?.session?.access_token) {
          return restored.session.access_token;
        }
      } catch {}
    }

    return cookieToken;
  };

  const fetchChats = async (silent = false) => {
    try {
      const token = await resolveCreatorAuthToken();
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      // 1. Primary path: server API (service role, resolves threads + users directory cleanly)
      const apiRes = await fetch('/api/chat', {
        headers,
        credentials: 'include',
        cache: 'no-store'
      });

      if (apiRes.ok) {
        const data = await apiRes.json();
        if (data.userId) {
          currentUserIdRef.current = data.userId;
          setCurrentUserId(data.userId);
        }
        if (data.primaryAdminId) {
          primaryAdminIdRef.current = data.primaryAdminId;
        }
        if (Array.isArray(data.allAdminIds)) {
          data.allAdminIds.forEach((id: string) => adminIdsRef.current.add(id));
        }
        if (Array.isArray(data.users)) {
          setDirectoryUsers(data.users);
        }
        if (Array.isArray(data.threads)) {
          const normalizedThreads: ChatThread[] = data.threads.map((t: any) => ({
            counterpartId: safeText(t.counterpartId),
            artistName: safeText(t.artistName, 'Studio User'),
            artistHandle: safeText(t.artistHandle, '@user'),
            avatar: safeText(t.avatar),
            roleLabel: safeText(t.roleLabel, 'User'),
            lastMessage: safeText(t.lastMessage),
            time: safeText(t.time, 'Now'),
            unread: Boolean(t.unread),
            project: safeText(t.project, 'Studio Collaboration'),
            isAdmin: Boolean(t.isAdmin),
            messages: Array.isArray(t.messages) ? t.messages : []
          }));

          setThreads((prev) => {
            // Preserve any newly opened blank thread from Users modal
            const emptyUserThreads = prev.filter(
              (pt) =>
                pt.messages.length === 0 &&
                !normalizedThreads.some((nt) => nt.counterpartId === pt.counterpartId)
            );
            return [...normalizedThreads, ...emptyUserThreads];
          });

          if (normalizedThreads.length > 0 && !activeCounterpartIdRef.current) {
            setActiveCounterpartId(normalizedThreads[0].counterpartId);
          }
          return;
        }
      }

      // 2. Fallback path: client-side query (e.g., if session is still restoring)
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        if (!silent) setLoading(false);
        return;
      }
      currentUserIdRef.current = user.id;
      setCurrentUserId(user.id);

      let adminId = primaryAdminIdRef.current;
      try {
        const adminRes = await fetch('/api/chat/admin-info', { cache: 'no-store' });
        if (adminRes.ok) {
          const adminData = await adminRes.json();
          if (adminData.adminId) {
            adminId = adminData.adminId;
            primaryAdminIdRef.current = adminData.adminId;
          }
          if (Array.isArray(adminData.allAdminIds)) {
            adminData.allAdminIds.forEach((id: string) => adminIdsRef.current.add(id));
          }
        }
      } catch {}

      const { data: chatsData, error: chatsErr } = await supabase
        .from('chats')
        .select('*')
        .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`)
        .order('created_at', { ascending: true });

      if (chatsErr) {
        console.error('Error fetching chats:', chatsErr);
      }

      const chats = chatsData || [];
      const threadMap = new Map<string, ChatMessage[]>();
      chats.forEach((msg: ChatMessage) => {
        const threadKey = isMessageAdminSupport(msg)
          ? adminId
          : msg.sender_id === user.id
          ? msg.recipient_id
          : msg.sender_id;

        if (!threadKey) return;
        if (!threadMap.has(threadKey)) {
          threadMap.set(threadKey, []);
        }
        threadMap.get(threadKey)!.push(msg);
      });

      if (!threadMap.has(adminId)) {
        threadMap.set(adminId, []);
      }

      const nonAdminCounterparts = Array.from(threadMap.keys()).filter(
        (id) => !adminIdsRef.current.has(id) && id !== adminId
      );

      const profileMap = new Map<string, any>();
      if (nonAdminCounterparts.length > 0) {
        const { data: profilesData } = await supabase
          .from('profiles')
          .select('id, display_name, handle, avatar_url, roles')
          .in('id', nonAdminCounterparts);

        (profilesData || []).forEach((p: any) => profileMap.set(p.id, p));
      }

      const builtThreads: ChatThread[] = [];
      threadMap.forEach((msgs, otherId) => {
        const isAdmin = otherId === adminId || adminIdsRef.current.has(otherId);
        const profile = profileMap.get(otherId);
        const lastMsg = msgs[msgs.length - 1];
        const timeStr = lastMsg ? safeTime(lastMsg.created_at, 'Support') : 'Support';

        let lastPreview = safeText(lastMsg?.content, 'Direct conversation with Caution Studio Executive Admin');
        if (lastMsg?.media_type === 'image') lastPreview = '📷 [Image attachment]';
        else if (lastMsg?.media_type === 'audio') lastPreview = '🎵 [Audio voice message]';

        builtThreads.push({
          counterpartId: otherId,
          artistName: isAdmin ? 'Caution Studio Executive Admin' : safeText(profile?.display_name, 'Verified Artist'),
          artistHandle: isAdmin
            ? '@caution_admin'
            : profile?.handle
            ? `@${safeText(profile.handle).replace(/^@/, '')}`
            : '@artist',
          avatar: isAdmin ? '/images/caution_admin_avatar.png' : safeText(profile?.avatar_url),
          roleLabel: isAdmin ? 'Admin' : 'Artist',
          lastMessage: lastPreview,
          time: timeStr,
          unread: false,
          project: isAdmin ? 'Platform Operations & Support' : 'Studio Collaboration',
          isAdmin,
          messages: msgs
        });
      });

      builtThreads.sort((a, b) => {
        if (a.isAdmin && !b.isAdmin) return -1;
        if (!a.isAdmin && b.isAdmin) return 1;
        const timeA = a.messages.length > 0 ? new Date(a.messages[a.messages.length - 1].created_at || 0).getTime() || 0 : 0;
        const timeB = b.messages.length > 0 ? new Date(b.messages[b.messages.length - 1].created_at || 0).getTime() || 0 : 0;
        return timeB - timeA;
      });

      setThreads(builtThreads);
      if (builtThreads.length > 0 && !activeCounterpartIdRef.current) {
        setActiveCounterpartId(builtThreads[0].counterpartId);
      }
    } catch (err: any) {
      console.error('Error loading chats:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  // Realtime instant message appender (safe, pure state updater)
  const appendMessage = (newMsg: ChatMessage) => {
    const activeUid = currentUserIdRef.current;
    if (!newMsg || !activeUid) return;

    const targetAdminId = primaryAdminIdRef.current;
    const counterpartId = isMessageAdminSupport(newMsg)
      ? targetAdminId
      : newMsg.sender_id === activeUid
      ? newMsg.recipient_id
      : newMsg.sender_id;

    if (!counterpartId) return;

    const timeStr = safeTime(newMsg.created_at || Date.now());
    let previewText = safeText(newMsg.content);
    if (newMsg.media_type === 'image') previewText = '📷 [Image attachment]';
    else if (newMsg.media_type === 'audio') previewText = '🎵 [Audio message]';

    let missingThread = false;

    setThreads((prevThreads) => {
      let found = false;
      const updated = prevThreads.map((t) => {
        if (t.counterpartId === counterpartId) {
          found = true;
          const existingMsgs = Array.isArray(t.messages) ? t.messages : [];
          if (
            existingMsgs.some(
              (m) =>
                m.id === newMsg.id ||
                (String(m.id || '').startsWith('temp_') &&
                  safeText(m.content) === safeText(newMsg.content) &&
                  m.sender_id === newMsg.sender_id) ||
                (m.created_at === newMsg.created_at && safeText(m.content) === safeText(newMsg.content))
            )
          ) {
            return t;
          }
          return {
            ...t,
            lastMessage: previewText,
            time: timeStr,
            messages: [...existingMsgs, newMsg]
          };
        }
        return t;
      });

      if (!found) {
        missingThread = true;
        return prevThreads;
      }

      return updated.sort((a, b) => {
        if (a.isAdmin && !b.isAdmin) return -1;
        if (!a.isAdmin && b.isAdmin) return 1;
        const timeA = a.messages.length > 0 ? new Date(a.messages[a.messages.length - 1].created_at || 0).getTime() || 0 : 0;
        const timeB = b.messages.length > 0 ? new Date(b.messages[b.messages.length - 1].created_at || 0).getTime() || 0 : 0;
        return timeB - timeA;
      });
    });

    if (missingThread) {
      setTimeout(() => {
        void fetchChats(true);
      }, 50);
    }
  };

  useEffect(() => {
    void fetchChats();

    const { data: { subscription: authSub } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user?.id) {
        currentUserIdRef.current = session.user.id;
        setCurrentUserId(session.user.id);
        void fetchChats(true);
      }
    });

    let channel: any = null;
    try {
      channel = supabase.channel('caution_realtime_chat', {
        config: {
          broadcast: { self: false }
        }
      });

      wsChannelRef.current = channel;

      // 1. Direct WebSocket broadcast from peer
      channel.on('broadcast', { event: 'chat_message' }, ({ payload }: any) => {
        const uid = currentUserIdRef.current;
        if (
          payload &&
          (payload.recipient_id === uid ||
            payload.sender_id === uid ||
            isMessageAdminSupport(payload))
        ) {
          appendMessage(payload);
          setIsPeerTyping(false);
        }
      });

      // 2. WebSocket typing indicator
      channel.on('broadcast', { event: 'typing' }, ({ payload }: any) => {
        const uid = currentUserIdRef.current;
        if (uid && payload?.targetProducerId === uid) {
          if (payload?.isTyping) {
            setIsPeerTyping(true);
            if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
            typingTimeoutRef.current = setTimeout(() => setIsPeerTyping(false), 3000);
          } else {
            setIsPeerTyping(false);
          }
        }
      });

      // 3. Fallback: Postgres CDC stream
      channel.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chats' }, (payload: any) => {
        const uid = currentUserIdRef.current;
        if (payload?.new) {
          const newMsg = payload.new as ChatMessage;
          if (
            newMsg.recipient_id === uid ||
            newMsg.sender_id === uid ||
            isMessageAdminSupport(newMsg)
          ) {
            appendMessage(newMsg);
          }
        }
      });

      channel.subscribe((status: string) => {
        if (status === 'SUBSCRIBED') {
          setIsConnectedWs(true);
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR') {
          setIsConnectedWs(false);
        }
      });
    } catch (rtErr) {
      console.warn('Creator realtime subscription failed:', rtErr);
    }

    // 4. Reliable periodic sync + tab focus refresh so messages always drop
    const syncInterval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        void fetchChats(true);
      }
    }, 4500);

    const handleFocusSync = () => {
      void fetchChats(true);
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleFocusSync);
    }

    return () => {
      clearInterval(syncInterval);
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleFocusSync);
      }
      authSub.unsubscribe();
      try {
        if (channel) void supabase.removeChannel(channel);
      } catch {}
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [activeCounterpartId, threads]);

  const handleOpenUsersModal = async () => {
    setIsUsersModalOpen(true);
    if (directoryUsers.length === 0) {
      setLoadingUsers(true);
      await fetchChats(true);
      setLoadingUsers(false);
    }
  };

  const handleStartChatWithUser = (u: DirectoryUser) => {
    if (!u?.id) return;
    setIsUsersModalOpen(false);
    const existing = threads.find((t) => t.counterpartId === u.id);
    if (existing) {
      setActiveCounterpartId(u.id);
      setMobileShowChat(true);
      return;
    }

    const newThread: ChatThread = {
      counterpartId: u.id,
      artistName: safeText(u.display_name, 'Studio User'),
      artistHandle: safeText(u.handle, '@user'),
      avatar: safeText(u.avatar_url),
      roleLabel: safeText(u.role, 'Artist'),
      lastMessage: 'Start a conversation',
      time: 'New',
      unread: false,
      project: u.isAdmin ? 'Platform Operations & Support' : `${u.role || 'Studio'} Collaboration`,
      isAdmin: Boolean(u.isAdmin),
      messages: []
    };
    setThreads((prev) => [newThread, ...prev]);
    setActiveCounterpartId(u.id);
    setMobileShowChat(true);
  };

  const activeThread = threads.find((t) => t.counterpartId === activeCounterpartId) || threads[0];

  const threadSearchLower = safeText(threadSearch).toLowerCase();
  const filteredThreads = threads.filter((t) => {
    if (!threadSearchLower) return true;
    return (
      safeText(t.artistName).toLowerCase().includes(threadSearchLower) ||
      safeText(t.artistHandle).toLowerCase().includes(threadSearchLower) ||
      safeText(t.lastMessage).toLowerCase().includes(threadSearchLower)
    );
  });

  // Handle media selection (Image or Audio)
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const lowerName = (file.name || '').toLowerCase();
    const isImg = file.type.startsWith('image/') || /\.(png|jpe?g|webp|heic)$/i.test(lowerName);
    const isAud = file.type.startsWith('audio/') || /\.(wav|mp3|m4a|aac|flac|ogg)$/i.test(lowerName);

    if (!isImg && !isAud) {
      alert('Only images (PNG, JPG, WEBP) and audio files (WAV, MP3) are supported.');
      return;
    }

    setStagedFile(file);
    setStagedFileType(isImg ? 'image' : 'audio');
    try {
      setStagedPreviewUrl(URL.createObjectURL(file));
    } catch {
      setStagedPreviewUrl(null);
    }
  };

  const handleRemoveStagedFile = () => {
    setStagedFile(null);
    setStagedFileType(null);
    if (stagedPreviewUrl) {
      try {
        URL.revokeObjectURL(stagedPreviewUrl);
      } catch {}
    }
    setStagedPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setNewMessage(val);
    try {
      if (wsChannelRef.current && activeThread) {
        Promise.resolve(
          wsChannelRef.current.send({
            type: 'broadcast',
            event: 'typing',
            payload: {
              producerId: currentUserIdRef.current,
              targetProducerId: activeThread.counterpartId,
              isTyping: val.trim().length > 0
            }
          })
        ).catch(() => {});
      }
    } catch {}
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const uid = currentUserId || currentUserIdRef.current;
    if ((!newMessage.trim() && !stagedFile) || !uid || !activeThread || sending) return;

    const messageText = newMessage.trim();

    // Contact audit check only for external artist messages (allowed when messaging official admin)
    if (!activeThread.isAdmin) {
      const hasPhoneOrEmail = /(\+?\d{10,14}|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/.test(
        messageText
      );
      if (hasPhoneOrEmail) {
        alert(
          'Caution Studio Contact Protection: External phone numbers and emails are masked. Please coordinate stems and licensing directly inside Caution Studio.'
        );
        return;
      }
    }

    setSending(true);

    try {
      let mediaUrl: string | undefined;
      let mediaKey: string | undefined;
      let mediaType: 'image' | 'audio' | undefined;
      let mediaName: string | undefined;
      let mediaSize: number | undefined;

      // 1. Upload media to R2 if attached
      if (stagedFile) {
        setUploadingMedia(true);
        const formData = new FormData();
        formData.append('file', stagedFile);

        const uploadRes = await fetch('/api/chat/upload', {
          method: 'POST',
          body: formData
        });

        const uploadData = await uploadRes.json();
        if (!uploadRes.ok || !uploadData.media_url) {
          throw new Error(uploadData.error || 'Failed to upload media to R2');
        }

        mediaUrl = uploadData.media_url;
        mediaKey = uploadData.media_key;
        mediaType = uploadData.media_type;
        mediaName = uploadData.media_name;
        mediaSize = uploadData.media_size;
      }

      const targetRecipientId = activeThread.isAdmin
        ? primaryAdminIdRef.current
        : activeThread.counterpartId;

      // 2. Create optimistic message payload
      const optimisticMsg: ChatMessage = {
        id: `temp_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        sender_id: uid,
        recipient_id: targetRecipientId,
        content: messageText,
        media_url: mediaUrl,
        media_key: mediaKey,
        media_type: mediaType,
        media_name: mediaName,
        media_size: mediaSize,
        created_at: new Date().toISOString()
      };

      appendMessage(optimisticMsg);

      // Broadcast via WebSocket
      try {
        if (wsChannelRef.current) {
          Promise.resolve(
            wsChannelRef.current.send({
              type: 'broadcast',
              event: 'chat_message',
              payload: optimisticMsg
            })
          ).catch(() => {});
          Promise.resolve(
            wsChannelRef.current.send({
              type: 'broadcast',
              event: 'typing',
              payload: { producerId: uid, targetProducerId: targetRecipientId, isTyping: false }
            })
          ).catch(() => {});
        }
      } catch {}

      // Reset input immediately
      setNewMessage('');
      handleRemoveStagedFile();

      // 3. Persist in chats table via server API (service role) with client fallback
      const token = await resolveCreatorAuthToken();
      const postHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) postHeaders['Authorization'] = `Bearer ${token}`;

      const postRes = await fetch('/api/chat', {
        method: 'POST',
        headers: postHeaders,
        credentials: 'include',
        body: JSON.stringify({
          recipientId: targetRecipientId,
          content: messageText,
          mediaUrl,
          mediaKey,
          mediaType,
          mediaName,
          mediaSize,
          isAdminRecipient: Boolean(activeThread.isAdmin)
        })
      });

      if (!postRes.ok) {
        const { error: insertErr } = await supabase.from('chats').insert({
          sender_id: uid,
          recipient_id: targetRecipientId,
          content: messageText || null,
          media_url: mediaUrl || null,
          media_key: mediaKey || null,
          media_type: mediaType || null,
          media_name: mediaName || null,
          media_size: mediaSize || null,
          is_encrypted: !activeThread.isAdmin,
          has_contact_info: false
        });

        if (insertErr) {
          const errJson = await postRes.json().catch(() => ({}));
          throw new Error(errJson?.error || insertErr.message);
        }
      }

      await fetchChats(true);
    } catch (err: any) {
      console.error('Error sending message:', err);
      alert(err?.message || 'Failed to send message');
    } finally {
      setSending(false);
      setUploadingMedia(false);
    }
  };

  // Audio Playback
  const handleToggleAudio = (url: string) => {
    try {
      if (playingAudioUrl === url) {
        if (audioPlayerRef.current?.paused) {
          audioPlayerRef.current.play().catch((err) => console.warn('Audio play error:', err));
        } else {
          audioPlayerRef.current?.pause();
          setPlayingAudioUrl(null);
        }
      } else {
        setPlayingAudioUrl(url);
        if (audioPlayerRef.current) {
          audioPlayerRef.current.src = url;
          audioPlayerRef.current.play().catch((err) => {
            console.warn('Audio play error:', err);
            setPlayingAudioUrl(null);
          });
        }
      }
    } catch (err) {
      console.warn('Audio toggle error:', err);
      setPlayingAudioUrl(null);
    }
  };

  return (
    <CreatorShell>
      {/* Hidden audio element for chat audio playback */}
      <audio
        ref={audioPlayerRef}
        onTimeUpdate={() => {
          if (audioPlayerRef.current) {
            setAudioCurrentTime(audioPlayerRef.current.currentTime || 0);
            setAudioDuration(audioPlayerRef.current.duration || 0);
          }
        }}
        onEnded={() => setPlayingAudioUrl(null)}
        onError={() => setPlayingAudioUrl(null)}
      />

      {/* Header (compact on mobile so chat fills the screen cleanly) */}
      <div className="hidden sm:flex flex-row items-center justify-between gap-4 pb-3 border-b border-zinc-800">
        <div>
          <h1 className="text-xl lg:text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            Producer Studio Chat &amp; Admin Messages
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Direct real-time messaging with Caution Studio Admin, licensed artists, and recording vocalists
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="px-2.5 py-1 rounded-full bg-[#e53935]/10 border border-[#e53935]/20 text-[#e53935] text-xs font-semibold flex items-center gap-1.5">
            <Lock className="h-3 w-3" />
            <span>R2 Media &amp; Cloud Audio Active</span>
          </span>
        </div>
      </div>

      {/* Contact Protection Banner (desktop/tablet) */}
      <div className="hidden sm:flex p-3 rounded-lg border border-zinc-800 bg-zinc-900/60 items-center gap-3">
        <ShieldCheck className="h-4 w-4 text-[#e53935] shrink-0" />
        <span className="text-xs text-zinc-400 leading-snug">
          Need help with stems verification, exclusive buyouts, or catalog inquiries? Message the{' '}
          <strong>Caution Studio Executive Admin</strong> directly anytime.
        </span>
      </div>

      {/* Chat Container */}
      {loading ? (
        <div className="w-full max-w-full rounded-xl border border-zinc-800 bg-zinc-900/50 h-[calc(100dvh-96px)] sm:h-[560px] flex items-center justify-center">
          <Loader2 className="h-6 w-6 text-[#e53935] animate-spin" />
        </div>
      ) : (
        <div className="w-full max-w-full rounded-xl border border-zinc-800 bg-[#0A0D14] h-[calc(100dvh-96px)] sm:h-[calc(100vh-230px)] min-h-[360px] sm:min-h-[480px] flex overflow-hidden shadow-2xl">
          {/* Thread Sidebar (Hidden on mobile when viewing an active chat) */}
          <div
            className={`${
              mobileShowChat && activeThread ? 'hidden md:flex' : 'flex'
            } w-full md:w-80 min-w-0 shrink-0 border-r border-zinc-800 flex-col bg-[#07090D] min-h-0 overflow-hidden`}
          >
            <div className="p-3.5 border-b border-zinc-800 space-y-2.5 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-400 uppercase tracking-wider flex items-center gap-2">
                  <MessageSquare className="h-3.5 w-3.5 text-[#e53935]" />
                  <span>Messages ({threads.length})</span>
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void fetchChats(true)}
                    title="Refresh messages"
                    className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenUsersModal}
                    title="Browse Users & Start New Chat"
                    className="px-2 py-1 rounded-lg bg-[#e53935]/15 hover:bg-[#e53935]/25 border border-[#e53935]/30 text-[#e53935] text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>Users</span>
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={threadSearch}
                  onChange={(e) => setThreadSearch(e.target.value)}
                  placeholder="Search messages or users..."
                  className="w-full pl-8 pr-3 py-1.5 text-base sm:text-xs bg-[#121620] border border-zinc-800 rounded-lg text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#e53935]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-zinc-900">
              {filteredThreads.length === 0 ? (
                <div className="p-6 text-center space-y-3">
                  <p className="text-xs text-zinc-500">No conversations found.</p>
                  <button
                    type="button"
                    onClick={handleOpenUsersModal}
                    className="px-3 py-2 rounded-lg bg-[#e53935] hover:bg-[#d32f2f] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>Browse Users &amp; Admin</span>
                  </button>
                </div>
              ) : (
                filteredThreads.map((t) => {
                const isActive = activeThread?.counterpartId === t.counterpartId;
                return (
                  <button
                    key={t.counterpartId}
                    type="button"
                    onClick={() => {
                      setActiveCounterpartId(t.counterpartId);
                      setMobileShowChat(true);
                    }}
                    className={`w-full p-3.5 text-left transition-colors flex items-start gap-3 cursor-pointer ${
                      isActive
                        ? 'bg-[#151D2A] md:border-l-2 md:border-[#e53935]'
                        : 'hover:bg-zinc-900/60'
                    }`}
                  >
                    {/* Avatar */}
                    <div className="relative flex-shrink-0">
                      {t.isAdmin ? (
                        <div className="h-10 w-10 rounded-full bg-gradient-to-br from-[#e53935] to-[#b71c1c] flex items-center justify-center text-white font-black text-sm shadow-md">
                          CS
                        </div>
                      ) : t.avatar ? (
                        <img
                          src={t.avatar}
                          alt={t.artistName}
                          className="h-10 w-10 rounded-full object-cover border border-zinc-700"
                        />
                      ) : (
                        <div className="h-10 w-10 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-xs font-bold text-[#e53935]">
                          {safeText(t.artistName, 'A').substring(0, 2).toUpperCase()}
                        </div>
                      )}
                      <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-[#07090D]" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <span className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                          <span className="truncate">{t.artistName}</span>
                          {t.roleLabel && !t.isAdmin && (
                            <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-[9px] text-zinc-300 font-semibold shrink-0">
                              {t.roleLabel}
                            </span>
                          )}
                        </span>
                        <span className="text-[10px] text-zinc-500 font-mono flex-shrink-0">{t.time}</span>
                      </div>
                      <span className="text-[10px] text-[#e53935] font-mono block truncate">
                        {t.project}
                      </span>
                      <p className="text-xs text-zinc-400 truncate mt-1">
                        {t.lastMessage}
                      </p>
                    </div>
                  </button>
                );
              })
              )}
            </div>
          </div>

          {/* Message View Area (Full width on mobile when chat is active) */}
          {activeThread ? (
            <div
              className={`${
                mobileShowChat ? 'flex' : 'hidden md:flex'
              } flex-1 flex-col bg-[#07090D] min-w-0 min-h-0`}
            >
              {/* Active Conversation Top Bar */}
              <div className="h-14 border-b border-zinc-800 px-3 sm:px-5 flex items-center justify-between gap-2 bg-[#0B0E17] shrink-0">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileShowChat(false)}
                    className="md:hidden p-1.5 -ml-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 shrink-0 cursor-pointer"
                    aria-label="Back to messages list"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>

                  {activeThread.isAdmin ? (
                    <div className="h-9 w-9 rounded-full bg-gradient-to-br from-[#e53935] to-[#b71c1c] flex items-center justify-center text-white font-black text-xs shadow-md shrink-0">
                      CS
                    </div>
                  ) : activeThread.avatar ? (
                    <img
                      src={activeThread.avatar}
                      alt={activeThread.artistName}
                      className="h-9 w-9 rounded-full object-cover border border-zinc-700 shrink-0"
                    />
                  ) : (
                    <div className="h-9 w-9 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-xs font-bold text-[#e53935] shrink-0">
                      {safeText(activeThread.artistName, 'A').substring(0, 2).toUpperCase()}
                    </div>
                  )}

                  <div className="min-w-0">
                    <span className="text-xs sm:text-sm font-bold text-white flex items-center gap-1.5 sm:gap-2 truncate">
                      <span className="truncate">{activeThread.artistName}</span>
                      {activeThread.isAdmin && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#e53935] text-white uppercase shrink-0">
                          Official
                        </span>
                      )}
                    </span>
                    {isPeerTyping ? (
                      <span className="text-[11px] text-[#e53935] font-medium animate-pulse flex items-center gap-1">
                        <span>Typing</span>
                        <span className="flex gap-0.5">
                          <span className="h-1 w-1 bg-[#e53935] rounded-full animate-bounce [animation-delay:-0.3s]" />
                          <span className="h-1 w-1 bg-[#e53935] rounded-full animate-bounce [animation-delay:-0.15s]" />
                          <span className="h-1 w-1 bg-[#e53935] rounded-full animate-bounce" />
                        </span>
                      </span>
                    ) : (
                      <span className="text-[10px] text-zinc-400 block font-mono truncate">
                        {activeThread.artistHandle} &bull; {activeThread.project}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div
                    className={`flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono border ${
                      isConnectedWs
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isConnectedWs ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                      }`}
                    />
                    <span className="hidden sm:inline">{isConnectedWs ? 'Live' : 'Connecting'}</span>
                  </div>
                </div>
              </div>

              {/* Messages Feed */}
              <div className="flex-1 p-3.5 sm:p-5 overflow-y-auto space-y-3 sm:space-y-4">
                {activeThread.messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-zinc-500 text-xs px-4">
                    <Sparkles className="h-8 w-8 text-[#e53935]/50 mb-2" />
                    <p className="text-sm text-zinc-200 font-semibold text-center">
                      Start conversation with {activeThread.artistName}
                    </p>
                    <p className="text-zinc-400 text-xs mt-1 text-center max-w-sm leading-relaxed">
                      Send questions regarding beat stems, custom licensing, contract terms, or share audio samples directly.
                    </p>
                  </div>
                ) : (
                  activeThread.messages.map((m, idx) => {
                    const isProducer = m.sender_id === (currentUserId || currentUserIdRef.current);
                    const timeStr = safeTime(m.created_at);

                    return (
                      <div
                        key={m.id || `cmsg-${idx}`}
                        className={`flex flex-col ${isProducer ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-3.5 py-2.5 sm:p-4 shadow-md break-words ${
                            isProducer
                              ? 'bg-gradient-to-br from-[#e53935] to-[#b71c1c] text-white rounded-br-none border border-red-400/20'
                              : 'bg-[#151821] text-zinc-100 rounded-bl-none border border-zinc-800'
                          }`}
                        >
                          {/* Message Author Header */}
                          <div className="flex items-center justify-between gap-3 text-[10px] mb-1 font-medium">
                            <span className={isProducer ? 'text-red-100/90 font-semibold' : 'text-[#e53935] font-semibold'}>
                              {isProducer ? 'You (Producer)' : activeThread.artistName}
                            </span>
                            {timeStr && (
                              <span className={`font-mono ${isProducer ? 'text-red-100/75' : 'text-zinc-500'}`}>
                                {timeStr}
                              </span>
                            )}
                          </div>

                          {/* Text Content */}
                          {m.content && (
                            <p className="text-xs sm:text-sm whitespace-pre-wrap leading-relaxed break-words">
                              {m.content}
                            </p>
                          )}

                          {/* Media Attachment: Image */}
                          {m.media_type === 'image' && m.media_url && (
                            <div className="mt-2.5 rounded-lg overflow-hidden border border-black/30 bg-black/40">
                              <img
                                src={m.media_url}
                                alt={m.media_name || 'Chat image'}
                                onClick={() => setLightboxImageUrl(m.media_url || null)}
                                className="max-h-64 w-full object-cover cursor-pointer hover:opacity-95 transition-opacity"
                              />
                              <div className="p-2 bg-black/60 flex items-center justify-between text-[11px] text-zinc-300">
                                <span className="truncate max-w-[160px]">
                                  {m.media_name || 'Image Attachment'}
                                </span>
                                <a
                                  href={m.media_url}
                                  download={m.media_name || 'image.jpg'}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-white hover:underline flex items-center gap-1 font-semibold shrink-0"
                                >
                                  <Download className="h-3 w-3" /> Save
                                </a>
                              </div>
                            </div>
                          )}

                          {/* Media Attachment: Audio */}
                          {m.media_type === 'audio' && m.media_url && (
                            <div className="mt-2.5 p-3 rounded-xl bg-black/40 border border-white/10 flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => handleToggleAudio(m.media_url!)}
                                className="h-10 w-10 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 transition-transform flex-shrink-0 shadow-md cursor-pointer"
                              >
                                {playingAudioUrl === m.media_url ? (
                                  <Pause className="h-4 w-4" />
                                ) : (
                                  <Play className="h-4 w-4 fill-current ml-0.5" />
                                )}
                              </button>

                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between text-xs mb-1 gap-2">
                                  <span className="font-semibold text-white truncate max-w-[140px] sm:max-w-[160px]">
                                    {m.media_name || 'Audio Track / Voice Message'}
                                  </span>
                                  <span className="text-[10px] font-mono text-zinc-300 shrink-0">
                                    {playingAudioUrl === m.media_url
                                      ? `${Math.floor(audioCurrentTime)}s / ${Math.floor(audioDuration)}s`
                                      : m.media_size
                                      ? `${Math.round((m.media_size / 1024 / 1024) * 10) / 10} MB`
                                      : 'Audio'}
                                  </span>
                                </div>

                                <div className="h-1.5 bg-black/50 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-white transition-all"
                                    style={{
                                      width:
                                        playingAudioUrl === m.media_url && audioDuration > 0
                                          ? `${(audioCurrentTime / audioDuration) * 100}%`
                                          : '0%'
                                    }}
                                  />
                                </div>
                              </div>

                              <a
                                href={m.media_url}
                                download={m.media_name || 'audio-track.wav'}
                                className="p-2 rounded-lg bg-black/50 hover:bg-black/70 text-zinc-200 hover:text-white transition-colors shrink-0"
                                title="Download audio file"
                              >
                                <Download className="h-3.5 w-3.5" />
                              </a>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Staged File Preview Bar */}
              {stagedFile && (
                <div className="px-3.5 sm:px-5 py-2.5 bg-[#0B0E17] border-t border-zinc-800 flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-3 min-w-0">
                    {stagedFileType === 'image' && stagedPreviewUrl ? (
                      <img
                        src={stagedPreviewUrl}
                        alt="Preview"
                        className="h-10 w-10 sm:h-12 sm:w-12 rounded object-cover border border-zinc-700 shrink-0"
                      />
                    ) : (
                      <div className="h-10 w-10 sm:h-12 sm:w-12 rounded bg-zinc-800 border border-zinc-700 flex items-center justify-center text-[#e53935] shrink-0">
                        <Music className="h-5 w-5 sm:h-6 sm:w-6" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate max-w-[200px] sm:max-w-xs">
                        {stagedFile.name}
                      </p>
                      <p className="text-[10px] text-zinc-400">
                        {Math.round((stagedFile.size / 1024 / 1024) * 10) / 10} MB &bull;{' '}
                        {stagedFileType === 'image' ? 'Image attachment' : 'Audio track/voice note'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleRemoveStagedFile}
                    className="p-1.5 rounded-full hover:bg-zinc-800 text-zinc-400 hover:text-white shrink-0 cursor-pointer"
                    title="Remove attachment"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* Send Input Bar */}
              <form
                onSubmit={handleSendMessage}
                className="p-2.5 sm:p-3.5 border-t border-zinc-800 bg-[#090C12] flex items-center gap-2 shrink-0"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/heic,image/*,audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/aac,audio/x-m4a,audio/flac,audio/ogg,audio/*,.mp3,.wav,.m4a,.aac,.flac,.ogg,.jpg,.jpeg,.png,.webp"
                  onChange={handleFileSelect}
                  className="hidden"
                />

                <button
                  type="button"
                  title="Attach images, screenshots, audio stems, or voice notes"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={sending}
                  className="p-2.5 text-zinc-400 hover:text-white rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <Paperclip className="h-4 w-4" />
                </button>

                <input
                  type="text"
                  value={newMessage}
                  onChange={handleInputChange}
                  placeholder={`Message ${activeThread.isAdmin ? 'Admin' : activeThread.artistName}...`}
                  disabled={sending}
                  className="flex-1 min-w-0 bg-[#121620] border border-zinc-800 rounded-xl py-2.5 px-3 sm:px-4 text-base sm:text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#e53935]"
                />

                <button
                  type="submit"
                  disabled={(!newMessage.trim() && !stagedFile) || sending}
                  className="px-3.5 sm:px-4 py-2.5 rounded-xl bg-[#e53935] hover:bg-[#d32f2f] text-white font-bold text-xs sm:text-sm transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 sm:gap-2 shadow-md shrink-0"
                >
                  {sending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span className="hidden sm:inline">{uploadingMedia ? 'Uploading...' : 'Sending...'}</span>
                    </>
                  ) : (
                    <>
                      <span className="hidden sm:inline">Send</span>
                      <Send className="h-3.5 w-3.5 stroke-[2.5]" />
                    </>
                  )}
                </button>
              </form>
            </div>
          ) : (
            <div className="hidden md:flex flex-1 flex-col items-center justify-center bg-[#07090D] p-6 text-center">
              <MessageSquare className="h-10 w-10 text-zinc-700 mb-3" />
              <p className="text-sm font-semibold text-zinc-200">Select or start a conversation</p>
              <p className="text-xs text-zinc-500 mt-1 max-w-xs">
                Message Caution Studio Executive Admin, artists, or fellow producers directly.
              </p>
              <button
                type="button"
                onClick={handleOpenUsersModal}
                className="mt-4 px-4 py-2 rounded-xl bg-[#e53935] hover:bg-[#d32f2f] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Users className="h-3.5 w-3.5" />
                <span>Browse Users &amp; Start Chat</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Users Directory / New Chat Modal */}
      {isUsersModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0C0F17] border border-zinc-800 rounded-2xl w-full max-w-md p-5 sm:p-6 shadow-2xl flex flex-col max-h-[80vh]">
            <div className="flex items-center justify-between pb-3.5 border-b border-zinc-800 mb-3.5">
              <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                <Users className="h-4 w-4 text-[#e53935]" />
                <span>Start Chat with Users</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsUsersModalOpen(false)}
                className="p-1 rounded-md text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="relative mb-3.5">
              <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search users by name, @handle, or role..."
                className="w-full pl-9 pr-3 py-2 text-base sm:text-xs bg-zinc-900 border border-zinc-800 rounded-lg text-white placeholder-zinc-500 focus:outline-none focus:border-[#e53935]"
              />
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-zinc-900 pr-1">
              {loadingUsers ? (
                <div className="p-8 text-center text-zinc-500 text-xs flex flex-col items-center gap-2">
                  <Loader2 className="h-5 w-5 animate-spin text-[#e53935]" />
                  <span>Loading users...</span>
                </div>
              ) : directoryUsers.length === 0 ? (
                <p className="p-6 text-center text-zinc-500 text-xs">No users available right now.</p>
              ) : (
                directoryUsers
                  .filter((u) => {
                    const q = safeText(userSearch).toLowerCase();
                    if (!q) return true;
                    return (
                      safeText(u.display_name).toLowerCase().includes(q) ||
                      safeText(u.handle).toLowerCase().includes(q) ||
                      safeText(u.role).toLowerCase().includes(q)
                    );
                  })
                  .map((u) => {
                    const label = safeText(u.display_name || u.handle, 'User');
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => handleStartChatWithUser(u)}
                        className="w-full text-left py-2.5 px-3 rounded-lg hover:bg-zinc-900/80 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {u.isAdmin ? (
                            <div className="h-8 w-8 rounded-full bg-gradient-to-br from-[#e53935] to-[#b71c1c] flex items-center justify-center text-white text-xs font-black shrink-0">
                              CS
                            </div>
                          ) : u.avatar_url ? (
                            <img
                              src={u.avatar_url}
                              alt={label}
                              className="h-8 w-8 rounded-full object-cover border border-zinc-700 shrink-0"
                            />
                          ) : (
                            <div className="h-8 w-8 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-white text-xs font-bold shrink-0">
                              {label.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="text-xs font-semibold text-white truncate">{label}</p>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 ${
                                  u.isAdmin
                                    ? 'bg-[#e53935] text-white'
                                    : u.role === 'Producer'
                                    ? 'bg-amber-500/20 text-amber-300'
                                    : 'bg-emerald-500/15 text-emerald-300'
                                }`}
                              >
                                {u.role}
                              </span>
                            </div>
                            <p className="text-[10px] text-zinc-400 font-mono truncate">{u.handle}</p>
                          </div>
                        </div>

                        <span className="text-[10px] text-[#e53935] font-bold shrink-0">Message &rarr;</span>
                      </button>
                    );
                  })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Lightbox for Image Preview */}
      {lightboxImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxImageUrl(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh]">
            <button
              type="button"
              onClick={() => setLightboxImageUrl(null)}
              className="absolute -top-10 right-0 p-2 text-white hover:text-zinc-300 cursor-pointer"
            >
              <X className="h-6 w-6" />
            </button>
            <img
              src={lightboxImageUrl}
              alt="Expanded preview"
              className="max-h-[85vh] max-w-full rounded-lg object-contain border border-zinc-800 shadow-2xl"
            />
          </div>
        </div>
      )}
    </CreatorShell>
  );
}
