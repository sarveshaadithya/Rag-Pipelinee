import { useEffect, useState } from 'react';
import { Cpu, Database, Layers, Plus, Search, Trash2 } from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { formatDate } from '../lib/format';
import { useWorkspace } from '../context/WorkspaceContext';
import { ConfirmModal } from '../components/ConfirmModal';
import type { ChunkItem, CollectionItem, RetrievedChunk } from '../types';

export function VectorDatabasePage({
  initialTab = 'collections',
}: {
  initialTab?: 'collections' | 'search' | 'chunks';
}) {
  const { refreshKey, triggerRefresh, notify, openPreview } = useWorkspace();
  const [tab, setTab] = useState<'collections' | 'search' | 'chunks'>(initialTab);
  const [collections, setCollections] = useState<CollectionItem[]>([]);
  const [chunks, setChunks] = useState<ChunkItem[]>([]);
  const [chromaStatus, setChromaStatus] = useState<{
    configured: boolean;
    reachable: boolean;
    url: string | null;
  }>({ configured: false, reachable: false, url: null });

  const [newColOpen, setNewColOpen] = useState(false);
  const [colName, setColName] = useState('');
  const [colDesc, setColDesc] = useState('');
  const [colMetric, setColMetric] = useState('cosine');
  const [deleteColName, setDeleteColName] = useState<string | null>(null);

  const [vectorQuery, setVectorQuery] = useState('');
  const [queryCol, setQueryCol] = useState('all');
  const [searchResults, setSearchResults] = useState<RetrievedChunk[]>([]);
  const [searching, setSearching] = useState(false);

  const [chunkColFilter, setChunkColFilter] = useState('all');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    Promise.all([
      api.get('/collections'),
      api.get('/vectors/chunks', { params: { collection: chunkColFilter, limit: 60 } }),
    ]).then(([cRes, chRes]) => {
      setCollections(cRes.data.collections || []);
      setChromaStatus(cRes.data.chromaStatus || { configured: false, reachable: false, url: null });
      setChunks(chRes.data.chunks || []);
    });
  }, [refreshKey, chunkColFilter]);

  const totalVectors = collections.reduce((acc, c) => acc + (c.vector_count || 0), 0);

  const handleCreateCollection = async () => {
    if (!colName.trim()) return;
    try {
      await api.post('/collections', {
        name: colName.trim(),
        description: colDesc.trim(),
        distance_metric: colMetric,
      });
      notify(`Created collection "${colName.trim()}"`, 'success');
      setColName('');
      setColDesc('');
      setNewColOpen(false);
      triggerRefresh();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  const handleDeleteCollection = async () => {
    if (!deleteColName) return;
    try {
      await api.delete(`/collections/${deleteColName}`);
      notify(`Deleted collection "${deleteColName}".`, 'success');
      setDeleteColName(null);
      triggerRefresh();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  const handleVectorSearch = async () => {
    if (!vectorQuery.trim()) return;
    setSearching(true);
    try {
      const res = await api.post('/vectors/search', {
        query: vectorQuery.trim(),
        collection_name: queryCol,
        top_k: 8,
      });
      setSearchResults(res.data.results || []);
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-5 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A]">Embeddings & ChromaDB Vector Store</h1>
          <p className="mt-0.5 text-sm text-[#475569]">
            Inspect vector collections, run live semantic similarity search, and audit document chunks.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setNewColOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#4169E1] px-4 py-2 text-sm font-medium text-white hover:bg-[#3154C4]"
        >
          <Plus className="h-4 w-4" />
          New Collection
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>Total Vectors Stored</span>
            <Database className="h-4 w-4 text-[#4169E1]" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
            {totalVectors.toLocaleString()}
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>Active Collections</span>
            <Layers className="h-4 w-4 text-[#8B7CF6]" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
            {collections.length}
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>Embedding Model</span>
            <Cpu className="h-4 w-4 text-[#4169E1]" />
          </div>
          <div className="mt-1.5 truncate font-mono text-sm font-semibold text-[#0F172A]">
            gemini-embedding-2
          </div>
          <div className="mt-1 text-xs text-[#64748B]">Local 256d hybrid fallback active</div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs font-medium text-[#64748B]">ChromaDB Connection</div>
          <div className="mt-1.5 text-sm font-semibold text-[#0F172A]">
            {chromaStatus.configured
              ? chromaStatus.reachable
                ? 'External Chroma Connected'
                : 'External Chroma Unreachable'
              : 'Embedded SQLite Vector Store'}
          </div>
          <div className="mt-1 text-xs text-[#64748B]">
            {chromaStatus.url || 'Persistent cosine similarity engine'}
          </div>
        </div>
      </div>

      {/* Segmented Tabs */}
      <div className="flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white p-1 w-fit">
        <button
          type="button"
          onClick={() => setTab('collections')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
            tab === 'collections' ? 'bg-[#4169E1] text-white' : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          Collections ({collections.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('search')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
            tab === 'search' ? 'bg-[#4169E1] text-white' : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          Vector Similarity Search
        </button>
        <button
          type="button"
          onClick={() => setTab('chunks')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
            tab === 'chunks' ? 'bg-[#4169E1] text-white' : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          Chunk Inspector ({chunks.length})
        </button>
      </div>

      {/* Tab Content */}
      {tab === 'collections' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {collections.map((c) => (
            <div
              key={c.id}
              className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="font-mono text-sm font-semibold text-[#0F172A]">{c.name}</div>
                  {c.name !== 'default_knowledge_base' && (
                    <button
                      type="button"
                      onClick={() => setDeleteColName(c.name)}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-[#475569]">
                  {c.description || 'Custom ChromaDB vector collection.'}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-[#E2E8F0] pt-3 text-xs text-[#64748B]">
                <span className="font-mono tabular-nums">
                  {c.vector_count} vectors · {c.doc_count} docs
                </span>
                <span className="font-mono uppercase">{c.distance_metric}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'search' && (
        <div className="space-y-4 rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" />
              <input
                type="text"
                value={vectorQuery}
                onChange={(e) => setVectorQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleVectorSearch()}
                placeholder="Enter semantic search query (e.g., transformer self-attention formula)..."
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-2 pl-9 pr-3 text-sm focus:border-[#4169E1] focus:bg-white focus:outline-none"
              />
            </div>
            <select
              value={queryCol}
              onChange={(e) => setQueryCol(e.target.value)}
              className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium"
            >
              <option value="all">All Collections</option>
              {collections.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleVectorSearch}
              disabled={searching || !vectorQuery.trim()}
              className="rounded-lg bg-[#4169E1] px-5 py-2 text-sm font-medium text-white hover:bg-[#3154C4] disabled:opacity-50"
            >
              {searching ? 'Searching...' : 'Run Vector Search'}
            </button>
          </div>

          {searchResults.length > 0 && (
            <div className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0]">
              {searchResults.map((r) => (
                <div key={r.chunkId} className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => openPreview(r.documentId)}
                      className="text-sm font-semibold text-[#4169E1] hover:underline"
                    >
                      {r.documentName} · Chunk #{r.chunkIndex}
                    </button>
                    <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                      <span className="text-[#64748B]">{r.collectionName}</span>
                      <span className="font-semibold text-emerald-700">
                        Score {(r.score * 100).toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[#334155]">{r.content}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'chunks' && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3">
            <span className="text-sm font-semibold text-[#0F172A]">Stored Document Chunks</span>
            <select
              value={chunkColFilter}
              onChange={(e) => setChunkColFilter(e.target.value)}
              className="rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium"
            >
              <option value="all">All Collections</option>
              {collections.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="divide-y divide-[#E2E8F0]">
            {chunks.map((ch) => (
              <div key={ch.id} className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
                  <button
                    type="button"
                    onClick={() => openPreview(ch.document_id)}
                    className="font-semibold text-[#0F172A] hover:text-[#4169E1]"
                  >
                    {ch.document_name} · Chunk #{ch.chunk_index}
                  </button>
                  <div className="flex items-center gap-2 font-mono tabular-nums">
                    <span>{ch.collection_name}</span>
                    <span>·</span>
                    <span>{ch.token_count} tokens</span>
                    <span>·</span>
                    <span>{formatDate(ch.created_at)}</span>
                  </div>
                </div>
                <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-[#334155]">
                  {ch.content}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* New Collection Modal */}
      {newColOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl">
            <h3 className="text-base font-semibold text-[#0F172A]">Create Vector Collection</h3>
            <div className="mt-3 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  Collection Name (lowercase, underscores)
                </label>
                <input
                  type="text"
                  value={colName}
                  onChange={(e) => setColName(e.target.value)}
                  placeholder="e.g. ml_research_corpus"
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">Description</label>
                <input
                  type="text"
                  value={colDesc}
                  onChange={(e) => setColDesc(e.target.value)}
                  placeholder="Documents stored in this collection"
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">Distance Metric</label>
                <select
                  value={colMetric}
                  onChange={(e) => setColMetric(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm"
                >
                  <option value="cosine">Cosine Similarity</option>
                  <option value="l2">Euclidean (L2)</option>
                  <option value="ip">Inner Product</option>
                </select>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewColOpen(false)}
                className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-xs font-medium text-[#334155]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateCollection}
                className="rounded-lg bg-[#4169E1] px-4 py-2 text-xs font-medium text-white hover:bg-[#3154C4]"
              >
                Create Collection
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteColName)}
        title="Delete Vector Collection"
        description={`Delete collection "${deleteColName}"? Documents inside will be reassigned to default_knowledge_base.`}
        confirmLabel="Delete Collection"
        danger
        onConfirm={handleDeleteCollection}
        onCancel={() => setDeleteColName(null)}
      />
    </div>
  );
}
