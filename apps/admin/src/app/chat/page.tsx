'use client';

import React, { useState, useEffect, useRef } from 'react';
import { AdminShell } from '../../components/AdminShell';
import { supabase, getAdminAuthHeader } from '../../lib/supabaseClient';
import {
  MessageSquare,
  Search,
  Send,
  Paperclip,
  Music,
  Play,
  Pause,
  Download,
  X,
  Loader2,
  Sparkles,
  Plus,
  RefreshCw,
  ArrowLeft
} from 'lucide-react';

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
  read_at?: string | null;
}

interface ProducerThread {
  producerId: string;
  displayName: string;
  handle: string;
  avatarUrl: string;
  email?: string;
  beatsCount?: number;
  latestBeat?: string;
  lastMessage: string;
  lastMessageTime: string;
  unreadCount: number;
  messages: ChatMessage[];
}

const DEFAULT_ADMIN_ID = 'c855e1b8-b34c-4b1d-986b-373e70ec423f';

function safeText(val: unknown, fallback = ''): string {
  if (typeof val === 'string') return val;
  if (val === null || val === undefined) return fallback;
  return String(val);
}

function safeInitial(val: unknown, fallback = 'P'): string {
  const clean = safeText(val).trim();
  return clean ? clean.charAt(0).toUpperCase() : fallback;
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

function extractProducerNameFromContent(content: unknown): string | null {
  const str = safeText(content);
  if (!str) return null;
  const match = str.match(/CONGRATULATIONS\s+([A-Za-z0-9\s._'-]+?)[!]/i);
  if (match && match[1]) {
    const cleaned = match[1].trim();
    if (cleaned && cleaned.toLowerCase() !== 'producer') {
      return cleaned;
    }
  }
  return null;
}

export default function AdminProducerChatPage() {
  const [loading, setLoading] = useState(true);
  const [adminUserId, setAdminUserId] = useState<string | null>(null);
  const adminUserIdRef = useRef<string | null>(null);
  const [threads, setThreads] = useState<ProducerThread[]>([]);
  const [activeProducerId, setActiveProducerId] = useState<string | null>(null);
  const activeProducerIdRef = useRef<string | null>(null);
  const [mobileShowThread, setMobileShowThread] = useState(false);

  useEffect(() => {
    activeProducerIdRef.current = activeProducerId;
  }, [activeProducerId]);

  useEffect(() => {
    if (adminUserId) adminUserIdRef.current = adminUserId;
  }, [adminUserId]);

  const [search, setSearch] = useState('');
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);

  // Staged Media Attachment for current message
  const [stagedFile, setStagedFile] = useState<File | null>(null);
  const [stagedPreviewUrl, setStagedPreviewUrl] = useState<string | null>(null);
  const [stagedFileType, setStagedFileType] = useState<'image' | 'audio' | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Audio Playback in Chat
  const [playingAudioUrl, setPlayingAudioUrl] = useState<string | null>(null);
  const [audioCurrentTime, setAudioCurrentTime] = useState<number>(0);
  const [audioDuration, setAudioDuration] = useState<number>(0);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  // WebSocket Realtime & Typing State
  const [isPeerTyping, setIsPeerTyping] = useState(false);
  const [isConnectedWs, setIsConnectedWs] = useState(false);
  const wsChannelRef = useRef<any>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Lightbox for image preview
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);

  // New Chat Modal state
  const [isNewChatOpen, setIsNewChatOpen] = useState(false);
  const [allProducers, setAllProducers] = useState<any[]>([]);
  const [loadingProducers, setLoadingProducers] = useState(false);
  const [producerSearch, setProducerSearch] = useState('');

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const scrollToBottom = () => {
    try {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    } catch {}
  };

  // Fetch admin session and existing chat threads from /api/chat
  const loadChats = async () => {
    try {
      const authHeaders = await getAdminAuthHeader();
      const res = await fetch('/api/chat', {
        headers: authHeaders,
        credentials: 'include',
        cache: 'no-store'
      });

      if (res.ok) {
        const data = await res.json();
        if (data.adminUserId) {
          adminUserIdRef.current = data.adminUserId;
          setAdminUserId(data.adminUserId);
        }
        if (Array.isArray(data.threads)) {
          const normalizedThreads: ProducerThread[] = data.threads
            .filter((t: any) => t && t.producerId)
            .map((t: any) => ({
              producerId: safeText(t.producerId),
              displayName: safeText(t.displayName, 'Producer'),
              handle: safeText(t.handle, '@producer'),
              avatarUrl: safeText(t.avatarUrl),
              email: safeText(t.email),
              beatsCount: typeof t.beatsCount === 'number' ? t.beatsCount : 0,
              latestBeat: safeText(t.latestBeat),
              lastMessage: safeText(t.lastMessage),
              lastMessageTime: safeText(t.lastMessageTime),
              unreadCount: typeof t.unreadCount === 'number' ? t.unreadCount : 0,
              messages: Array.isArray(t.messages) ? t.messages : []
            }));

          setThreads(normalizedThreads);
          if (normalizedThreads.length > 0) {
            setActiveProducerId((prev) => {
              if (prev && normalizedThreads.some((t) => t.producerId === prev)) {
                return prev;
              }
              return normalizedThreads[0].producerId;
            });
          }
        }
      } else {
        // Fallback to client-side supabase query if needed
        const { data: { session } } = await supabase.auth.getSession();
        const effectiveAdminId = session?.user?.id || adminUserIdRef.current || DEFAULT_ADMIN_ID;
        adminUserIdRef.current = effectiveAdminId;
        setAdminUserId(effectiveAdminId);

        const { data: chatsData } = await supabase
          .from('chats')
          .select('*')
          .order('created_at', { ascending: true });

        if (Array.isArray(chatsData) && chatsData.length > 0) {
          const participantIds = new Set<string>();
          chatsData.forEach((c: any) => {
            if (c?.sender_id) participantIds.add(c.sender_id);
            if (c?.recipient_id) participantIds.add(c.recipient_id);
          });

          const idsArr = Array.from(participantIds);
          const profileMap = new Map<string, any>();
          if (idsArr.length > 0) {
            const { data: profilesData } = await supabase
              .from('profiles')
              .select('id, display_name, handle, avatar_url, roles')
              .in('id', idsArr);

            (profilesData || []).forEach((p: any) => {
              if (p?.id) profileMap.set(p.id, p);
            });
          }

          const threadMap = new Map<string, ChatMessage[]>();
          chatsData.forEach((msg: ChatMessage) => {
            if (!msg) return;
            let counterpartId: string | null = null;
            if (msg.sender_id === msg.recipient_id) {
              counterpartId = msg.sender_id;
            } else if (msg.sender_id === effectiveAdminId) {
              counterpartId = msg.recipient_id;
            } else if (msg.recipient_id === effectiveAdminId) {
              counterpartId = msg.sender_id;
            } else {
              counterpartId = msg.sender_id === effectiveAdminId ? msg.recipient_id : msg.sender_id;
            }

            if (!counterpartId || counterpartId === effectiveAdminId) return;
            if (!threadMap.has(counterpartId)) threadMap.set(counterpartId, []);
            threadMap.get(counterpartId)!.push(msg);
          });

          const builtThreads: ProducerThread[] = [];
          threadMap.forEach((msgs, pId) => {
            const prof = profileMap.get(pId);
            let resolvedName = safeText(prof?.display_name).trim();

            if (!resolvedName || resolvedName.toLowerCase() === 'producer' || resolvedName.toLowerCase() === 'user') {
              for (const m of msgs) {
                const extracted = extractProducerNameFromContent(m.content);
                if (extracted) {
                  resolvedName = extracted;
                  break;
                }
              }
            }

            if (!resolvedName || resolvedName.toLowerCase() === 'producer') {
              const handleStr = safeText(prof?.handle).trim();
              resolvedName = handleStr || `Producer (${pId.slice(0, 5)})`;
            }

            const rawHandle = safeText(prof?.handle).trim();
            let resolvedHandle = rawHandle ? `@${rawHandle.replace(/^@/, '')}` : null;
            if (!resolvedHandle || resolvedHandle === '@creator' || resolvedHandle === '@producer') {
              if (resolvedName && resolvedName.toLowerCase() !== 'producer' && !resolvedName.startsWith('Producer (')) {
                resolvedHandle = `@${resolvedName.toLowerCase().replace(/[^a-z0-9_]/g, '')}`;
              } else {
                resolvedHandle = '@producer';
              }
            }

            const lastMsg = msgs[msgs.length - 1];
            const timeStr = safeTime(lastMsg?.created_at);

            let previewText = safeText(lastMsg?.content);
            if (lastMsg?.media_type === 'image') previewText = '📷 [Image attachment]';
            else if (lastMsg?.media_type === 'audio') previewText = '🎵 [Audio message]';

            builtThreads.push({
              producerId: pId,
              displayName: resolvedName,
              handle: resolvedHandle,
              avatarUrl: safeText(prof?.avatar_url),
              lastMessage: previewText,
              lastMessageTime: timeStr,
              unreadCount: 0,
              messages: msgs
            });
          });
          setThreads(builtThreads);
          if (builtThreads.length > 0) {
            setActiveProducerId((prev) => prev || builtThreads[0].producerId);
          }
        }
      }
    } catch (err) {
      console.error('Error loading admin chats:', err);
    } finally {
      setLoading(false);
    }
  };

  // Realtime instant message appender (safe, pure state updater)
  const appendMessage = (newMsg: ChatMessage) => {
    if (!newMsg) return;
    const currentAdminId = adminUserIdRef.current || DEFAULT_ADMIN_ID;
    const counterpartId =
      newMsg.sender_id === newMsg.recipient_id
        ? newMsg.sender_id
        : newMsg.sender_id === currentAdminId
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
        if (t.producerId === counterpartId) {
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
            lastMessageTime: timeStr,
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
        const msgsA = Array.isArray(a.messages) ? a.messages : [];
        const msgsB = Array.isArray(b.messages) ? b.messages : [];
        const timeA = msgsA.length > 0 ? new Date(msgsA[msgsA.length - 1].created_at || 0).getTime() || 0 : 0;
        const timeB = msgsB.length > 0 ? new Date(msgsB[msgsB.length - 1].created_at || 0).getTime() || 0 : 0;
        return timeB - timeA;
      });
    });

    if (missingThread) {
      setTimeout(() => {
        void loadChats();
      }, 50);
    }
  };

  useEffect(() => {
    void loadChats();

    let channel: any = null;
    try {
      channel = supabase.channel('caution_realtime_chat', {
        config: {
          broadcast: { self: false }
        }
      });

      wsChannelRef.current = channel;

      // 1. Direct WebSocket broadcast from peer (< 30ms latency)
      channel.on('broadcast', { event: 'chat_message' }, ({ payload }: any) => {
        if (payload) {
          appendMessage(payload);
          setIsPeerTyping(false);
        }
      });

      // 2. WebSocket typing indicator
      channel.on('broadcast', { event: 'typing' }, ({ payload }: any) => {
        const curActiveId = activeProducerIdRef.current;
        if (payload?.targetProducerId === curActiveId || payload?.producerId === curActiveId) {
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
        if (payload?.new) {
          appendMessage(payload.new as ChatMessage);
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
      console.warn('Realtime chat subscription failed:', rtErr);
    }

    // 4. Reliable periodic sync so messages always drop even if WebSocket/CDC misses an event
    const syncInterval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        void loadChats();
      }
    }, 4500);

    return () => {
      clearInterval(syncInterval);
      try {
        if (channel) {
          void supabase.removeChannel(channel);
        }
      } catch {}
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [activeProducerId, threads]);

  const activeThread = threads.find((t) => t.producerId === activeProducerId) || threads[0];

  // Fetch list of registered producers for starting a new chat
  const handleOpenNewChat = async () => {
    setIsNewChatOpen(true);
    setLoadingProducers(true);
    try {
      const authHeaders = await getAdminAuthHeader();
      const res = await fetch('/api/users', {
        headers: authHeaders,
        credentials: 'include',
        cache: 'no-store'
      });
      if (res.ok) {
        const data = await res.json();
        setAllProducers(Array.isArray(data.users) ? data.users : []);
      }
    } catch (e) {
      console.error('Error fetching producers list:', e);
    } finally {
      setLoadingProducers(false);
    }
  };

  const handleStartChatWithProducer = (producer: any) => {
    if (!producer?.id) return;
    setIsNewChatOpen(false);
    const existing = threads.find((t) => t.producerId === producer.id);
    if (existing) {
      setActiveProducerId(producer.id);
      setMobileShowThread(true);
    } else {
      const displayName = safeText(producer.display_name || producer.handle || producer.email, 'Producer');
      const rawHandle = safeText(producer.handle).replace(/^@/, '');
      const newThread: ProducerThread = {
        producerId: producer.id,
        displayName,
        handle: rawHandle ? `@${rawHandle}` : '@producer',
        avatarUrl: safeText(producer.avatar_url),
        email: safeText(producer.email),
        beatsCount: 0,
        lastMessage: 'Conversation started',
        lastMessageTime: 'Just now',
        unreadCount: 0,
        messages: []
      };
      setThreads((prev) => [newThread, ...prev]);
      setActiveProducerId(producer.id);
      setMobileShowThread(true);
    }
  };

  // Handle media selection (Image or Audio)
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const lowerName = (file.name || '').toLowerCase();
    const isImg = file.type.startsWith('image/') || /\.(png|jpe?g|webp|heic)$/i.test(lowerName);
    const isAud = file.type.startsWith('audio/') || /\.(wav|mp3|m4a|aac|flac|ogg)$/i.test(lowerName);

    if (!isImg && !isAud) {
      alert('Only image files (PNG, JPG, WEBP) and audio files (WAV, MP3) are supported.');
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
              adminId: adminUserIdRef.current || 'admin',
              targetProducerId: activeThread.producerId,
              isTyping: val.trim().length > 0
            }
          })
        ).catch(() => {});
      }
    } catch {}
  };

  // Send message with optional media (Optimistic + WebSocket Broadcast + DB persistence)
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!newMessage.trim() && !stagedFile) || sending || !activeThread) return;

    const messageText = newMessage.trim();
    const targetProducerId = activeThread.producerId;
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

        const uploadHeaders = await getAdminAuthHeader();
        const uploadRes = await fetch('/api/chat/upload', {
          method: 'POST',
          headers: uploadHeaders,
          credentials: 'include',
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

      // 2. Identify sender ID
      let senderId = adminUserIdRef.current;
      if (!senderId) {
        const { data: { user } } = await supabase.auth.getUser();
        senderId = user?.id || DEFAULT_ADMIN_ID;
        adminUserIdRef.current = senderId;
        setAdminUserId(senderId);
      }

      // 3. Create Optimistic Message Payload
      const optimisticMsg: ChatMessage = {
        id: `temp_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        sender_id: senderId,
        recipient_id: targetProducerId,
        content: messageText,
        media_url: mediaUrl,
        media_key: mediaKey,
        media_type: mediaType,
        media_name: mediaName,
        media_size: mediaSize,
        created_at: new Date().toISOString()
      };

      // Instantly append to local thread
      appendMessage(optimisticMsg);

      // Broadcast via WebSocket to producer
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
              payload: { adminId: senderId, targetProducerId, isTyping: false }
            })
          ).catch(() => {});
        }
      } catch {}

      // Clear input immediately
      setNewMessage('');
      handleRemoveStagedFile();

      // 4. Persist in database
      const authHeaders = await getAdminAuthHeader();
      const postRes = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        credentials: 'include',
        body: JSON.stringify({
          recipientId: targetProducerId,
          content: messageText,
          mediaUrl,
          mediaKey,
          mediaType,
          mediaName,
          mediaSize
        })
      });

      if (!postRes.ok) {
        await supabase.from('chats').insert({
          sender_id: senderId,
          recipient_id: targetProducerId,
          content: messageText || null,
          media_url: mediaUrl || null,
          media_key: mediaKey || null,
          media_type: mediaType || null,
          media_name: mediaName || null,
          media_size: mediaSize || null,
          is_encrypted: false,
          has_contact_info: false
        });
      }

      await loadChats();
    } catch (err: any) {
      console.error('Error sending admin message:', err);
      alert(err?.message || 'Failed to send message');
    } finally {
      setSending(false);
      setUploadingMedia(false);
    }
  };

  // Audio Playback controls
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
      console.warn('Audio playback toggle error:', err);
      setPlayingAudioUrl(null);
    }
  };

  const searchLower = safeText(search).toLowerCase();
  const filteredThreads = threads.filter((t) => {
    if (!t) return false;
    return (
      safeText(t.displayName).toLowerCase().includes(searchLower) ||
      safeText(t.handle).toLowerCase().includes(searchLower) ||
      safeText(t.email).toLowerCase().includes(searchLower) ||
      safeText(t.latestBeat).toLowerCase().includes(searchLower) ||
      safeText(t.lastMessage).toLowerCase().includes(searchLower)
    );
  });

  const activeMessages = Array.isArray(activeThread?.messages) ? activeThread.messages : [];
  const effectiveAdminId = adminUserId || adminUserIdRef.current || DEFAULT_ADMIN_ID;

  return (
    <AdminShell activePath="/chat">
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

      {/* Main Chat Layout Container */}
      <div className="h-[calc(100dvh-105px)] sm:h-[calc(100vh-120px)] min-h-[480px] flex flex-col bg-[#07090D] border border-zinc-800 rounded-xl overflow-hidden shadow-2xl">
        {/* Top Header */}
        <div className="flex items-center justify-between gap-2 px-3.5 sm:px-6 py-3 sm:py-3.5 border-b border-zinc-800 bg-[#090C12] shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="p-1.5 sm:p-2 rounded-lg bg-[#2dd4bf]/10 border border-[#2dd4bf]/20 text-[#2dd4bf] shrink-0">
              <MessageSquare className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-white flex items-center gap-2 truncate">
                <span className="truncate">Producer Chat &amp; Support</span>
                <span className="hidden sm:inline-block px-2 py-0.5 text-[10px] font-semibold rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
                  Live R2 Media
                </span>
              </h1>
              <p className="hidden sm:block text-xs text-zinc-400 truncate">
                Direct messaging with verified creators, stems delivery reviews, and studio audio feedback
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleOpenNewChat}
              className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#2dd4bf] text-[#042f2e] text-xs font-bold hover:bg-[#2dd4bf]/90 transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">New Conversation</span>
              <span className="sm:hidden">New</span>
            </button>
            <button
              type="button"
              onClick={() => void loadChats()}
              className="p-2 rounded-lg bg-zinc-800/80 text-zinc-300 hover:text-white hover:bg-zinc-700 transition-colors cursor-pointer"
              title="Refresh messages"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Content Columns: Left (Threads) + Right (Active Thread) */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Column: Producers Threads List */}
          <div
            className={`${
              mobileShowThread && activeThread ? 'hidden md:flex' : 'flex'
            } w-full md:w-80 shrink-0 border-r border-zinc-800 bg-[#0A0D14] flex-col min-h-0`}
          >
            {/* Search Input */}
            <div className="p-3 border-b border-zinc-800/80 shrink-0">
              <div className="relative">
                <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search producers or messages..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-zinc-900 border border-zinc-800 rounded-lg text-white placeholder-zinc-500 focus:outline-none focus:border-[#2dd4bf]"
                />
              </div>
            </div>

            {/* Threads List */}
            <div className="flex-1 overflow-y-auto divide-y divide-zinc-900">
              {loading ? (
                <div className="p-8 text-center text-zinc-500 text-xs flex flex-col items-center justify-center gap-2">
                  <Loader2 className="h-5 w-5 animate-spin text-[#2dd4bf]" />
                  <span>Loading conversations...</span>
                </div>
              ) : filteredThreads.length === 0 ? (
                <div className="p-8 text-center text-zinc-500 text-xs">
                  <p>No producer chats found</p>
                  <button
                    type="button"
                    onClick={handleOpenNewChat}
                    className="mt-3 text-[#2dd4bf] hover:underline inline-flex items-center gap-1 text-xs cursor-pointer"
                  >
                    <Plus className="h-3 w-3" /> Start a chat with a producer
                  </button>
                </div>
              ) : (
                filteredThreads.map((thread) => {
                  const isActive = activeThread?.producerId === thread.producerId;
                  return (
                    <button
                      key={thread.producerId}
                      type="button"
                      onClick={() => {
                        setActiveProducerId(thread.producerId);
                        setMobileShowThread(true);
                      }}
                      className={`w-full text-left p-3.5 transition-colors flex items-start gap-3 cursor-pointer ${
                        isActive ? 'bg-[#151D2A] md:border-l-2 md:border-[#2dd4bf]' : 'hover:bg-zinc-900/60'
                      }`}
                    >
                      {/* Avatar */}
                      <div className="relative flex-shrink-0">
                        {thread.avatarUrl ? (
                          <img
                            src={thread.avatarUrl}
                            alt={safeText(thread.displayName, 'Producer')}
                            className="h-10 w-10 rounded-full object-cover border border-zinc-700"
                          />
                        ) : (
                          <div className="h-10 w-10 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-zinc-400 font-bold text-sm">
                            {safeInitial(thread.displayName)}
                          </div>
                        )}
                        <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-[#0A0D14]" />
                      </div>

                      {/* Content */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1 mb-0.5">
                          <span className="font-bold text-xs text-white truncate">
                            {safeText(thread.displayName, 'Producer')}
                          </span>
                          <span className="text-[10px] text-zinc-500 flex-shrink-0 font-mono">
                            {safeText(thread.lastMessageTime)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-zinc-400 font-mono">
                          <span className="truncate">{safeText(thread.handle, '@producer')}</span>
                          {typeof thread.beatsCount === 'number' && thread.beatsCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-[10px] text-[#2dd4bf] shrink-0 font-sans">
                              {thread.beatsCount} {thread.beatsCount === 1 ? 'beat' : 'beats'}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-400 truncate mt-1">
                          {safeText(thread.lastMessage) || 'No messages yet'}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Active Chat Thread Area */}
          <div
            className={`${
              mobileShowThread && activeThread ? 'flex' : 'hidden md:flex'
            } flex-1 flex-col bg-[#07090D] min-w-0 min-h-0`}
          >
            {activeThread ? (
              <>
                {/* Active Thread Header */}
                <div className="px-3.5 sm:px-6 py-3 border-b border-zinc-800 bg-[#0B0E17] flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => setMobileShowThread(false)}
                      className="md:hidden p-1.5 -ml-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 shrink-0 cursor-pointer"
                      aria-label="Back to conversations"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </button>

                    {activeThread.avatarUrl ? (
                      <img
                        src={activeThread.avatarUrl}
                        alt={safeText(activeThread.displayName, 'Producer')}
                        className="h-9 w-9 rounded-full object-cover border border-zinc-700 shrink-0"
                      />
                    ) : (
                      <div className="h-9 w-9 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-white font-bold text-xs shrink-0">
                        {safeInitial(activeThread.displayName)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h2 className="text-xs sm:text-sm font-bold text-white flex items-center gap-2 truncate">
                        <span className="truncate">{safeText(activeThread.displayName, 'Producer')}</span>
                        <span className="hidden sm:inline-block px-2 py-0.5 rounded text-[10px] font-semibold bg-[#2dd4bf]/10 text-[#2dd4bf] border border-[#2dd4bf]/20 shrink-0">
                          {activeThread.beatsCount
                            ? `${activeThread.beatsCount} ${activeThread.beatsCount === 1 ? 'beat' : 'beats'}`
                            : 'Producer'}
                        </span>
                      </h2>
                      {isPeerTyping ? (
                        <p className="text-xs text-[#2dd4bf] font-medium animate-pulse flex items-center gap-1">
                          <span>Typing</span>
                          <span className="flex gap-0.5">
                            <span className="h-1 w-1 bg-[#2dd4bf] rounded-full animate-bounce [animation-delay:-0.3s]" />
                            <span className="h-1 w-1 bg-[#2dd4bf] rounded-full animate-bounce [animation-delay:-0.15s]" />
                            <span className="h-1 w-1 bg-[#2dd4bf] rounded-full animate-bounce" />
                          </span>
                        </p>
                      ) : (
                        <p className="text-[11px] text-zinc-400 font-mono truncate">
                          {safeText(activeThread.handle, '@producer')}{' '}
                          {activeThread.email ? `• ${activeThread.email}` : ''}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
                    <div
                      className={`flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono border ${
                        isConnectedWs
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                          : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                      }`}
                      title={isConnectedWs ? 'WebSocket Connected' : 'Reconnecting WebSocket...'}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isConnectedWs ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                        }`}
                      />
                      <span className="hidden md:inline">{isConnectedWs ? 'WebSocket' : 'Connecting'}</span>
                    </div>

                    <a
                      href={`/tracks?search=${encodeURIComponent(
                        safeText(activeThread.displayName || activeThread.handle)
                      )}`}
                      className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white text-xs font-medium transition-colors flex items-center gap-1.5"
                      title="View producer beats catalog"
                    >
                      <Music className="h-3.5 w-3.5 text-[#2dd4bf]" />
                      <span className="hidden sm:inline">View Beats</span>
                    </a>
                  </div>
                </div>

                {/* Messages Body */}
                <div className="flex-1 p-3.5 sm:p-6 overflow-y-auto space-y-3 sm:space-y-4">
                  {activeMessages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-zinc-500 text-xs text-center px-4">
                      <Sparkles className="h-8 w-8 text-[#2dd4bf]/40 mb-2" />
                      <p className="text-sm text-zinc-300 font-medium">
                        Start conversation with {safeText(activeThread.displayName, 'Producer')}
                      </p>
                      <p className="text-zinc-500 text-xs mt-1 max-w-sm">
                        Send text messages, preview beats, or share stems and cover artwork directly.
                      </p>
                    </div>
                  ) : (
                    activeMessages.map((msg, idx) => {
                      if (!msg) return null;
                      const isAdminMsg =
                        msg.sender_id === effectiveAdminId || msg.sender_id !== activeThread.producerId;
                      const timeStr = safeTime(msg.created_at);

                      return (
                        <div
                          key={msg.id || `msg-${idx}`}
                          className={`flex flex-col ${isAdminMsg ? 'items-end' : 'items-start'}`}
                        >
                          <div
                            className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-3.5 py-2.5 sm:p-4 shadow-md break-words ${
                              isAdminMsg
                                ? 'bg-gradient-to-br from-[#124b42] to-[#0c352f] text-white rounded-br-none border border-[#2dd4bf]/30'
                                : 'bg-[#121620] text-zinc-200 rounded-bl-none border border-zinc-800'
                            }`}
                          >
                            {/* Message Author Header */}
                            <div className="flex items-center justify-between gap-3 text-[10px] mb-1 font-medium">
                              <span className={isAdminMsg ? 'text-[#2dd4bf] font-semibold' : 'text-zinc-300 font-semibold'}>
                                {isAdminMsg ? 'Executive Admin' : safeText(activeThread.displayName, 'Producer')}
                              </span>
                              {timeStr && <span className="font-mono text-zinc-400">{timeStr}</span>}
                            </div>

                            {/* Text Content */}
                            {msg.content && (
                              <p className="text-xs sm:text-sm whitespace-pre-wrap leading-relaxed break-words">
                                {msg.content}
                              </p>
                            )}

                            {/* Media Attachment: Image */}
                            {msg.media_type === 'image' && msg.media_url && (
                              <div className="mt-2.5 rounded-lg overflow-hidden border border-zinc-700/60 bg-black/40">
                                <img
                                  src={msg.media_url}
                                  alt={msg.media_name || 'Chat image'}
                                  onClick={() => setLightboxImageUrl(msg.media_url || null)}
                                  className="max-h-72 w-full object-cover cursor-pointer hover:opacity-95 transition-opacity"
                                />
                                <div className="p-2 bg-black/60 flex items-center justify-between text-[11px] text-zinc-300">
                                  <span className="truncate max-w-[180px]">
                                    {msg.media_name || 'Image Attachment'}
                                  </span>
                                  <a
                                    href={msg.media_url}
                                    download={msg.media_name || 'image.jpg'}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-[#2dd4bf] hover:underline flex items-center gap-1 font-semibold shrink-0"
                                  >
                                    <Download className="h-3 w-3" /> Save
                                  </a>
                                </div>
                              </div>
                            )}

                            {/* Media Attachment: Audio */}
                            {msg.media_type === 'audio' && msg.media_url && (
                              <div className="mt-2.5 p-3 rounded-xl bg-black/50 border border-zinc-700/60 flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => handleToggleAudio(msg.media_url!)}
                                  className="h-10 w-10 rounded-full bg-[#2dd4bf] text-[#042f2e] flex items-center justify-center hover:scale-105 transition-transform flex-shrink-0 shadow-md cursor-pointer"
                                >
                                  {playingAudioUrl === msg.media_url ? (
                                    <Pause className="h-4 w-4" />
                                  ) : (
                                    <Play className="h-4 w-4 fill-current ml-0.5" />
                                  )}
                                </button>

                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center justify-between text-xs mb-1 gap-2">
                                    <span className="font-semibold text-white truncate max-w-[160px]">
                                      {msg.media_name || 'Audio Track / Voice Message'}
                                    </span>
                                    <span className="text-[10px] font-mono text-[#2dd4bf] shrink-0">
                                      {playingAudioUrl === msg.media_url
                                        ? `${Math.floor(audioCurrentTime)}s / ${Math.floor(audioDuration)}s`
                                        : msg.media_size
                                        ? `${Math.round((msg.media_size / 1024 / 1024) * 10) / 10} MB`
                                        : 'Audio'}
                                    </span>
                                  </div>

                                  <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-[#2dd4bf] transition-all"
                                      style={{
                                        width:
                                          playingAudioUrl === msg.media_url && audioDuration > 0
                                            ? `${(audioCurrentTime / audioDuration) * 100}%`
                                            : '0%'
                                      }}
                                    />
                                  </div>
                                </div>

                                <a
                                  href={msg.media_url}
                                  download={msg.media_name || 'audio-track.wav'}
                                  className="p-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white transition-colors shrink-0"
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
                  <div className="px-4 sm:px-6 py-2.5 bg-[#0B0E17] border-t border-zinc-800 flex items-center justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                      {stagedFileType === 'image' && stagedPreviewUrl ? (
                        <img
                          src={stagedPreviewUrl}
                          alt="Preview"
                          className="h-10 w-10 sm:h-12 sm:w-12 rounded object-cover border border-zinc-700 shrink-0"
                        />
                      ) : (
                        <div className="h-10 w-10 sm:h-12 sm:w-12 rounded bg-zinc-800 border border-zinc-700 flex items-center justify-center text-[#2dd4bf] shrink-0">
                          <Music className="h-5 w-5 sm:h-6 sm:w-6" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate max-w-[200px] sm:max-w-xs">
                          {stagedFile.name}
                        </p>
                        <p className="text-[10px] text-zinc-400">
                          {Math.round((stagedFile.size / 1024 / 1024) * 10) / 10} MB &bull;{' '}
                          {stagedFileType === 'image' ? 'Image file' : 'Audio file'}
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

                {/* Bottom Input Area */}
                <form
                  onSubmit={handleSendMessage}
                  className="p-3 sm:p-4 bg-[#090C12] border-t border-zinc-800 flex items-center gap-2 sm:gap-3 shrink-0"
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
                    onClick={() => fileInputRef.current?.click()}
                    disabled={sending}
                    className="p-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white transition-colors flex items-center justify-center disabled:opacity-50 shrink-0 cursor-pointer"
                    title="Attach image or audio file"
                  >
                    <Paperclip className="h-4 w-4" />
                  </button>

                  <input
                    type="text"
                    value={newMessage}
                    onChange={handleInputChange}
                    placeholder={`Message ${safeText(activeThread.displayName, 'Producer')}...`}
                    disabled={sending}
                    className="flex-1 min-w-0 px-3 sm:px-4 py-2.5 text-xs sm:text-sm bg-[#121620] border border-zinc-800 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:border-[#2dd4bf]"
                  />

                  <button
                    type="submit"
                    disabled={(!newMessage.trim() && !stagedFile) || sending}
                    className="px-3.5 sm:px-4 py-2.5 rounded-xl bg-[#2dd4bf] text-[#042f2e] text-xs sm:text-sm font-bold hover:bg-[#2dd4bf]/90 transition-all flex items-center gap-1.5 sm:gap-2 disabled:opacity-40 disabled:cursor-not-allowed shadow-md shrink-0 cursor-pointer"
                  >
                    {sending ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span className="hidden sm:inline">{uploadingMedia ? 'Uploading...' : 'Sending...'}</span>
                      </>
                    ) : (
                      <>
                        <span className="hidden sm:inline">Send</span>
                        <Send className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                </form>
              </>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-zinc-500 text-xs p-6 text-center">
                <MessageSquare className="h-10 w-10 text-zinc-700 mb-3" />
                <p className="text-base text-zinc-300 font-semibold">Select a conversation</p>
                <p className="text-zinc-500 text-xs mt-1">Choose a producer from the left to view messages</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Lightbox Modal for Images */}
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

      {/* New Conversation Modal */}
      {isNewChatOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0C0F17] border border-zinc-800 rounded-2xl w-full max-w-md p-6 shadow-2xl flex flex-col max-h-[80vh]">
            <div className="flex items-center justify-between pb-4 border-b border-zinc-800 mb-4">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Plus className="h-4 w-4 text-[#2dd4bf]" />
                Start Chat with Producer
              </h3>
              <button
                type="button"
                onClick={() => setIsNewChatOpen(false)}
                className="p-1 rounded-md text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="relative mb-4">
              <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={producerSearch}
                onChange={(e) => setProducerSearch(e.target.value)}
                placeholder="Search by name or handle..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-zinc-900 border border-zinc-800 rounded-lg text-white placeholder-zinc-500 focus:outline-none focus:border-[#2dd4bf]"
              />
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-zinc-900 pr-1">
              {loadingProducers ? (
                <div className="p-8 text-center text-zinc-500 text-xs flex flex-col items-center gap-2">
                  <Loader2 className="h-5 w-5 animate-spin text-[#2dd4bf]" />
                  <span>Loading producers list...</span>
                </div>
              ) : allProducers.length === 0 ? (
                <p className="p-6 text-center text-zinc-500 text-xs">No producers found</p>
              ) : (
                allProducers
                  .filter((p) => {
                    if (!p) return false;
                    const q = safeText(producerSearch).toLowerCase();
                    return (
                      safeText(p.display_name).toLowerCase().includes(q) ||
                      safeText(p.handle).toLowerCase().includes(q) ||
                      safeText(p.email).toLowerCase().includes(q)
                    );
                  })
                  .map((p) => {
                    const cleanHandle = safeText(p.handle).replace(/^@/, '');
                    const label = safeText(p.display_name || p.handle || p.email, 'Producer');
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleStartChatWithProducer(p)}
                        className="w-full text-left py-2.5 px-3 rounded-lg hover:bg-zinc-900/80 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {p.avatar_url ? (
                            <img
                              src={p.avatar_url}
                              alt={label}
                              className="h-8 w-8 rounded-full object-cover border border-zinc-700 shrink-0"
                            />
                          ) : (
                            <div className="h-8 w-8 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-white text-xs font-bold shrink-0">
                              {safeInitial(label)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">{label}</p>
                            <p className="text-[10px] text-zinc-400 font-mono truncate">
                              @{cleanHandle || 'creator'} {p.email ? `• ${p.email}` : ''}
                            </p>
                          </div>
                        </div>

                        <span className="text-[10px] text-[#2dd4bf] font-bold shrink-0">Message &rarr;</span>
                      </button>
                    );
                  })
              )}
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
