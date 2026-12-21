import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import {
  ArrowLeft,
  FileText,
  Image as ImageIcon,
  Paperclip,
  Send,
  Video,
} from 'lucide-react';
import {
  api,
  attachmentFileUrl,
  getApiAccessToken,
  getApiBaseUrl,
  uploadChatFile,
  type ChatConversation,
  type ChatMessage,
} from '../../lib/apiClient.js';
import { formatDateInTimezone } from '../../lib/format.js';
import { useAuth } from '../../auth/AuthContext.js';

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function dayLabel(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function AttachmentView({ msg }: { msg: ChatMessage }) {
  const url = msg.attachmentUrl ? attachmentFileUrl(msg.attachmentUrl) : '';
  if (msg.attachmentType === 'image' && url) {
    return (
      <a href={url} target="_blank" rel="noreferrer">
        <img
          src={url}
          alt={msg.attachmentName ?? 'attachment'}
          className="max-h-64 rounded-lg object-cover"
        />
      </a>
    );
  }
  if (msg.attachmentType === 'video' && url) {
    return (
      <video controls className="max-h-64 rounded-lg" src={url}>
        Your browser does not support video.
      </video>
    );
  }
  if (url) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="flex items-center gap-2 rounded-lg bg-black/10 px-3 py-2 text-sm font-medium underline"
      >
        <FileText className="h-4 w-4" />
        {msg.attachmentName ?? 'Download file'}
      </a>
    );
  }
  return null;
}

