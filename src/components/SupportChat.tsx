import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { MessageCircle, RefreshCw, Send, ShieldCheck } from 'lucide-react';

interface SupportConversation {
  id: string;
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

const categories = [
  'Deposit not credited',
  'Withdrawal issue',
  'Game issue',
  'Account help',
  'Other',
];

async function responseError(response: Response): Promise<string> {
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  return data.error || `Support request failed (${response.status}).`;
}

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString();
}

export function SupportChat({ phoneToken }: { phoneToken: string | null }) {
  const [conversations, setConversations] = useState<SupportConversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [category, setCategory] = useState(categories[0]);
  const [draft, setDraft] = useState('');
  const [creating, setCreating] = useState(false);
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const selectedConversation = useMemo(
    () => conversations.find((conversation) => conversation.id === selectedId) || null,
    [conversations, selectedId]
  );

  const requestHeaders = useMemo(() => {
    const headers: Record<string, string> = {};
    if (phoneToken) headers.Authorization = `Bearer ${phoneToken}`;
    return headers;
  }, [phoneToken]);

  const loadConversations = useCallback(async () => {
    const response = await fetch('/api/support/conversations', { headers: requestHeaders });
    if (!response.ok) throw new Error(await responseError(response));
    const data = (await response.json()) as { conversations: SupportConversation[] };
    setConversations(data.conversations);
    setSelectedId((current) =>
      current && data.conversations.some((conversation) => conversation.id === current)
        ? current
        : data.conversations[0]?.id || null
    );
    setLoading(false);
  }, [requestHeaders]);

  const loadMessages = useCallback(async (conversationId: string) => {
    const response = await fetch(
      `/api/support/conversations/${encodeURIComponent(conversationId)}/messages`,
      { headers: requestHeaders }
    );
    if (!response.ok) throw new Error(await responseError(response));
    const data = (await response.json()) as { messages: SupportMessage[] };
    return data.messages;
  }, [requestHeaders]);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        await loadConversations();
        if (active) setError(null);
      } catch (reason) {
        if (active) {
          setLoading(false);
          setError(reason instanceof Error ? reason.message : 'Unable to load support messages.');
        }
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 8000);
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
        if (active) setError(reason instanceof Error ? reason.message : 'Unable to refresh this conversation.');
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 4000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [loadMessages, selectedId]);

  const submitMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    try {
      const endpoint = creating
        ? '/api/support/conversations'
        : `/api/support/conversations/${encodeURIComponent(selectedId || '')}/messages`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { ...requestHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify(creating ? { category, message: body } : { message: body }),
      });
      if (!response.ok) throw new Error(await responseError(response));
      const data = (await response.json()) as { conversation?: SupportConversation };
      setDraft('');
      setCreating(false);
      if (data.conversation) setSelectedId(data.conversation.id);
      await loadConversations();
      if (data.conversation) setMessages(await loadMessages(data.conversation.id));
      else if (selectedId) setMessages(await loadMessages(selectedId));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to send your message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="bg-white border border-orange-200 rounded-2xl overflow-hidden shadow-sm">
      <div className="royal-blue-gradient px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <MessageCircle className="w-5 h-5" />
          <div>
            <h2 className="text-sm font-bold">Nexavip Support</h2>
            <p className="text-[11px] text-orange-50">Send a message to the support team</p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-white/90">
          <RefreshCw className="w-3 h-3" />
          Updates every few seconds
        </span>
      </div>

      <div className="p-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          {conversations.map((conversation) => (
            <button
              key={conversation.id}
              type="button"
              onClick={() => {
                setSelectedId(conversation.id);
                setCreating(false);
              }}
              className={`max-w-full truncate rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                selectedId === conversation.id && !creating
                  ? 'border-orange-500 bg-orange-50 text-orange-800'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {conversation.category} · {conversation.status}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setCreating(true);
              setSelectedId(null);
              setMessages([]);
              setError(null);
            }}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            New conversation
          </button>
        </div>

        {error && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="max-h-80 min-h-36 space-y-2 overflow-y-auto rounded-xl border border-slate-100 bg-slate-50 p-3">
          {loading && <p className="py-8 text-center text-xs text-slate-500">Loading support…</p>}
          {!loading && creating && (
            <p className="py-8 text-center text-sm text-slate-500">
              Describe the issue and the support team will reply here.
            </p>
          )}
          {!loading && !creating && !selectedConversation && (
            <div className="py-6 text-center text-sm text-slate-500">
              <MessageCircle className="mx-auto mb-2 h-6 w-6 text-orange-500" />
              No conversations yet. Start one to contact support.
            </div>
          )}
          {!loading && !creating && messages.map((message) => (
            <div
              key={message.id}
              className={`max-w-[88%] rounded-xl px-3 py-2 text-sm ${
                message.sender === 'member'
                  ? 'ml-auto bg-orange-600 text-white'
                  : 'mr-auto border border-slate-200 bg-white text-slate-800'
              }`}
            >
              <div className="mb-1 text-[10px] font-bold opacity-75">
                {message.sender === 'member' ? 'You' : 'Nexavip Support'}
              </div>
              <p className="whitespace-pre-wrap break-words">{message.body}</p>
              <time className="mt-1 block text-right text-[10px] opacity-70">
                {formatTime(message.createdAtMs)}
              </time>
            </div>
          ))}
        </div>

        {creating && (
          <label className="block space-y-1 text-xs font-semibold text-slate-700">
            Issue type
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {categories.map((option) => <option key={option}>{option}</option>)}
            </select>
          </label>
        )}

        {(creating || selectedConversation) && (
          <form onSubmit={(event) => void submitMessage(event)} className="space-y-2">
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value.slice(0, 2000))}
              maxLength={2000}
              rows={3}
              placeholder="Type your message…"
              className="w-full resize-y rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
              required
            />
            <div className="flex items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                Never share passwords, OTPs, or full payment details.
              </p>
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-orange-700 px-4 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {sending ? 'Sending…' : 'Send'}
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
