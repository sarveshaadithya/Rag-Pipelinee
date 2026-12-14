import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, FileText, Folder, Layers, Star } from 'lucide-react';
import { api } from '../lib/api';
import { formatBytes, formatDate } from '../lib/format';
import { useWorkspace } from '../context/WorkspaceContext';
import type { CollectionItem, DocumentItem, FolderItem } from '../types';

export function KnowledgeBasePage() {
  const { openPreview, openUpload, refreshKey } = useWorkspace();
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [collections, setCollections] = useState<CollectionItem[]>([]);

  useEffect(() => {
    Promise.all([api.get('/folders'), api.get('/documents'), api.get('/collections')]).then(
      ([fRes, dRes, cRes]) => {
        setFolders(fRes.data.folders || []);
        setDocuments(dRes.data.documents || []);
        setCollections(cRes.data.collections || []);
      },
    );
  }, [refreshKey]);

  const favFolders = folders.filter((f) => f.is_favorite);
  const starredDocs = documents.filter((d) => d.is_starred);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-6 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A]">Knowledge Base & Quick Access</h1>
          <p className="mt-1 text-sm text-[#475569]">
            Curated access to favorite folders, starred source documents, and active vector collections.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link
            to="/folders"
            className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-sm font-medium text-[#334155] hover:bg-[#F5F8FF]"
          >
            Browse All Folders
          </Link>
          <button
            type="button"
            onClick={() => openUpload()}
            className="rounded-lg bg-[#4169E1] px-4 py-2 text-sm font-medium text-white hover:bg-[#3154C4]"
          >
            Add Knowledge
          </button>
        </div>
      </div>

      {/* Favourite Folders */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-semibold text-[#0F172A]">
            <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
            Favourite Folders
          </h2>
          <Link to="/folders" className="text-xs font-medium text-[#4169E1] hover:underline">
            Open Drive Explorer
          </Link>
        </div>
        {favFolders.length === 0 ? (
          <p className="text-sm text-[#64748B]">Star any folder in My Folders to pin it here.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {favFolders.map((f) => (
              <Link
                key={f.id}
                to={`/folders?folder=${f.id}`}
                className="flex items-center gap-3 rounded-lg border border-[#E2E8F0] p-3.5 transition-colors hover:border-[#4169E1] hover:bg-[#F5F8FF]/60"
              >
                <Folder className="h-5 w-5 shrink-0 text-[#4169E1]" />
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-[#0F172A]">{f.name}</div>
                  <div className="font-mono text-xs tabular-nums text-[#64748B]">
                    {f.file_count} files · {formatBytes(f.size_bytes)}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Starred Documents + Collections */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#0F172A]">
              <BookOpen className="h-4 w-4 text-[#4169E1]" />
              Starred Knowledge Sources
            </h2>
            <Link to="/documents" className="text-xs font-medium text-[#4169E1] hover:underline">
              All Documents
            </Link>
          </div>
          {starredDocs.length === 0 ? (
            <p className="text-sm text-[#64748B]">No starred documents yet.</p>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {starredDocs.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => openPreview(doc.id)}
                  className="flex w-full items-center justify-between py-2.5 text-left hover:bg-[#F8FAFC] px-2 -mx-2 rounded-lg"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <FileText className="h-4 w-4 shrink-0 text-[#4169E1]" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-[#0F172A]">{doc.name}</div>
                      <div className="text-xs text-[#64748B]">
                        {doc.folder_name || 'Root'} · {doc.chunk_count} chunks
                      </div>
                    </div>
                  </div>
                  <span className="ml-3 shrink-0 font-mono text-xs tabular-nums text-[#64748B]">
                    {formatDate(doc.updated_at)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#0F172A]">
              <Layers className="h-4 w-4 text-[#8B7CF6]" />
              Indexed Vector Collections
            </h2>
            <Link to="/collections" className="text-xs font-medium text-[#4169E1] hover:underline">
              Manage Collections
            </Link>
          </div>
          <div className="divide-y divide-[#E2E8F0]">
            {collections.map((c) => (
              <div key={c.id} className="py-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-semibold text-[#0F172A]">{c.name}</span>
                  <span className="font-mono text-xs tabular-nums text-[#4169E1]">
                    {c.vector_count} vectors · {c.doc_count} docs
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#475569]">{c.description}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
