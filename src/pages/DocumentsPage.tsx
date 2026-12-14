import { useEffect, useMemo, useState, type DragEvent } from 'react';
import {
  ArrowUpDown,
  CheckSquare,
  Download,
  Edit3,
  Eye,
  FileText,
  FolderInput,
  Search,
  Square,
  Star,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { formatBytes, formatDate } from '../lib/format';
import { useWorkspace } from '../context/WorkspaceContext';
import { ConfirmModal } from '../components/ConfirmModal';
import type { DocumentItem, FolderItem } from '../types';

type SortKey = 'name' | 'created_at' | 'size_bytes' | 'extension';

export function DocumentsPage() {
  const { openUpload, openPreview, refreshKey, triggerRefresh, notify } = useWorkspace();
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [starredOnly, setStarredOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('created_at');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [renamingDoc, setRenamingDoc] = useState<DocumentItem | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [movingDocIds, setMovingDocIds] = useState<string[] | null>(null);
  const [targetMoveFolder, setTargetMoveFolder] = useState('');
  const [confirmDeleteIds, setConfirmDeleteIds] = useState<string[] | null>(null);
  const [dragHover, setDragHover] = useState(false);

  const fetchData = () => {
    setLoading(true);
    Promise.all([api.get('/documents'), api.get('/folders')])
      .then(([dRes, fRes]) => {
        setDocuments(dRes.data.documents || []);
        setFolders(fRes.data.folders || []);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchData();
  }, [refreshKey]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = documents.filter((d) => {
      if (starredOnly && !d.is_starred) return false;
      if (statusFilter !== 'all' && d.status !== statusFilter) return false;
      if (typeFilter !== 'all' && d.extension !== typeFilter) return false;
      if (q && !d.name.toLowerCase().includes(q) && !(d.folder_name || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'size_bytes') cmp = a.size_bytes - b.size_bytes;
      else if (sortBy === 'name') cmp = a.name.localeCompare(b.name);
      else if (sortBy === 'extension') cmp = a.extension.localeCompare(b.extension);
      else cmp = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [documents, search, statusFilter, typeFilter, starredOnly, sortBy, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortDir(key === 'name' || key === 'extension' ? 'asc' : 'desc');
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredDocs.length && filteredDocs.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredDocs.map((d) => d.id)));
    }
  };

  const handleRenameSubmit = async () => {
    if (!renamingDoc || !renameValue.trim()) return;
    try {
      await api.patch(`/documents/${renamingDoc.id}`, { name: renameValue.trim() });
      notify('Document renamed.', 'success');
      setRenamingDoc(null);
      triggerRefresh();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  const handleBulkMoveSubmit = async () => {
    if (!movingDocIds || movingDocIds.length === 0) return;
    try {
      await api.post('/documents/bulk', {
        ids: movingDocIds,
        action: 'move',
        folder_id: targetMoveFolder || null,
      });
      notify(`Moved ${movingDocIds.length} document(s).`, 'success');
      setMovingDocIds(null);
      setSelectedIds(new Set());
      triggerRefresh();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!confirmDeleteIds || confirmDeleteIds.length === 0) return;
    try {
      await api.post('/documents/bulk', { ids: confirmDeleteIds, action: 'delete' });
      notify(`Moved ${confirmDeleteIds.length} document(s) to Recycle Bin.`, 'success');
      setConfirmDeleteIds(null);
      setSelectedIds(new Set());
      triggerRefresh();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  const handleStarToggle = async (doc: DocumentItem) => {
    await api.patch(`/documents/${doc.id}`, { is_starred: !doc.is_starred });
    triggerRefresh();
  };

  const handleDirectDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragHover(false);
    if (!e.dataTransfer.files?.length) return;
    const formData = new FormData();
    Array.from(e.dataTransfer.files).forEach((f) => formData.append('files', f));
    try {
      await api.post('/documents/upload', formData);
      notify(`Uploaded and indexed ${e.dataTransfer.files.length} file(s).`, 'success');
      triggerRefresh();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  return (
    <div
      className="space-y-5"
      onDragOver={(e) => {
        e.preventDefault();
        setDragHover(true);
      }}
      onDragLeave={() => setDragHover(false)}
      onDrop={handleDirectDrop}
    >
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-5 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A]">Document Repository</h1>
          <p className="mt-0.5 text-sm text-[#475569]">
            Upload, search, inspect chunks, organize, and manage indexed knowledge documents.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openUpload()}
          className="inline-flex items-center gap-2 rounded-lg bg-[#4169E1] px-4 py-2 text-sm font-medium text-white hover:bg-[#3154C4] whitespace-nowrap shrink-0"
        >
          <UploadCloud className="h-4 w-4" />
          Upload Documents
        </button>
      </div>

      {dragHover && (
        <div className="rounded-xl border-2 border-dashed border-[#4169E1] bg-[#F5F8FF] p-6 text-center text-sm font-medium text-[#4169E1]">
          Drop files anywhere here to upload and index into RAG Studio
        </div>
      )}

      {/* Search & Filters Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search documents or folders..."
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-2 pl-9 pr-3 text-sm text-[#0F172A] focus:border-[#4169E1] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#334155]"
          >
            <option value="all">All Statuses</option>
            <option value="indexed">Indexed</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#334155]"
          >
            <option value="all">All Formats</option>
            <option value=".pdf">PDF</option>
            <option value=".docx">DOCX</option>
            <option value=".md">Markdown</option>
            <option value=".txt">TXT</option>
            <option value=".csv">CSV</option>
            <option value=".xlsx">XLSX</option>
            <option value=".pptx">PPTX</option>
          </select>

          <button
            type="button"
            onClick={() => setStarredOnly((s) => !s)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
              starredOnly
                ? 'border-[#4169E1] bg-[#F5F8FF] text-[#4169E1]'
                : 'border-[#E2E8F0] bg-white text-[#334155] hover:bg-slate-50'
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${starredOnly ? 'fill-amber-400 text-amber-400' : ''}`} />
            Starred
          </button>
        </div>

        {/* Bulk Actions */}
        {selectedIds.size > 0 && (
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs tabular-nums text-[#475569]">
              {selectedIds.size} selected
            </span>
            <button
              type="button"
              onClick={() => {
                setMovingDocIds(Array.from(selectedIds));
                setTargetMoveFolder('');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-slate-50"
            >
              <FolderInput className="h-3.5 w-3.5 text-[#4169E1]" />
              Move
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteIds(Array.from(selectedIds))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>
        )}
      </div>

      {/* Documents Table */}
      <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
              <tr>
                <th className="w-10 px-4 py-3">
                  <button type="button" onClick={toggleSelectAll} aria-label="Select all">
                    {selectedIds.size === filteredDocs.length && filteredDocs.length > 0 ? (
                      <CheckSquare className="h-4 w-4 text-[#4169E1]" />
                    ) : (
                      <Square className="h-4 w-4 text-[#94A3B8]" />
                    )}
                  </button>
                </th>
                <th className="px-3 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                  >
                    Document
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3">Folder</th>
                <th className="px-3 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('extension')}
                    className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                  >
                    Format
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('size_bytes')}
                    className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                  >
                    Size
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3 text-right">Chunks</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('created_at')}
                    className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                  >
                    Uploaded
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={9} className="px-4 py-3">
                      <div className="h-5 animate-pulse rounded bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : filteredDocs.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center">
                    <FileText className="mx-auto h-8 w-8 text-[#94A3B8]" />
                    <p className="mt-2 text-sm font-medium text-[#0F172A]">No documents match your filter</p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Upload PDF, DOCX, TXT, CSV, XLSX, PPTX, or Markdown files to populate the corpus.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredDocs.map((doc) => {
                  const isSelected = selectedIds.has(doc.id);
                  return (
                    <tr
                      key={doc.id}
                      className={`transition-colors hover:bg-[#F5F8FF]/60 ${
                        isSelected ? 'bg-[#F5F8FF]' : ''
                      }`}
                    >
                      <td className="px-4 py-2.5">
                        <button type="button" onClick={() => toggleSelect(doc.id)}>
                          {isSelected ? (
                            <CheckSquare className="h-4 w-4 text-[#4169E1]" />
                          ) : (
                            <Square className="h-4 w-4 text-[#94A3B8]" />
                          )}
                        </button>
                      </td>
                      <td className="max-w-[260px] px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleStarToggle(doc)}
                            className="shrink-0 text-slate-300 hover:text-amber-400"
                            title="Toggle star"
                          >
                            <Star
                              className={`h-3.5 w-3.5 ${
                                doc.is_starred ? 'fill-amber-400 text-amber-400' : ''
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => openPreview(doc.id)}
                            className="truncate text-left font-medium text-[#0F172A] hover:text-[#4169E1]"
                          >
                            {doc.name}
                          </button>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-[#475569]">
                        {doc.folder_name || 'Root'}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-xs uppercase text-[#475569]">
                        {doc.extension.replace('.', '')}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[#334155]">
                        {formatBytes(doc.size_bytes)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[#334155]">
                        {doc.chunk_count}
                      </td>
                      <td className="px-3 py-2.5 text-xs font-medium capitalize">
                        <span
                          className={
                            doc.status === 'indexed'
                              ? 'text-emerald-700'
                              : doc.status === 'failed'
                                ? 'text-red-600'
                                : 'text-[#4169E1]'
                          }
                        >
                          {doc.status}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-xs tabular-nums text-[#64748B]">
                        {formatDate(doc.created_at)}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openPreview(doc.id)}
                            className="rounded p-1.5 text-[#475569] hover:bg-slate-100 hover:text-[#4169E1]"
                            title="Preview & inspect chunks"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <a
                            href={`/api/documents/${doc.id}/download`}
                            className="rounded p-1.5 text-[#475569] hover:bg-slate-100 hover:text-[#4169E1]"
                            title="Download original file"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingDoc(doc);
                              setRenameValue(doc.name);
                            }}
                            className="rounded p-1.5 text-[#475569] hover:bg-slate-100 hover:text-[#4169E1]"
                            title="Rename"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setMovingDocIds([doc.id]);
                              setTargetMoveFolder(doc.folder_id || '');
                            }}
                            className="rounded p-1.5 text-[#475569] hover:bg-slate-100 hover:text-[#4169E1]"
                            title="Move to folder"
                          >
                            <FolderInput className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteIds([doc.id])}
                            className="rounded p-1.5 text-[#475569] hover:bg-red-50 hover:text-red-600"
                            title="Move to Recycle Bin"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Rename Modal */}
      {renamingDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl">
            <h3 className="text-base font-semibold text-[#0F172A]">Rename Document</h3>
            <input
              type="text"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="mt-3 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#4169E1] focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenamingDoc(null)}
                className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-xs font-medium text-[#334155]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRenameSubmit}
                className="rounded-lg bg-[#4169E1] px-4 py-2 text-xs font-medium text-white hover:bg-[#3154C4]"
              >
                Save Name
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Move Modal */}
      {movingDocIds && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl">
            <h3 className="text-base font-semibold text-[#0F172A]">
              Move {movingDocIds.length} Document{movingDocIds.length > 1 ? 's' : ''}
            </h3>
            <label className="mt-3 block text-xs font-medium text-[#475569]">
              Select Destination Folder
            </label>
            <select
              value={targetMoveFolder}
              onChange={(e) => setTargetMoveFolder(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm focus:border-[#4169E1] focus:outline-none"
            >
              <option value="">Root Workspace (Unfiled)</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMovingDocIds(null)}
                className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-xs font-medium text-[#334155]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBulkMoveSubmit}
                className="rounded-lg bg-[#4169E1] px-4 py-2 text-xs font-medium text-white hover:bg-[#3154C4]"
              >
                Move Here
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmDeleteIds)}
        title="Move to Recycle Bin"
        description={`Move ${confirmDeleteIds?.length || 0} selected document(s) to the Recycle Bin? You can restore them anytime.`}
        confirmLabel="Move to Trash"
        danger
        onConfirm={handleDeleteConfirmed}
        onCancel={() => setConfirmDeleteIds(null)}
      />
    </div>
  );
}
