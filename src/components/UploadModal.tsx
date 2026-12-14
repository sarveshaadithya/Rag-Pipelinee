import { useEffect, useRef, useState, type DragEvent } from 'react';
import { CheckCircle2, FileText, Loader2, UploadCloud, X } from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { formatBytes } from '../lib/format';
import type { CollectionItem, FolderItem } from '../types';

interface UploadModalProps {
  open: boolean;
  defaultFolderId?: string | null;
  onClose: () => void;
  onUploaded: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const ACCEPTED_EXTENSIONS = '.pdf,.docx,.txt,.csv,.xlsx,.pptx,.md';

export function UploadModal({
  open,
  defaultFolderId = null,
  onClose,
  onUploaded,
  onNotify,
}: UploadModalProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [collections, setCollections] = useState<CollectionItem[]>([]);
  const [folderId, setFolderId] = useState<string>(defaultFolderId || '');
  const [collectionName, setCollectionName] = useState<string>('default_knowledge_base');
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setFolderId(defaultFolderId || '');
    setFiles([]);
    setProgress(0);
    setError(null);
    Promise.all([api.get('/folders'), api.get('/collections')])
      .then(([fRes, cRes]) => {
        setFolders(fRes.data.folders || []);
        setCollections(cRes.data.collections || []);
      })
      .catch(() => {});
  }, [open, defaultFolderId]);

  if (!open) return null;

  const addFiles = (incoming: FileList | File[]) => {
    const arr = Array.from(incoming);
    setFiles((prev) => {
      const existingNames = new Set(prev.map((f) => `${f.name}_${f.size}`));
      const unique = arr.filter((f) => !existingNames.has(`${f.name}_${f.size}`));
      return [...prev, ...unique];
    });
    setError(null);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files?.length) {
      addFiles(e.dataTransfer.files);
    }
  };

  const handleUpload = async () => {
    if (files.length === 0) {
      setError('Select at least one document to upload.');
      return;
    }
    setUploading(true);
    setError(null);
    setProgress(10);

    try {
      const formData = new FormData();
      files.forEach((f) => formData.append('files', f));
      if (folderId) formData.append('folder_id', folderId);
      formData.append('collection_name', collectionName);

      await api.post('/documents/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) {
            const pct = Math.min(85, Math.round((evt.loaded / evt.total) * 85));
            setProgress(Math.max(15, pct));
          }
        },
      });
      setProgress(100);
      onNotify(`Uploaded and indexed ${files.length} document${files.length > 1 ? 's' : ''}.`, 'success');
      onUploaded();
      onClose();
    } catch (err) {
      const msg = getErrorMessage(err);
      setError(msg);
      onNotify(msg, 'error');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-xl rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-4">
          <div>
            <h2 className="text-lg font-semibold text-[#0F172A]">Upload Documents to RAG Pipeline</h2>
            <p className="mt-0.5 text-xs text-[#475569]">
              Supports PDF, DOCX, TXT, CSV, XLSX, PPTX, and Markdown (max 25 MB per file)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={uploading}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            onClick={() => inputRef.current?.click()}
            className={`cursor-pointer rounded-xl border-2 border-dashed p-7 text-center transition-colors ${
              dragActive
                ? 'border-[#4169E1] bg-[#F5F8FF]'
                : 'border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#4169E1] hover:bg-[#F5F8FF]/60'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              multiple
              accept={ACCEPTED_EXTENSIONS}
              onChange={(e) => {
                if (e.target.files) addFiles(e.target.files);
              }}
              className="hidden"
            />
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-[#EEF2FF] text-[#4169E1]">
              <UploadCloud className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-medium text-[#0F172A]">
              Drag & drop files here, or click to browse
            </p>
            <p className="mt-1 text-xs text-[#64748B]">
              Files are extracted, cleaned, chunked with LangChain, and indexed automatically
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#334155]">
                Destination Folder
              </label>
              <select
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                disabled={uploading}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#4169E1] focus:outline-none"
              >
                <option value="">Root Workspace (Unfiled)</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#334155]">
                Vector Collection
              </label>
              <select
                value={collectionName}
                onChange={(e) => setCollectionName(e.target.value)}
                disabled={uploading}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#4169E1] focus:outline-none"
              >
                {collections.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {files.length > 0 && (
            <div className="max-h-44 overflow-y-auto rounded-lg border border-[#E2E8F0] divide-y divide-[#E2E8F0]">
              {files.map((file, idx) => (
                <div key={`${file.name}-${idx}`} className="flex items-center justify-between px-3 py-2 text-sm">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <FileText className="h-4 w-4 shrink-0 text-[#4169E1]" />
                    <span className="truncate font-medium text-[#0F172A]">{file.name}</span>
                    <span className="shrink-0 font-mono text-xs tabular-nums text-[#64748B]">
                      {formatBytes(file.size)}
                    </span>
                  </div>
                  {!uploading && (
                    <button
                      type="button"
                      onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {uploading && (
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F5F8FF] p-3">
              <div className="flex items-center justify-between text-xs font-medium text-[#334155]">
                <span className="flex items-center gap-2">
                  {progress < 100 ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4169E1]" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  )}
                  {progress < 85
                    ? 'Uploading documents...'
                    : progress < 100
                      ? 'Extracting, chunking & generating embeddings...'
                      : 'Indexing complete'}
                </span>
                <span className="font-mono tabular-nums">{progress}%</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full bg-[#4169E1] transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-[#E2E8F0] pt-4">
          <button
            type="button"
            onClick={onClose}
            disabled={uploading}
            className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-medium text-[#334155] hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleUpload}
            disabled={uploading || files.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-[#4169E1] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#3154C4] disabled:opacity-50"
          >
            {uploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Processing...
              </>
            ) : (
              <>Upload & Index ({files.length})</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
