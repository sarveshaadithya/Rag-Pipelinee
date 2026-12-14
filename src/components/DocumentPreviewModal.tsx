import { useEffect, useState } from 'react';
import { Download, FileText, Layers, RefreshCw, Star, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatBytes, formatDateTime } from '../lib/format';
import type { ChunkItem, DocumentItem } from '../types';

interface DocumentPreviewModalProps {
  documentId: string | null;
  onClose: () => void;
  onUpdated: () => void;
}

export function DocumentPreviewModal({
  documentId,
  onClose,
  onUpdated,
}: DocumentPreviewModalProps) {
  const [doc, setDoc] = useState<DocumentItem | null>(null);
  const [chunks, setChunks] = useState<ChunkItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<'preview' | 'chunks'>('preview');
  const [reindexing, setReindexing] = useState(false);

  useEffect(() => {
    if (!documentId) return;
    setLoading(true);
    api
      .get(`/documents/${documentId}`)
      .then((res) => {
        setDoc(res.data.document);
        setChunks(res.data.chunks || []);
      })
      .finally(() => setLoading(false));
  }, [documentId]);

  if (!documentId) return null;

  const handleToggleStar = async () => {
    if (!doc) return;
    const res = await api.patch(`/documents/${doc.id}`, { is_starred: !doc.is_starred });
    setDoc(res.data.document);
    onUpdated();
  };

  const handleReindex = async () => {
    if (!doc) return;
    setReindexing(true);
    try {
      await api.post(`/documents/${doc.id}/reindex`);
      const res = await api.get(`/documents/${doc.id}`);
      setDoc(res.data.document);
      setChunks(res.data.chunks || []);
      onUpdated();
    } finally {
      setReindexing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <FileText className="h-5 w-5 shrink-0 text-[#4169E1]" />
              <h2 className="truncate text-lg font-semibold text-[#0F172A]">
                {doc ? doc.name : 'Loading document...'}
              </h2>
            </div>
            {doc && (
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                <span className="font-mono uppercase">{doc.extension.replace('.', '')}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{formatBytes(doc.size_bytes)}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{doc.chunk_count} chunks</span>
                <span aria-hidden="true">·</span>
                <span>{doc.collection_name}</span>
                <span aria-hidden="true">·</span>
                <span>Updated {formatDateTime(doc.updated_at)}</span>
              </div>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {doc && (
              <>
                <button
                  type="button"
                  onClick={handleToggleStar}
                  className="rounded-lg border border-[#E2E8F0] p-2 text-slate-500 hover:bg-slate-50"
                  title={doc.is_starred ? 'Unstar document' : 'Star document'}
                >
                  <Star
                    className={`h-4 w-4 ${doc.is_starred ? 'fill-amber-400 text-amber-400' : ''}`}
                  />
                </button>
                <button
                  type="button"
                  onClick={handleReindex}
                  disabled={reindexing}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-slate-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${reindexing ? 'animate-spin' : ''}`} />
                  Re-index
                </button>
                <a
                  href={`/api/documents/${doc.id}/download`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#4169E1] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#3154C4]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </a>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-6 py-2.5">
          <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => setTab('preview')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                tab === 'preview'
                  ? 'bg-white text-[#0F172A] shadow-sm'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Extracted Content
            </button>
            <button
              type="button"
              onClick={() => setTab('chunks')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                tab === 'chunks'
                  ? 'bg-white text-[#0F172A] shadow-sm'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Indexed Chunks ({chunks.length})
            </button>
          </div>

          {doc && (
            <span className="text-xs font-medium text-[#475569]">
              Status:{' '}
              <span
                className={
                  doc.status === 'indexed'
                    ? 'text-emerald-700'
                    : doc.status === 'failed'
                      ? 'text-red-600'
                      : 'text-[#4169E1]'
                }
              >
                {doc.status.charAt(0).toUpperCase() + doc.status.slice(1)}
              </span>
            </span>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="space-y-3">
              <div className="h-4 w-3/4 animate-pulse rounded bg-slate-100" />
              <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
              <div className="h-4 w-5/6 animate-pulse rounded bg-slate-100" />
            </div>
          ) : tab === 'preview' ? (
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-[#1E293B]">
                {doc?.content_preview || 'No text preview available.'}
              </pre>
            </div>
          ) : (
            <div className="space-y-3">
              {chunks.length === 0 ? (
                <p className="text-sm text-[#64748B]">No chunks indexed for this document yet.</p>
              ) : (
                chunks.map((chunk) => (
                  <div
                    key={chunk.id}
                    className="rounded-lg border border-[#E2E8F0] bg-white p-4"
                  >
                    <div className="mb-2 flex items-center justify-between text-xs text-[#64748B]">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#0F172A]">
                        <Layers className="h-3.5 w-3.5 text-[#4169E1]" />
                        Chunk #{chunk.chunk_index}
                      </span>
                      <span className="font-mono tabular-nums">{chunk.token_count} tokens</span>
                    </div>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#334155]">
                      {chunk.content}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
