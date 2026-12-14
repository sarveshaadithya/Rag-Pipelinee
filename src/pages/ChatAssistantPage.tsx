import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertTriangle,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { formatRelative } from '../lib/format';
import { useWorkspace } from '../context/WorkspaceContext';
import type { ChatMessage, ChatSession, CollectionItem } from '../types';

const SUGGESTED_QUESTIONS = [
  'What are the 10 stages in our RAG Studio pipeline?',
  'What chunk size and overlap gave the best Recall@5 in our benchmark?',
  'Explain Scaled Dot-Product Attention from the Deep Learning notes.',
  'What evaluation metrics make up the RAGAS evaluation triad?',
];

export function ChatAssistantPage() {
  const { openPreview, notify, refreshKey } = useWorkspace();
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [collections, setCollections] = useState<CollectionItem[]>([]);
  const [selectedCollection, setSelectedCollection] = useState('all');
  const [provider, setProvider] = useState<'gemini' | 'groq'>('gemini');
  const [model, setModel] = useState('gemini-4-hydrogen');
  const [envStatus, setEnvStatus] = useState({ geminiConfigured: true, groqConfigured: false });

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedChunksMsgId, setExpandedChunksMsgId] = useState<string | null>(null);
  const [setupWarning, setSetupWarning] = useState<string | null>(null);

  const scrollEndRef = useRef<HTMLDivElement>(null);

  const loadSessions = async (selectFirst = false) => {
    const [sRes, cRes, hRes] = await Promise.all([
      api.get('/chat/sessions'),
      api.get('/collections'),
      api.get('/health'),
    ]);
    const list: ChatSession[] = sRes.data.sessions || [];
    setSessions(list);
    setCollections(cRes.data.collections || []);
    setEnvStatus(hRes.data.providers || { geminiConfigured: true, groqConfigured: false });

    if (selectFirst && list.length > 0 && !activeSessionId) {
      setActiveSessionId(list[0].id);
    }
  };

  useEffect(() => {
    loadSessions(true);
    api.get('/settings').then((res) => {
      const s = res.data.settings || {};
      if (s.llm_provider === 'groq' && res.data.envStatus?.groqKeyConfigured) {
        setProvider('groq');
        setModel(s.llm_model || 'llama-3.3-70b-versatile');
      }
    });
  }, [refreshKey]);

  useEffect(() => {
    if (!activeSessionId) {
      setMessages([]);
      return;
    }
    api.get(`/chat/sessions/${activeSessionId}/messages`).then((res) => {
      setMessages(res.data.messages || []);
    });
  }, [activeSessionId]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleNewChat = async () => {
    const res = await api.post('/chat/sessions', {
      title: 'New RAG Conversation',
      collection_name: selectedCollection,
      provider,
      model,
    });
    const created: ChatSession = res.data.session;
    setSessions((prev) => [created, ...prev]);
    setActiveSessionId(created.id);
    setMessages([]);
    setSetupWarning(null);
  };

  const handleDeleteSession = async (id: string) => {
    await api.delete(`/chat/sessions/${id}`);
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (activeSessionId === id) {
      const remaining = sessions.filter((s) => s.id !== id);
      setActiveSessionId(remaining[0]?.id || null);
    }
  };

  const handleProviderChange = (nextProvider: 'gemini' | 'groq') => {
    setProvider(nextProvider);
    setModel(nextProvider === 'groq' ? 'llama-3.3-70b-versatile' : 'gemini-4-hydrogen');
    setSetupWarning(null);
  };

  const sendQuestion = async (questionText: string, regenerate = false) => {
    const q = questionText.trim();
    if (!q || sending) return;

    let sessionId = activeSessionId;
    if (!sessionId) {
      const res = await api.post('/chat/sessions', {
        title: q.slice(0, 52),
        collection_name: selectedCollection,
        provider,
        model,
      });
      sessionId = res.data.session.id;
      setSessions((prev) => [res.data.session, ...prev]);
      setActiveSessionId(sessionId);
    }

    if (!regenerate) {
      const tempUserMsg: ChatMessage = {
        id: `temp_${Date.now()}`,
        session_id: sessionId!,
        role: 'user',
        content: q,
        citations: [],
        retrieved_chunks: [],
        latency_ms: 0,
        token_usage: 0,
        provider_used: '',
        model_used: '',
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, tempUserMsg]);
      setInput('');
    }

    setSending(true);
    setSetupWarning(null);
    try {
      const res = await api.post('/chat/query', {
        session_id: sessionId,
        question: q,
        collection_name: selectedCollection,
        provider,
        model,
        regenerate,
      });
      if (res.data.requiresSetup) {
        setSetupWarning(res.data.setupInstructions);
      }
      const reply: ChatMessage = res.data.message;
      setMessages((prev) => [...prev, reply]);
      loadSessions(false);
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setSending(false);
    }
  };

  const handleRegenerate = () => {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    if (lastUser) {
      sendQuestion(lastUser.content, true);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="grid h-[calc(100vh-120px)] min-h-[580px] grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left History Sidebar */}
      <div className="flex flex-col rounded-xl border border-[#E2E8F0] bg-white lg:col-span-3">
        <div className="border-b border-[#E2E8F0] p-3.5">
          <button
            type="button"
            onClick={handleNewChat}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#4169E1] px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#3154C4]"
          >
            <MessageSquarePlus className="h-4 w-4" />
            New Chat
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {sessions.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-[#64748B]">
              Start a conversation to query your knowledge base.
            </div>
          ) : (
            sessions.map((s) => (
              <div
                key={s.id}
                className={`group flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm transition-colors ${
                  activeSessionId === s.id
                    ? 'bg-[#F5F8FF] text-[#4169E1]'
                    : 'text-[#334155] hover:bg-slate-50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveSessionId(s.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="truncate font-medium">{s.title}</div>
                  <div className="mt-0.5 text-[11px] text-[#64748B]">
                    {formatRelative(s.updated_at)}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteSession(s.id)}
                  className="rounded p-1 text-slate-400 opacity-0 transition-opacity hover:bg-red-50 hover:text-red-600 group-hover:opacity-100"
                  title="Delete conversation"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Main Chat Panel */}
      <div className="flex min-h-0 flex-col rounded-xl border border-[#E2E8F0] bg-white lg:col-span-9">
        {/* Chat Config Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F5F8FF] text-[#4169E1]">
              <Bot className="h-4.5 w-4.5" />
            </div>
            <div>
              <h1 className="text-sm font-semibold text-[#0F172A]">RAG Knowledge Assistant</h1>
              <p className="text-[11px] text-[#64748B]">
                Retrieves top matching chunks before generating grounded citations
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedCollection}
              onChange={(e) => setSelectedCollection(e.target.value)}
              className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-[#334155]"
              title="Scope retrieval to collection"
            >
              <option value="all">All Collections</option>
              {collections.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>

            <div className="flex items-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => handleProviderChange('gemini')}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  provider === 'gemini' ? 'bg-white text-[#4169E1] shadow-xs' : 'text-[#64748B]'
                }`}
              >
                Gemini
              </button>
              <button
                type="button"
                onClick={() => handleProviderChange('groq')}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  provider === 'groq' ? 'bg-white text-[#4169E1] shadow-xs' : 'text-[#64748B]'
                }`}
              >
                Groq LLM
              </button>
            </div>

            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 font-mono text-xs text-[#334155]"
            >
              {provider === 'groq' ? (
                <>
                  <option value="llama-3.3-70b-versatile">llama-3.3-70b-versatile</option>
                  <option value="llama-3.1-8b-instant">llama-3.1-8b-instant</option>
                  <option value="mixtral-8x7b-32768">mixtral-8x7b-32768</option>
                </>
              ) : (
                <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
              )}
            </select>
          </div>
        </div>

        {/* Provider Setup Notice if Groq chosen without key */}
        {(provider === 'groq' && !envStatus.groqConfigured) || setupWarning ? (
          <div className="flex items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-5 py-2.5 text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                {setupWarning ||
                  'Groq API key (GROQ_API_KEY) is not configured in server environment secrets. Switch to Gemini for immediate grounded answers, or configure GROQ_API_KEY in Secrets.'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleProviderChange('gemini')}
              className="shrink-0 rounded-md bg-white px-2.5 py-1 font-medium text-[#0F172A] border border-amber-300 hover:bg-amber-100"
            >
              Use Gemini
            </button>
          </div>
        ) : null}

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {messages.length === 0 ? (
            <div className="mx-auto max-w-xl py-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#F5F8FF] text-[#4169E1]">
                <Sparkles className="h-6 w-6" />
              </div>
              <h2 className="mt-3 text-lg font-semibold text-[#0F172A]">
                Ask anything about your uploaded knowledge base
              </h2>
              <p className="mt-1 text-sm text-[#475569]">
                Questions retrieve the top matching document chunks and verify every claim against source context.
              </p>
              <div className="mt-6 grid grid-cols-1 gap-2.5 text-left sm:grid-cols-2">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendQuestion(q)}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs font-medium text-[#1E293B] transition-colors hover:border-[#4169E1] hover:bg-[#F5F8FF]"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, idx) => {
              const isUser = msg.role === 'user';
              const isLastAssistant =
                !isUser && idx === messages.length - 1;
              const chunksOpen = expandedChunksMsgId === msg.id;

              return (
                <div key={msg.id} className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}>
                  {!isUser && (
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#4169E1] text-white">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}

                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-3 ${
                      isUser
                        ? 'bg-[#4169E1] text-white'
                        : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]'
                    }`}
                  >
                    {isUser ? (
                      <p className="text-sm leading-relaxed">{msg.content}</p>
                    ) : (
                      <div className="space-y-3">
                        <div className="prose prose-sm max-w-none prose-slate prose-headings:font-display prose-p:leading-relaxed prose-code:rounded prose-code:bg-slate-200/70 prose-code:px-1 prose-code:py-0.5">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                        </div>

                        {/* Citations */}
                        {msg.citations && msg.citations.length > 0 && (
                          <div className="border-t border-[#E2E8F0] pt-2.5">
                            <div className="mb-1.5 text-[11px] font-semibold text-[#475569]">
                              Source Citations
                            </div>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              {msg.citations.map((cit, cIdx) => (
                                <button
                                  key={`${cit.documentId}-${cit.chunkIndex}-${cIdx}`}
                                  type="button"
                                  onClick={() => openPreview(cit.documentId)}
                                  className="rounded-lg border border-[#E2E8F0] bg-white p-2.5 text-left transition-colors hover:border-[#4169E1]"
                                >
                                  <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#0F172A]">
                                    <span className="flex min-w-0 items-center gap-1.5">
                                      <FileText className="h-3.5 w-3.5 shrink-0 text-[#4169E1]" />
                                      <span className="truncate">{cit.documentName}</span>
                                    </span>
                                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#4169E1]">
                                      # {cit.chunkIndex} · {(cit.score * 100).toFixed(0)}%
                                    </span>
                                  </div>
                                  <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-[#64748B]">
                                    {cit.excerpt}
                                  </p>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Retrieved Chunks Inspector */}
                        {msg.retrieved_chunks && msg.retrieved_chunks.length > 0 && (
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedChunksMsgId(chunksOpen ? null : msg.id)
                              }
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#4169E1] hover:underline"
                            >
                              {chunksOpen ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                              {chunksOpen
                                ? 'Hide retrieved chunks'
                                : `Inspect ${msg.retrieved_chunks.length} retrieved chunks`}
                            </button>

                            {chunksOpen && (
                              <div className="mt-2 space-y-2">
                                {msg.retrieved_chunks.map((rc) => (
                                  <div
                                    key={rc.chunkId}
                                    className="rounded-lg border border-[#E2E8F0] bg-white p-3 text-xs"
                                  >
                                    <div className="mb-1 flex items-center justify-between font-mono text-[11px] text-[#64748B]">
                                      <span>
                                        {rc.documentName} · Chunk #{rc.chunkIndex}
                                      </span>
                                      <span className="tabular-nums text-[#4169E1]">
                                        Similarity {(rc.score * 100).toFixed(1)}%
                                      </span>
                                    </div>
                                    <p className="whitespace-pre-wrap text-[#334155]">
                                      {rc.content}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Message Actions & Telemetry */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2 text-[11px] text-[#64748B]">
                          <div className="flex items-center gap-2 font-mono tabular-nums">
                            {msg.model_used && <span>{msg.model_used}</span>}
                            {msg.latency_ms > 0 && (
                              <>
                                <span>·</span>
                                <span>{msg.latency_ms} ms</span>
                              </>
                            )}
                            {msg.token_usage > 0 && (
                              <>
                                <span>·</span>
                                <span>{msg.token_usage} tokens</span>
                              </>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleCopy(msg.id, msg.content)}
                              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-slate-200/70 hover:text-[#0F172A]"
                            >
                              {copiedId === msg.id ? (
                                <Check className="h-3 w-3 text-emerald-600" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              {copiedId === msg.id ? 'Copied' : 'Copy'}
                            </button>
                            {isLastAssistant && (
                              <button
                                type="button"
                                onClick={handleRegenerate}
                                disabled={sending}
                                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-slate-200/70 hover:text-[#0F172A]"
                              >
                                <RefreshCw className="h-3 w-3" />
                                Regenerate
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {isUser && (
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E2E8F0] text-[#334155]">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#4169E1] text-white">
                <Bot className="h-4 w-4" />
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-sm text-[#475569]">
                <Loader2 className="h-4 w-4 animate-spin text-[#4169E1]" />
                Searching vector store & generating grounded response...
              </div>
            </div>
          )}
          <div ref={scrollEndRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion(input);
          }}
          className="border-t border-[#E2E8F0] p-4"
        >
          <div className="flex items-center gap-2.5">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending}
              placeholder="Ask a question grounded in your uploaded documents..."
              className="flex-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-sm text-[#0F172A] focus:border-[#4169E1] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#4169E1] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#3154C4] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
