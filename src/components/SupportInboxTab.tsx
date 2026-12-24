import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { MessageCircle, RefreshCw, Send } from 'lucide-react';

interface SupportConversation {
  id: string;
  userUidNumber: string;
  category: string;
  status: 'open' | 'answered' | 'closed';
  lastMessage: string;
  lastSender: 'member' | 'staff';
  createdAtMs: number;
  updatedAtMs: number;
}

interface SupportMessage {
  id: string;
  sender: 'member' | 'staff';
  body: string;
  createdAtMs: number;
}

async function responseError(response: Response): Promise<string> {
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  return data.error || `Support request failed (${response.status}).`;
}

export function SupportInboxTab({ adminToken }: { adminToken: string }) {
  const [conversations, setConversations] = useState<SupportConversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedConversation = useMemo(
    () => conversations.find((conversation) => conversation.id === selectedId) || null,
    [conversations, selectedId]
  );
  const headers = useMemo(() => ({ Authorization: `Bearer ${adminToken}` }), [adminToken]);

  const loadConversations = useCallback(async () => {
    const response = await fetch('/api/admin/support/conversations', { headers });
    if (!response.ok) throw new Error(await responseError(response));
    const data = (await response.json()) as { conversations: SupportConversation[] };
    setConversations(data.conversations);
    setSelectedId((current) =>
      current && data.conversations.some((conversation) => conversation.id === current)
        ? current
        : data.conversations[0]?.id || null
    );
  }, [headers]);

  const loadMessages = useCallback(async (conversationId: string) => {
    const response = await fetch(
      `/api/admin/support/conversations/${encodeURIComponent(conversationId)}/messages`,
      { headers }
    );
    if (!response.ok) throw new Error(await responseError(response));
    const data = (await response.json()) as { messages: SupportMessage[] };
    return data.messages;
  }, [headers]);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        await loadConversations();
        if (active) setError(null);
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'Unable to load the support inbox.');
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [loadConversations]);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    let active = true;
    const refresh = async () => {
      try {
        const nextMessages = await loadMessages(selectedId);
        if (active) {
          setMessages(nextMessages);
          setError(null);
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'Unable to load this conversation.');
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 4000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [loadMessages, selectedId]);

  const sendReply = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const message = draft.trim();
    if (!message || !selectedId || sending) return;
    setSending(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/admin/support/conversations/${encodeURIComponent(selectedId)}/messages`,
        {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ message }),
        }
      );
      if (!response.ok) throw new Error(await responseError(response));
      setDraft('');
      const [, nextMessages] = await Promise.all([loadConversations(), loadMessages(selectedId)]);
      setMessages(nextMessages);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to send the support reply.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="grid gap-4 lg:grid-cols-[minmax(16rem,0.8fr)_minmax(0,1.4fr)]">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <MessageCircle className="h-4 w-4 text-orange-600" />
            Nexavip Support Inbox
          </div>
          <RefreshCw className="h-3.5 w-3.5 text-slate-400" />
        </div>
        <div className="max-h-[32rem] divide-y divide-slate-100 overflow-y-auto">
          {conversations.length === 0 && (
            <p className="px-4 py-10 text-center text-xs text-slate-500">No support conversations yet.</p>
          )}
          {conversations.map((conversation) => (
            <button
              key={conversation.id}
              type="button"
              onClick={() => setSelectedId(conversation.id)}
              className={`w-full px-4 py-3 text-left hover:bg-orange-50 ${
                selectedId === conversation.id ? 'bg-orange-50' : ''
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-bold text-slate-900">
                  UID {conversation.userUidNumber || '—'} · {conversation.category}
                </span>
                <span className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                  conversation.status === 'open'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-emerald-800'
                }`}>
                  {conversation.status}
                </span>
              </span>
              <span className="mt-1 block truncate text-[11px] text-slate-500">
                {conversation.lastSender === 'staff' ? 'You: ' : 'Member: '}{conversation.lastMessage}
              </span>
              <time className="mt-1 block text-[10px] text-slate-400">
                {new Date(conversation.updatedAtMs).toLocaleString()}
              </time>
            </button>
          ))}
        </div>
      </div>

      <div className="flex min-h-[26rem] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-4 py-3">
          <div className="text-sm font-bold text-slate-900">
            {selectedConversation
              ? `UID ${selectedConversation.userUidNumber || '—'} · ${selectedConversation.category}`
              : 'Select a conversation'}
          </div>
          <p className="text-[11px] text-slate-500">Support messages contain only the member UID and issue details.</p>
        </div>
        {error && (
          <div role="alert" className="m-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}
        <div className="flex-1 space-y-2 overflow-y-auto bg-slate-50 p-4">
          {selectedConversation && messages.map((message) => (
            <div
              key={message.id}
              className={`max-w-[88%] rounded-xl px-3 py-2 text-sm ${
                message.sender === 'staff'
                  ? 'ml-auto bg-orange-600 text-white'
                  : 'mr-auto border border-slate-200 bg-white text-slate-800'
              }`}
            >
              <div className="mb-1 text-[10px] font-bold opacity-75">
                {message.sender === 'staff' ? 'Nexavip Support' : 'Member'}
              </div>
              <p className="whitespace-pre-wrap break-words">{message.body}</p>
              <time className="mt-1 block text-right text-[10px] opacity-70">
                {new Date(message.createdAtMs).toLocaleString()}
              </time>
            </div>
          ))}
        </div>
        {selectedConversation && (
          <form onSubmit={(event) => void sendReply(event)} className="flex items-end gap-2 border-t border-slate-200 p-3">
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value.slice(0, 2000))}
              maxLength={2000}
              rows={2}
              placeholder="Reply to this member…"
              className="min-w-0 flex-1 resize-y rounded-xl border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-orange-700 px-3 py-2.5 text-xs font-bold text-white disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {sending ? 'Sending' : 'Reply'}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
