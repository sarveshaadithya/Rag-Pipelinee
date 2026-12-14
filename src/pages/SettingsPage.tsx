import { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, Save } from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { useWorkspace } from '../context/WorkspaceContext';

export function SettingsPage() {
  const { notify, triggerRefresh } = useWorkspace();
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [envStatus, setEnvStatus] = useState<{
    geminiKeyConfigured: boolean;
    groqKeyConfigured: boolean;
    chromaServer: { configured: boolean; reachable: boolean; url: string | null };
  }>({
    geminiKeyConfigured: false,
    groqKeyConfigured: false,
    chromaServer: { configured: false, reachable: false, url: null },
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get('/settings').then((res) => {
      setSettings(res.data.settings || {});
      if (res.data.envStatus) setEnvStatus(res.data.envStatus);
    });
  }, []);

  const updateField = (key: string, value: string) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.put('/settings', { settings });
      notify('Workspace and RAG pipeline settings saved.', 'success');
      triggerRefresh();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-5 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A]">Settings & Pipeline Configuration</h1>
          <p className="mt-0.5 text-sm text-[#475569]">
            Manage user profile, LangChain chunking parameters, vector retrieval thresholds, and server provider status.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-[#4169E1] px-4 py-2 text-sm font-medium text-white hover:bg-[#3154C4] disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving...' : 'Save Configuration'}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* User Profile */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <h2 className="text-base font-semibold text-[#0F172A]">User Profile & Workspace</h2>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#334155]">Full Name</label>
            <input
              type="text"
              value={settings.user_name || ''}
              onChange={(e) => updateField('user_name', e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#334155]">Email Address</label>
            <input
              type="email"
              value={settings.user_email || ''}
              onChange={(e) => updateField('user_email', e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#334155]">Role / Title</label>
            <input
              type="text"
              value={settings.user_role || ''}
              onChange={(e) => updateField('user_role', e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-3">
            <div>
              <div className="text-sm font-medium text-[#0F172A]">Notifications</div>
              <div className="text-xs text-[#64748B]">Alert when batch ingestion finishes</div>
            </div>
            <input
              type="checkbox"
              checked={settings.notifications_enabled !== 'false'}
              onChange={(e) => updateField('notifications_enabled', String(e.target.checked))}
              className="h-4 w-4 accent-[#4169E1]"
            />
          </div>
        </div>

        {/* Server-Side AI & ChromaDB Status (No API Key Inputs in UI) */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <h2 className="text-base font-semibold text-[#0F172A]">AI Provider & ChromaDB Status</h2>
          <p className="text-xs text-[#64748B]">
            API credentials are managed securely via server environment variables and Secrets—never stored in browser state.
          </p>

          <div className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0]">
            <div className="flex items-center justify-between px-4 py-3 text-sm">
              <div>
                <div className="font-medium text-[#0F172A]">Gemini LLM & Embeddings</div>
                <div className="text-xs text-[#64748B]">Server env: GEMINI_API_KEY</div>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                  envStatus.geminiKeyConfigured ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {envStatus.geminiKeyConfigured ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" /> Connected
                  </>
                ) : (
                  <>
                    <AlertCircle className="h-4 w-4" /> Not Set
                  </>
                )}
              </span>
            </div>

            <div className="flex items-center justify-between px-4 py-3 text-sm">
              <div>
                <div className="font-medium text-[#0F172A]">Groq Cloud LLM (Llama 3 / Mixtral)</div>
                <div className="text-xs text-[#64748B]">Server env: GROQ_API_KEY</div>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                  envStatus.groqKeyConfigured ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {envStatus.groqKeyConfigured ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" /> Connected
                  </>
                ) : (
                  <>
                    <AlertCircle className="h-4 w-4" /> Setup Required in Secrets
                  </>
                )}
              </span>
            </div>

            <div className="flex items-center justify-between px-4 py-3 text-sm">
              <div>
                <div className="font-medium text-[#0F172A]">Vector Storage Engine</div>
                <div className="text-xs text-[#64748B]">
                  {envStatus.chromaServer.url || 'Embedded SQLite Cosine Vector Store'}
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="h-4 w-4" /> Active
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#334155]">Default LLM Provider</label>
              <select
                value={settings.llm_provider || 'gemini'}
                onChange={(e) => {
                  const p = e.target.value;
                  updateField('llm_provider', p);
                  updateField('llm_model', p === 'groq' ? 'llama-3.3-70b-versatile' : 'gemini-4-hydrogen');
                }}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm"
              >
                <option value="gemini">Gemini (gemini-4-hydrogen)</option>
                <option value="groq">Groq Cloud (Llama 3.3 / Mixtral)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#334155]">Embedding Model</label>
              <select
                value={settings.embedding_model || 'gemini-embedding-2'}
                onChange={(e) => updateField('embedding_model', e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm"
              >
                <option value="gemini-embedding-2">gemini-embedding-2</option>
                <option value="local-hash-256d">local-hash-256d (Offline Fast)</option>
              </select>
            </div>
          </div>
        </div>

        {/* LangChain Chunking & Retrieval Parameters */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4 lg:col-span-2">
          <h2 className="text-base font-semibold text-[#0F172A]">
            LangChain Text Splitting & Vector Retrieval Settings
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#334155]">
                Chunk Size (Characters)
              </label>
              <input
                type="number"
                min={200}
                max={4000}
                step={50}
                value={settings.chunk_size || '800'}
                onChange={(e) => updateField('chunk_size', e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 font-mono text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#334155]">
                Chunk Overlap (Characters)
              </label>
              <input
                type="number"
                min={0}
                max={1000}
                step={20}
                value={settings.chunk_overlap || '120'}
                onChange={(e) => updateField('chunk_overlap', e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 font-mono text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#334155]">
                Top-K Retrieved Chunks
              </label>
              <input
                type="number"
                min={1}
                max={15}
                value={settings.top_k || '5'}
                onChange={(e) => updateField('top_k', e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 font-mono text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#334155]">
                Min Similarity Threshold
              </label>
              <input
                type="number"
                min={0}
                max={0.95}
                step={0.05}
                value={settings.similarity_threshold || '0.25'}
                onChange={(e) => updateField('similarity_threshold', e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 font-mono text-sm tabular-nums"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
