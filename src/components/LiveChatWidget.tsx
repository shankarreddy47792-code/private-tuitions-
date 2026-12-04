import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';

interface ChatMessageItem {
  id: number;
  senderRole: string;
  senderName: string;
  message: string;
  createdAt: string;
}

export const LiveChatWidget: React.FC = () => {
  const { user, apiFetch } = useApp();
  const [open, setOpen] = useState(false);
  const [sessionKey] = useState(() => `pt_${Math.random().toString(36).slice(2, 10)}`);
  const [visitorName, setVisitorName] = useState('');
  const [visitorEmail, setVisitorEmail] = useState('');
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;

    const initOrPoll = async () => {
      try {
        const resp = await apiFetch('/api/chat/session', {
          method: 'POST',
          body: JSON.stringify({
            sessionKey,
            visitorName: user?.name || visitorName || undefined,
            visitorEmail: user?.email || visitorEmail || undefined,
          }),
        });
        if (resp.ok && active) {
          const data = (await resp.json()) as { messages?: ChatMessageItem[] };
          setMessages(data.messages || []);
        }
      } catch {
        // ignore transient polling error
      }
    };

    initOrPoll();
    const timer = setInterval(async () => {
      try {
        const resp = await fetch(`/api/chat/messages?sessionKey=${encodeURIComponent(sessionKey)}`);
        if (resp.ok && active) {
          const data = (await resp.json()) as { messages?: ChatMessageItem[] };
          if (data.messages) setMessages(data.messages);
        }
      } catch {
        // ignore
      }
    }, 4500);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [open, sessionKey, user, apiFetch, visitorName, visitorEmail]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, open]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    setSending(true);
    try {
      const resp = await apiFetch('/api/chat/message', {
        method: 'POST',
        body: JSON.stringify({
          sessionKey,
          message: draft.trim(),
          visitorName: user?.name || visitorName || 'Marketplace Visitor',
          visitorEmail: user?.email || visitorEmail || 'guest@privatetuitions.visitor',
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { message: ChatMessageItem };
        setMessages((prev) => [...prev, data.message]);
        setDraft('');
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-40">
      {open ? (
        <div className="w-[calc(100vw-2rem)] sm:w-96 bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[75vh]">
          <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
            <div>
              <h4 className="text-sm font-semibold">PrivateTuitions Support</h4>
              <p className="text-xs text-slate-300">Pre-sale questions &amp; account assistance</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close support chat"
              className="p-1.5 text-slate-300 hover:text-white rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {!user && (
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 grid grid-cols-2 gap-2">
              <input
                type="text"
                value={visitorName}
                onChange={(e) => setVisitorName(e.target.value)}
                placeholder="Your name"
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-700"
              />
              <input
                type="email"
                value={visitorEmail}
                onChange={(e) => setVisitorEmail(e.target.value)}
                placeholder="Email for reply"
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-700"
              />
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[220px] max-h-80 bg-white">
            {messages.map((m) => {
              const isAdmin = m.senderRole === 'admin';
              return (
                <div key={m.id} className={`flex flex-col ${isAdmin ? 'items-start' : 'items-end'}`}>
                  <span className="text-[11px] text-slate-400 mb-1">{m.senderName}</span>
                  <div
                    className={`px-3 py-2 rounded-lg text-xs leading-relaxed max-w-[85%] ${
                      isAdmin
                        ? 'bg-slate-100 text-slate-900 border border-slate-200'
                        : 'bg-blue-700 text-white'
                    }`}
                  >
                    {m.message}
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>

          <form onSubmit={handleSend} className="p-3 border-t border-slate-200 bg-slate-50 flex gap-2">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Write a message to our team..."
              className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              aria-label="Send chat message"
              className="px-3 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open live support chat"
          className="h-11 px-4 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg shadow-lg flex items-center gap-2 transition-transform hover:-translate-y-0.5 cursor-pointer"
        >
          <MessageSquare className="w-4 h-4" />
          <span>Support Chat</span>
        </button>
      )}
    </div>
  );
};