export function MessagesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [uploading, setUploading] = useState(false);
  const [mobilePane, setMobilePane] = useState<'list' | 'chat'>('list');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<Socket | null>(null);

  const conversationsQuery = useQuery({
    queryKey: ['chat-conversations'],
    queryFn: () => api.listChatConversations().then((r) => r.data),
    refetchInterval: 15000,
  });
  const contactsQuery = useQuery({
    queryKey: ['chat-contacts'],
    queryFn: () => api.listChatContacts().then((r) => r.data),
  });

  const activeConv = (conversationsQuery.data ?? []).find((c) => c.id === activeId) ?? null;

  const messagesQuery = useQuery({
    queryKey: ['chat-messages', activeId],
    queryFn: () =>
      activeId ? api.listChatMessages(activeId).then((r) => r.data) : Promise.resolve([]),
    enabled: Boolean(activeId),
  });
  const messages = messagesQuery.data ?? [];

  // Socket.io realtime
  useEffect(() => {
    const token = getApiAccessToken();
    if (!token) return;
    const socket = io(getApiBaseUrl(), {
      auth: { token },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('chat:message', (msg: ChatMessage) => {
      if (msg.conversationId === activeId) {
        queryClient.setQueryData<ChatMessage[]>(['chat-messages', activeId], (old) => {
          if (!old) return [msg];
          if (old.some((m) => m.id === msg.id)) return old;
          return [...old, msg];
        });
      }
      void queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
    });
    socket.on('chat:updated', () => {
      void queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
      void queryClient.invalidateQueries({ queryKey: ['chat-messages', activeId] });
    });
    socket.on('connect', () => {
      if (activeId) socket.emit('chat:join', { conversationId: activeId });
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  useEffect(() => {
    if (activeId) socketRef.current?.emit('chat:join', { conversationId: activeId });
  }, [activeId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeId]);

  const sendMut = useMutation({
    mutationFn: (input: {
      body?: string;
      attachmentUrl?: string;
      attachmentType?: 'image' | 'video' | 'file';
      attachmentName?: string;
    }) => api.sendChatMessage(activeId!, input),
    onSuccess: () => {
      setDraft('');
      void queryClient.invalidateQueries({ queryKey: ['chat-messages', activeId] });
      void queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
    },
  });

  const openMut = useMutation({
    mutationFn: (userId: string) => api.openChatConversation(userId),
    onSuccess: async (res) => {
      setActiveId(res.data.id);
      setMobilePane('chat');
      await queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
    },
  });

  const contacts = contactsQuery.data ?? [];
  const convPartnerIds = useMemo(
    () => new Set((conversationsQuery.data ?? []).map((c) => c.partner.id)),
    [conversationsQuery.data]
  );
  const newContacts = contacts.filter((c) => !convPartnerIds.has(c.id));

  const handleSend = () => {
    const body = draft.trim();
    if (!body || !activeId || sendMut.isPending) return;
    sendMut.mutate({ body });
  };

  const handleFile = async (file: File) => {
    if (!activeId) return;
    setUploading(true);
    try {
      const up = await uploadChatFile(file);
      sendMut.mutate({
        attachmentUrl: up.url,
        attachmentType: up.type,
        attachmentName: up.name,
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const renderConversationRow = (conv: ChatConversation) => (
    <button
      key={conv.id}
      onClick={() => {
        setActiveId(conv.id);
        setMobilePane('chat');
      }}
      className={`flex w-full items-center gap-3 border-b border-stone-100 px-4 py-3 text-left hover:bg-stone-50 ${
        activeId === conv.id ? 'bg-emerald-50' : ''
      }`}
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-800">
        {conv.partner.fullName.slice(0, 1).toUpperCase()}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-sm font-semibold text-ink">{conv.partner.fullName}</p>
          {conv.lastMessage && (
            <span className="shrink-0 text-[11px] text-ink-muted">
              {timeLabel(conv.lastMessage.createdAt)}
            </span>
          )}
        </div>
        <p className="truncate text-xs text-ink-muted">
          {conv.partner.farmhouses.join(', ') || conv.partner.fullName}
        </p>
        {conv.lastMessage && (
          <p className="truncate text-xs text-ink-muted">{conv.lastMessage.preview}</p>
        )}
      </div>
    </button>
  );

  return (
    <div className="flex h-[calc(100vh-8rem)] overflow-hidden rounded-xl border border-stone-200 bg-white">
      {/* Conversation list */}
      <div
        className={`${mobilePane === 'chat' ? 'hidden md:flex' : 'flex'} w-full flex-col border-r border-stone-200 md:w-80`}
      >
        <div className="border-b border-stone-200 px-4 py-3">
          <h1 className="font-serif text-lg font-bold text-ink">Messages</h1>
          <p className="text-xs text-ink-muted">Chat with Roamio support / super admin</p>
        </div>
        <div className="flex-1 overflow-y-auto">
          {(conversationsQuery.data ?? []).map(renderConversationRow)}
          {conversationsQuery.isLoading && (
            <p className="px-4 py-6 text-center text-sm text-ink-muted">Loading…</p>
          )}
          {(conversationsQuery.data ?? []).length === 0 && !conversationsQuery.isLoading && (
            <p className="px-4 py-6 text-center text-sm text-ink-muted">
              No conversations yet — start one below.
            </p>
          )}
        </div>
        {newContacts.length > 0 && (
          <div className="border-t border-stone-200">
            <p className="px-4 pb-1 pt-3 text-[11px] font-bold uppercase tracking-wide text-ink-muted">
              New chat
            </p>
            <div className="max-h-48 overflow-y-auto">
              {newContacts.map((c) => (
                <button
                  key={c.id}
                  disabled={openMut.isPending}
                  onClick={() => openMut.mutate(c.id)}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-stone-50 disabled:opacity-50"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-stone-200 text-xs font-bold text-stone-600">
                    {c.fullName.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{c.fullName}</p>
                    <p className="truncate text-xs text-ink-muted">
                      {c.farmhouses.join(', ') || c.email || ''}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Chat pane */}
      <div
        className={`${mobilePane === 'list' ? 'hidden md:flex' : 'flex'} min-w-0 flex-1 flex-col`}
      >
        {!activeConv ? (
          <div className="flex flex-1 items-center justify-center text-sm text-ink-muted">
            Select a conversation to start chatting
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 border-b border-stone-200 px-4 py-3">
              <button
                className="md:hidden"
                onClick={() => setMobilePane('list')}
                aria-label="Back"
              >
                <ArrowLeft className="h-5 w-5 text-ink" />
              </button>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-600 text-sm font-bold text-white">
                {activeConv.partner.fullName.slice(0, 1).toUpperCase()}
              </div>
              <div>
                <p className="text-sm font-bold text-ink">{activeConv.partner.fullName}</p>
                <p className="text-xs text-ink-muted">
                  {activeConv.partner.farmhouses.join(', ') || 'Roamio Team'}
                </p>
              </div>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto bg-stone-50 px-4 py-4">
              {messages.map((m, i) => {
                const mine = m.senderId === user?.id;
                const showDay =
                  i === 0 ||
                  dayLabel(messages[i - 1]!.createdAt) !== dayLabel(m.createdAt);
                return (
                  <div key={m.id}>
                    {showDay && (
                      <p className="mb-2 text-center text-[11px] font-semibold text-ink-muted">
                        {dayLabel(m.createdAt)}
                      </p>
                    )}
                    <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                          mine
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white text-ink'
                        }`}
                      >
                        {!mine && (
                          <p className="mb-0.5 text-[11px] font-bold text-emerald-700">
                            {m.senderName}
                          </p>
                        )}
                        {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
                        {m.attachmentUrl && (
                          <div className={m.body ? 'mt-2' : ''}>
                            <AttachmentView msg={m} />
                          </div>
                        )}
                        <p
                          className={`mt-1 text-right text-[10px] ${
                            mine ? 'text-emerald-100' : 'text-ink-muted'
                          }`}
                        >
                          {timeLabel(m.createdAt)}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>

            <div className="flex items-end gap-2 border-t border-stone-200 bg-white p-3">
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv,.zip"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFile(f);
                }}
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading || sendMut.isPending}
                className="rounded-lg p-2.5 text-stone-500 hover:bg-stone-100 disabled:opacity-40"
                title="Send photo, video or document"
              >
                {uploading ? (
                  <span className="text-xs font-semibold">…</span>
                ) : (
                  <Paperclip className="h-5 w-5" />
                )}
              </button>
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="Type a message…"
                rows={1}
                className="max-h-32 flex-1 resize-none rounded-xl border border-stone-200 px-4 py-2.5 text-sm outline-none focus:border-emerald-500"
              />
              <button
                onClick={handleSend}
                disabled={!draft.trim() || sendMut.isPending}
                className="rounded-xl bg-emerald-600 p-2.5 text-white hover:bg-emerald-700 disabled:opacity-40"
              >
                <Send className="h-5 w-5" />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
