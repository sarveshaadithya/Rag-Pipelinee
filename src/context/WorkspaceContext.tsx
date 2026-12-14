import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import { UploadModal } from '../components/UploadModal';
import { DocumentPreviewModal } from '../components/DocumentPreviewModal';

interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error';
}

interface WorkspaceContextValue {
  refreshKey: number;
  triggerRefresh: () => void;
  openUpload: (folderId?: string | null) => void;
  openPreview: (docId: string) => void;
  notify: (message: string, type?: 'success' | 'error') => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [refreshKey, setRefreshKey] = useState(0);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadFolderId, setUploadFolderId] = useState<string | null>(null);
  const [previewDocId, setPreviewDocId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const triggerRefresh = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  const openUpload = useCallback((folderId: string | null = null) => {
    setUploadFolderId(folderId);
    setUploadOpen(true);
  }, []);

  const openPreview = useCallback((docId: string) => {
    setPreviewDocId(docId);
  }, []);

  const notify = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  return (
    <WorkspaceContext.Provider
      value={{ refreshKey, triggerRefresh, openUpload, openPreview, notify }}
    >
      {children}

      <UploadModal
        open={uploadOpen}
        defaultFolderId={uploadFolderId}
        onClose={() => setUploadOpen(false)}
        onUploaded={triggerRefresh}
        onNotify={notify}
      />

      <DocumentPreviewModal
        documentId={previewDocId}
        onClose={() => setPreviewDocId(null)}
        onUpdated={triggerRefresh}
      />

      {toasts.length > 0 && (
        <div className="fixed right-5 bottom-5 z-50 flex flex-col gap-2">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`flex items-center gap-2.5 rounded-lg border px-4 py-3 text-sm font-medium shadow-lg ${
                t.type === 'error'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-[#E2E8F0] bg-white text-[#0F172A]'
              }`}
            >
              {t.type === 'error' ? (
                <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              )}
              <span>{t.message}</span>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                className="ml-2 rounded p-0.5 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used within WorkspaceProvider');
  return ctx;
}
