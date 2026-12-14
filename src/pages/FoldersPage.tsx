import { useEffect, useMemo, useState, type DragEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckSquare,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  Grid,
  Home,
  List,
  Search,
  Square,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { formatBytes, formatDate } from '../lib/format';
import { useWorkspace } from '../context/WorkspaceContext';
import { ConfirmModal } from '../components/ConfirmModal';
import type { DocumentItem, FolderItem } from '../types';

export function FoldersPage() {
  const { openUpload, openPreview, refreshKey, triggerRefresh, notify } = useWorkspace();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentFolderId = searchParams.get('folder') || null;

  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [search, setSearch] = useState('');
  const [selectedDocs, setSelectedDocs] = useState<Set<string>>(new Set());

  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const [renamingFolder, setRenamingFolder] = useState<FolderItem | null>(null);
  const [renameFolderVal, setRenameFolderVal] = useState('');

  const [movingFolder, setMovingFolder] = useState<FolderItem | null>(null);
  const [targetParentFolder, setTargetParentFolder] = useState('');

  const [confirmDeleteFolder, setConfirmDeleteFolder] = useState<FolderItem | null>(null);
  const [dragDocId, setDragDocId] = useState<string | null>(null);
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.get('/folders'), api.get('/documents')]).then(([fRes, dRes]) => {
      setFolders(fRes.data.folders || []);
      setDocuments(dRes.data.documents || []);
    });
  }, [refreshKey]);

  const setCurrentFolder = (id: string | null) => {
    setSelectedDocs(new Set());
    if (id) setSearchParams({ folder: id });
    else setSearchParams({});
  };

  // Breadcrumb path
  const breadcrumbs = useMemo(() => {
    const map = new Map(folders.map((f) => [f.id, f]));
    const trail: FolderItem[] = [];
    let cursor = currentFolderId ? map.get(currentFolderId) : undefined;
    let guard = 0;
    while (cursor && guard < 20) {
      trail.unshift(cursor);
      cursor = cursor.parent_id ? map.get(cursor.parent_id) : undefined;
      guard++;
    }
    return trail;
  }, [folders, currentFolderId]);

  const visibleFolders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return folders.filter((f) => {
      if (q) return f.name.toLowerCase().includes(q);
      return (f.parent_id || null) === currentFolderId;
    });
  }, [folders, currentFolderId, search]);

  const visibleDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((d) => {
      if (q) return d.name.toLowerCase().includes(q);
      return (d.folder_id || null) === currentFolderId;
    });
  }, [documents, currentFolderId, search]);

  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    try {
      await api.post('/folders', {
        name: newFolderName.trim(),
        parent_id: currentFolderId,
      });
      notify(`Created folder "${newFolderName.trim()}"`, 'success');
      setNewFolderName('');
      setNewFolderOpen(false);
      triggerRefresh();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  const handleRenameFolder = async () => {
    if (!renamingFolder || !renameFolderVal.trim()) return;
    try {
      await api.patch(`/folders/${renamingFolder.id}`, { name: renameFolderVal.trim() });
      notify('Folder renamed.', 'success');
      setRenamingFolder(null);
      triggerRefresh();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  const handleMoveFolder = async () => {
    if (!movingFolder) return;
    try {
      await api.patch(`/folders/${movingFolder.id}`, {
        parent_id: targetParentFolder || null,
      });
      notify('Folder moved.', 'success');
      setMovingFolder(null);
      triggerRefresh();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  const handleDeleteFolder = async () => {
    if (!confirmDeleteFolder) return;
    try {
      await api.delete(`/folders/${confirmDeleteFolder.id}`);
      notify(`Moved folder "${confirmDeleteFolder.name}" to Recycle Bin.`, 'success');
      if (currentFolderId === confirmDeleteFolder.id) {
        setCurrentFolder(confirmDeleteFolder.parent_id);
      }
      setConfirmDeleteFolder(null);
      triggerRefresh();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  const handleToggleFavorite = async (folder: FolderItem) => {
    await api.patch(`/folders/${folder.id}`, { is_favorite: !folder.is_favorite });
    triggerRefresh();
  };

  const handleCopyDoc = async (doc: DocumentItem) => {
    try {
      await api.post(`/documents/${doc.id}/copy`, { folder_id: currentFolderId });
      notify(`Copied "${doc.name}".`, 'success');
      triggerRefresh();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  const handleDropOnFolder = async (e: DragEvent, folderId: string) => {
    e.preventDefault();
    setDragOverFolderId(null);
    if (dragDocId) {
      try {
        await api.patch(`/documents/${dragDocId}`, { folder_id: folderId });
        notify('Moved document into folder.', 'success');
        setDragDocId(null);
        triggerRefresh();
      } catch (err) {
        notify(getErrorMessage(err), 'error');
      }
    }
  };

  const handleBulkDeleteDocs = async () => {
    if (selectedDocs.size === 0) return;
    await api.post('/documents/bulk', { ids: Array.from(selectedDocs), action: 'delete' });
    notify(`Moved ${selectedDocs.size} file(s) to Recycle Bin.`, 'success');
    setSelectedDocs(new Set());
    triggerRefresh();
  };

  const toggleDocSelect = (id: string) => {
    setSelectedDocs((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-5 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A]">My Folders & Drive Workspace</h1>
          <p className="mt-0.5 text-sm text-[#475569]">
            Organize nested knowledge folders, drag-and-drop documents, and upload directly into directories.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setNewFolderName('');
              setNewFolderOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm font-medium text-[#0F172A] hover:bg-[#F5F8FF]"
          >
            <FolderPlus className="h-4 w-4 text-[#4169E1]" />
            New Folder
          </button>
          <button
            type="button"
            onClick={() => openUpload(currentFolderId)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#4169E1] px-4 py-2 text-sm font-medium text-white hover:bg-[#3154C4]"
          >
            <Upload className="h-4 w-4" />
            Upload Here
          </button>
        </div>
      </div>

      {/* Breadcrumb + Search + View Switch */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 sm:flex-row sm:items-center">
        <nav className="flex flex-wrap items-center gap-1 text-sm">
          <button
            type="button"
            onClick={() => setCurrentFolder(null)}
            className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium transition-colors ${
              !currentFolderId
                ? 'bg-[#F5F8FF] text-[#4169E1]'
                : 'text-[#475569] hover:bg-slate-100 hover:text-[#0F172A]'
            }`}
          >
            <Home className="h-3.5 w-3.5" />
            RAG Studio
          </button>
          {breadcrumbs.map((b) => (
            <div key={b.id} className="flex items-center gap-1">
              <ChevronRight className="h-3.5 w-3.5 text-[#94A3B8]" />
              <button
                type="button"
                onClick={() => setCurrentFolder(b.id)}
                className={`rounded-md px-2 py-1 font-medium transition-colors ${
                  b.id === currentFolderId
                    ? 'bg-[#F5F8FF] text-[#4169E1]'
                    : 'text-[#475569] hover:bg-slate-100 hover:text-[#0F172A]'
                }`}
              >
                {b.name}
              </button>
            </div>
          ))}
        </nav>

        <div className="flex items-center gap-2.5">
          {selectedDocs.size > 0 && (
            <button
              type="button"
              onClick={handleBulkDeleteDocs}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete ({selectedDocs.size})
            </button>
          )}
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#64748B]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter folders & files..."
              className="w-48 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 pl-8 pr-3 text-xs text-[#0F172A] focus:border-[#4169E1] focus:bg-white focus:outline-none"
            />
          </div>
          <div className="flex items-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`rounded-md p-1.5 ${
                viewMode === 'grid' ? 'bg-white text-[#4169E1] shadow-xs' : 'text-[#64748B]'
              }`}
              aria-label="Grid view"
            >
              <Grid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`rounded-md p-1.5 ${
                viewMode === 'list' ? 'bg-white text-[#4169E1] shadow-xs' : 'text-[#64748B]'
              }`}
              aria-label="List view"
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Folders Section */}
      {visibleFolders.length > 0 && (
        <div>
          <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
            Folders ({visibleFolders.length})
          </h2>
          {viewMode === 'grid' ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {visibleFolders.map((folder) => (
                <div
                  key={folder.id}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverFolderId(folder.id);
                  }}
                  onDragLeave={() => setDragOverFolderId(null)}
                  onDrop={(e) => handleDropOnFolder(e, folder.id)}
                  className={`group rounded-xl border bg-white p-4 transition-colors ${
                    dragOverFolderId === folder.id
                      ? 'border-[#4169E1] bg-[#F5F8FF]'
                      : 'border-[#E2E8F0] hover:border-[#4169E1]/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setCurrentFolder(folder.id)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F5F8FF] text-[#4169E1]">
                        <Folder className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-[#0F172A] group-hover:text-[#4169E1]">
                          {folder.name}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#64748B]">
                          <span className="font-mono tabular-nums">{folder.file_count} files</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{formatBytes(folder.size_bytes)}</span>
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleFavorite(folder)}
                      className="rounded p-1 text-slate-300 hover:text-amber-400"
                      title="Favorite folder"
                    >
                      <Star
                        className={`h-3.5 w-3.5 ${
                          folder.is_favorite ? 'fill-amber-400 text-amber-400' : ''
                        }`}
                      />
                    </button>
                  </div>

                  <div className="mt-3 flex items-center justify-end gap-1 border-t border-[#F1F5F9] pt-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingFolder(folder);
                        setRenameFolderVal(folder.name);
                      }}
                      className="rounded p-1 text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A]"
                      title="Rename folder"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMovingFolder(folder);
                        setTargetParentFolder(folder.parent_id || '');
                      }}
                      className="rounded p-1 text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A]"
                      title="Move folder"
                    >
                      <FolderInput className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteFolder(folder)}
                      className="rounded p-1 text-[#64748B] hover:bg-red-50 hover:text-red-600"
                      title="Delete folder"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white divide-y divide-[#E2E8F0]">
              {visibleFolders.map((folder) => (
                <div
                  key={folder.id}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverFolderId(folder.id);
                  }}
                  onDragLeave={() => setDragOverFolderId(null)}
                  onDrop={(e) => handleDropOnFolder(e, folder.id)}
                  className={`flex items-center justify-between px-4 py-3 hover:bg-[#F5F8FF]/60 ${
                    dragOverFolderId === folder.id ? 'bg-[#F5F8FF]' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setCurrentFolder(folder.id)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <Folder className="h-4 w-4 shrink-0 text-[#4169E1]" />
                    <span className="truncate text-sm font-medium text-[#0F172A]">{folder.name}</span>
                  </button>
                  <div className="flex items-center gap-6 text-xs text-[#64748B]">
                    <span className="font-mono tabular-nums">{folder.file_count} files</span>
                    <span className="w-20 text-right font-mono tabular-nums">
                      {formatBytes(folder.size_bytes)}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingFolder(folder);
                          setRenameFolderVal(folder.name);
                        }}
                        className="rounded p-1 hover:bg-slate-100"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteFolder(folder)}
                        className="rounded p-1 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Files Section */}
      <div>
        <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
          Files in Current Directory ({visibleDocs.length})
        </h2>
        {visibleDocs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white p-10 text-center">
            <FileText className="mx-auto h-8 w-8 text-[#94A3B8]" />
            <p className="mt-2 text-sm font-medium text-[#0F172A]">This folder has no files yet</p>
            <p className="mt-1 text-xs text-[#64748B]">
              Upload documents directly here or create nested subfolders to organize your knowledge base.
            </p>
            <button
              type="button"
              onClick={() => openUpload(currentFolderId)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#4169E1] px-4 py-2 text-xs font-medium text-white hover:bg-[#3154C4]"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload to Folder
            </button>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {visibleDocs.map((doc) => {
              const checked = selectedDocs.has(doc.id);
              return (
                <div
                  key={doc.id}
                  draggable
                  onDragStart={() => setDragDocId(doc.id)}
                  onDragEnd={() => setDragDocId(null)}
                  className={`rounded-xl border bg-white p-4 transition-colors ${
                    checked ? 'border-[#4169E1] bg-[#F5F8FF]/50' : 'border-[#E2E8F0] hover:border-[#4169E1]/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => openPreview(doc.id)}
                      className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F8FAFC] font-mono text-[11px] font-semibold uppercase text-[#4169E1] border border-[#E2E8F0]">
                        {doc.extension.replace('.', '')}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-[#0F172A] hover:text-[#4169E1]">
                          {doc.name}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#64748B]">
                          <span className="font-mono tabular-nums">{formatBytes(doc.size_bytes)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{doc.chunk_count} chunks</span>
                        </div>
                      </div>
                    </button>
                    <button type="button" onClick={() => toggleDocSelect(doc.id)}>
                      {checked ? (
                        <CheckSquare className="h-4 w-4 text-[#4169E1]" />
                      ) : (
                        <Square className="h-4 w-4 text-[#CBD5E1] hover:text-[#94A3B8]" />
                      )}
                    </button>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-[#F1F5F9] pt-2.5 text-xs text-[#64748B]">
                    <span className="font-mono tabular-nums">{formatDate(doc.created_at)}</span>
                    <div className="flex items-center gap-1">
                      <a
                        href={`/api/documents/${doc.id}/download`}
                        className="rounded p-1 hover:bg-slate-100 hover:text-[#4169E1]"
                        title="Download"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyDoc(doc)}
                        className="rounded p-1 hover:bg-slate-100 hover:text-[#4169E1]"
                        title="Duplicate file"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white divide-y divide-[#E2E8F0]">
            {visibleDocs.map((doc) => {
              const checked = selectedDocs.has(doc.id);
              return (
                <div
                  key={doc.id}
                  draggable
                  onDragStart={() => setDragDocId(doc.id)}
                  onDragEnd={() => setDragDocId(null)}
                  className="flex items-center justify-between px-4 py-2.5 hover:bg-[#F5F8FF]/60"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <button type="button" onClick={() => toggleDocSelect(doc.id)}>
                      {checked ? (
                        <CheckSquare className="h-4 w-4 text-[#4169E1]" />
                      ) : (
                        <Square className="h-4 w-4 text-[#94A3B8]" />
                      )}
                    </button>
                    <FileText className="h-4 w-4 shrink-0 text-[#4169E1]" />
                    <button
                      type="button"
                      onClick={() => openPreview(doc.id)}
                      className="truncate text-sm font-medium text-[#0F172A] hover:text-[#4169E1]"
                    >
                      {doc.name}
                    </button>
                  </div>
                  <div className="flex items-center gap-5 text-xs text-[#64748B]">
                    <span className="font-mono uppercase">{doc.extension.replace('.', '')}</span>
                    <span className="w-16 text-right font-mono tabular-nums">
                      {formatBytes(doc.size_bytes)}
                    </span>
                    <div className="flex items-center gap-1">
                      <a
                        href={`/api/documents/${doc.id}/download`}
                        className="rounded p-1 hover:bg-slate-100"
                        title="Download"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyDoc(doc)}
                        className="rounded p-1 hover:bg-slate-100"
                        title="Copy"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Folder Modal */}
      {newFolderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl">
            <h3 className="text-base font-semibold text-[#0F172A]">Create New Folder</h3>
            <p className="mt-1 text-xs text-[#64748B]">
              Parent:{' '}
              {breadcrumbs.length > 0 ? breadcrumbs[breadcrumbs.length - 1].name : 'RAG Studio Root'}
            </p>
            <input
              type="text"
              autoFocus
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreateFolder()}
              placeholder="e.g. Transformer Research Papers"
              className="mt-3 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#4169E1] focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewFolderOpen(false)}
                className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-xs font-medium text-[#334155]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateFolder}
                className="rounded-lg bg-[#4169E1] px-4 py-2 text-xs font-medium text-white hover:bg-[#3154C4]"
              >
                Create Folder
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rename Folder Modal */}
      {renamingFolder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl">
            <h3 className="text-base font-semibold text-[#0F172A]">Rename Folder</h3>
            <input
              type="text"
              value={renameFolderVal}
              onChange={(e) => setRenameFolderVal(e.target.value)}
              className="mt-3 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#4169E1] focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenamingFolder(null)}
                className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-xs font-medium text-[#334155]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRenameFolder}
                className="rounded-lg bg-[#4169E1] px-4 py-2 text-xs font-medium text-white hover:bg-[#3154C4]"
              >
                Save Name
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Move Folder Modal */}
      {movingFolder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl">
            <h3 className="text-base font-semibold text-[#0F172A]">Move Folder "{movingFolder.name}"</h3>
            <select
              value={targetParentFolder}
              onChange={(e) => setTargetParentFolder(e.target.value)}
              className="mt-3 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm"
            >
              <option value="">RAG Studio Root</option>
              {folders
                .filter((f) => f.id !== movingFolder.id)
                .map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
            </select>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMovingFolder(null)}
                className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-xs font-medium text-[#334155]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleMoveFolder}
                className="rounded-lg bg-[#4169E1] px-4 py-2 text-xs font-medium text-white hover:bg-[#3154C4]"
              >
                Move Folder
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmDeleteFolder)}
        title="Delete Folder"
        description={`Move folder "${confirmDeleteFolder?.name}" and its direct documents to Recycle Bin?`}
        confirmLabel="Move to Trash"
        danger
        onConfirm={handleDeleteFolder}
        onCancel={() => setConfirmDeleteFolder(null)}
      />
    </div>
  );
}
