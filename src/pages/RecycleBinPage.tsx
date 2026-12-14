import { useEffect, useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { formatBytes, formatDateTime } from '../lib/format';
import { useWorkspace } from '../context/WorkspaceContext';
import { ConfirmModal } from '../components/ConfirmModal';
import type { DocumentItem } from '../types';

export function RecycleBinPage() {
  const { refreshKey, triggerRefresh, notify } = useWorkspace();
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [confirmPermanentId, setConfirmPermanentId] = useState<string | null>(null);

  useEffect(() => {
    api.get('/documents', { params: { deleted: 'true' } }).then((res) => {
      setDocs(res.data.documents || []);
    });
  }, [refreshKey]);

  const handleRestore = async (id: string) => {
    try {
      await api.patch(`/documents/${id}`, { is_deleted: false });
      notify('Document restored to workspace.', 'success');
      triggerRefresh();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  const handlePermanentDelete = async () => {
    if (!confirmPermanentId) return;
    try {
      await api.delete(`/documents/${confirmPermanentId}`, { params: { permanent: 'true' } });
      notify('Document permanently deleted.', 'success');
      setConfirmPermanentId(null);
      triggerRefresh();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <h1 className="text-xl font-bold text-[#0F172A]">Recycle Bin</h1>
        <p className="mt-0.5 text-sm text-[#475569]">
          Restore deleted documents back to your knowledge base or permanently purge them from disk and vector storage.
        </p>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
        {docs.length === 0 ? (
          <div className="p-12 text-center">
            <Trash2 className="mx-auto h-8 w-8 text-[#94A3B8]" />
            <p className="mt-2 text-sm font-medium text-[#0F172A]">Recycle Bin is empty</p>
            <p className="mt-1 text-xs text-[#64748B]">Deleted files appear here for safe recovery.</p>
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {docs.map((d) => (
              <div key={d.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-[#0F172A]">{d.name}</div>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-[#64748B]">
                    <span className="font-mono uppercase">{d.extension.replace('.', '')}</span>
                    <span>·</span>
                    <span className="font-mono tabular-nums">{formatBytes(d.size_bytes)}</span>
                    <span>·</span>
                    <span>Deleted {formatDateTime(d.updated_at)}</span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleRestore(d.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F5F8FF]"
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-[#4169E1]" />
                    Restore
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmPermanentId(d.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Forever
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(confirmPermanentId)}
        title="Permanently Delete Document"
        description="This will remove the file from disk and purge all vector chunks from the database. This action cannot be undone."
        confirmLabel="Delete Forever"
        danger
        onConfirm={handlePermanentDelete}
        onCancel={() => setConfirmPermanentId(null)}
      />
    </div>
  );
}
