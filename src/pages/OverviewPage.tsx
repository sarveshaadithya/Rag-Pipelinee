import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
  Cpu,
  FileText,
  FolderOpen,
  GitBranch,
  HardDrive,
  MessageSquare,
  Plus,
  Sparkles,
  Upload,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatBytes, formatRelative } from '../lib/format';
import { useWorkspace } from '../context/WorkspaceContext';
import type { ActivityLog, DocumentItem } from '../types';

interface OverviewResponse {
  metrics: {
    totalDocuments: number;
    indexedDocuments: number;
    failedDocuments: number;
    processingDocuments: number;
    totalFolders: number;
    totalEmbeddings: number;
    totalQueries: number;
    aiAccuracyPct: number;
    activePipelines: number;
    storageUsedBytes: number;
    storageQuotaBytes: number;
    avgLatencyMs: number;
  };
  recentDocs: DocumentItem[];
  recentActivities: ActivityLog[];
  charts: {
    docsByDay: Array<{ date: string; uploads: number; chunks: number }>;
    statusBreakdown: Array<{ name: string; value: number }>;
    queriesByDay: Array<{ date: string; queries: number; avg_latency: number }>;
    storageByExt: Array<{ ext: string; count: number; bytes: number }>;
  };
}

const STATUS_COLORS: Record<string, string> = {
  indexed: '#4169E1',
  pending: '#8B7CF6',
  extracting: '#0EA5E9',
  chunking: '#0EA5E9',
  embedding: '#8B7CF6',
  failed: '#DC2626',
};

export function OverviewPage() {
  const { openUpload, openPreview, refreshKey } = useWorkspace();
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .get('/overview')
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, [refreshKey]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl border border-[#E2E8F0] bg-white p-5" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="h-72 animate-pulse rounded-xl border border-[#E2E8F0] bg-white p-5" />
          <div className="h-72 animate-pulse rounded-xl border border-[#E2E8F0] bg-white p-5" />
        </div>
      </div>
    );
  }

  const m = data?.metrics;
  const storagePct = m ? Math.min(100, Math.max(2, (m.storageUsedBytes / m.storageQuotaBytes) * 100)) : 0;

  // Build continuous 7-day knowledge growth series from docsByDay
  const growthSeries = (() => {
    const raw = data?.charts.docsByDay || [];
    let running = 0;
    return raw.map((d) => {
      running += d.chunks;
      return { date: d.date.slice(5), uploads: d.uploads, cumulativeChunks: running };
    });
  })();

  const querySeries = (data?.charts.queriesByDay || []).map((q) => ({
    date: q.date.slice(5),
    queries: q.queries,
    latency: Math.round(q.avg_latency),
  }));

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-6 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            Knowledge Operations Overview
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Monitor document ingestion, LangChain chunk indexing, vector embeddings, and grounded RAG queries.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2.5">
          <Link
            to="/chat"
            className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-medium text-[#0F172A] transition-colors hover:bg-[#F5F8FF] whitespace-nowrap"
          >
            <MessageSquare className="h-4 w-4 text-[#4169E1]" />
            Ask AI Assistant
          </Link>
          <button
            type="button"
            onClick={() => openUpload()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#4169E1] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#3154C4] whitespace-nowrap"
          >
            <Upload className="h-4 w-4" />
            Upload Files
          </button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>Uploaded Documents</span>
            <FileText className="h-4 w-4 text-[#4169E1]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
            {m?.totalDocuments ?? 0}
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-xs text-[#475569]">
            <span className="font-mono tabular-nums text-emerald-700">{m?.indexedDocuments ?? 0} indexed</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{m?.totalFolders ?? 0} folders</span>
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>Vector Embeddings</span>
            <Cpu className="h-4 w-4 text-[#8B7CF6]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
            {m?.totalEmbeddings.toLocaleString() ?? 0}
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-xs text-[#475569]">
            <span>{m?.activePipelines ?? 1} active collections</span>
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>Total AI Queries</span>
            <MessageSquare className="h-4 w-4 text-[#4169E1]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
            {m?.totalQueries ?? 0}
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-xs text-[#475569]">
            <span className="font-mono tabular-nums">Avg {m?.avgLatencyMs ?? 0} ms response</span>
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>AI Faithfulness Score</span>
            <Sparkles className="h-4 w-4 text-[#8B7CF6]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
            {m?.aiAccuracyPct ?? 94}%
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-xs text-[#475569]">
            <span>Grounded citation verification</span>
          </div>
        </div>
      </div>

      {/* Interactive Charts Row 1 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Knowledge Base Growth & Upload Statistics */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                Knowledge Base Growth & Chunk Indexing
              </h2>
              <p className="text-xs text-[#64748B]">
                Cumulative indexed vector chunks and daily document uploads
              </p>
            </div>
            <Link
              to="/analytics"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#4169E1] hover:underline"
            >
              Full Analytics
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={growthSeries} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="chunksFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4169E1" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#4169E1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="cumulativeChunks"
                  name="Cumulative Chunks"
                  stroke="#4169E1"
                  strokeWidth={2}
                  fill="url(#chunksFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Document Processing Status Breakdown */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">Processing Status</h2>
              <p className="text-xs text-[#64748B]">Pipeline indexing state across documents</p>
            </div>
            <GitBranch className="h-4 w-4 text-[#4169E1]" />
          </div>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data?.charts.statusBreakdown || []}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={72}
                  paddingAngle={3}
                >
                  {(data?.charts.statusBreakdown || []).map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={STATUS_COLORS[entry.name] || '#4169E1'}
                    />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 space-y-1.5 border-t border-[#E2E8F0] pt-3">
            {(data?.charts.statusBreakdown || []).map((entry) => (
              <div key={entry.name} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 capitalize text-[#334155]">
                  <span
                    className="h-2.5 w-2.5 rounded-xs"
                    style={{ backgroundColor: STATUS_COLORS[entry.name] || '#4169E1' }}
                  />
                  {entry.name}
                </span>
                <span className="font-mono font-medium tabular-nums text-[#0F172A]">
                  {entry.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive Charts Row 2: AI Query Analytics & Storage Usage */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">AI Query & Usage Analytics</h2>
              <p className="text-xs text-[#64748B]">Daily RAG questions answered across sessions</p>
            </div>
            <Link
              to="/evaluation"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#4169E1] hover:underline"
            >
              Evaluation Suite
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={querySeries} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="queries" name="AI Queries" fill="#8B7CF6" radius={[6, 6, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Storage Usage Card */}
        <div className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#0F172A]">Storage Usage</h2>
              <HardDrive className="h-4 w-4 text-[#4169E1]" />
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Local disk uploads & SQLite vector index
            </p>
            <div className="mt-4 flex items-baseline justify-between">
              <span className="font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
                {formatBytes(m?.storageUsedBytes || 0)}
              </span>
              <span className="font-mono text-xs tabular-nums text-[#64748B]">
                of {formatBytes(m?.storageQuotaBytes || 104857600)}
              </span>
            </div>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
              <div
                className="h-full rounded-full bg-[#4169E1]"
                style={{ width: `${storagePct}%` }}
              />
            </div>

            <div className="mt-5 space-y-2 border-t border-[#E2E8F0] pt-4">
              <div className="text-xs font-medium text-[#64748B]">Breakdown by Format</div>
              {(data?.charts.storageByExt || []).slice(0, 5).map((item) => (
                <div key={item.ext} className="flex items-center justify-between text-xs">
                  <span className="font-mono uppercase text-[#334155]">
                    {item.ext.replace('.', '')} ({item.count})
                  </span>
                  <span className="font-mono tabular-nums text-[#0F172A]">
                    {formatBytes(item.bytes)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <Link
            to="/folders"
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F5F8FF] px-3 py-2 text-xs font-medium text-[#4169E1] hover:bg-[#EEF2FF]"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            Manage Folders
          </Link>
        </div>
      </div>

      {/* Bottom Split: Recently Uploaded Files + Recent Activities */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recently Uploaded Files */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#0F172A]">Recently Uploaded Files</h2>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => openUpload()}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#4169E1] hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                Add File
              </button>
              <Link to="/documents" className="text-xs font-medium text-[#64748B] hover:text-[#0F172A]">
                View All
              </Link>
            </div>
          </div>
          <div className="divide-y divide-[#E2E8F0]">
            {(data?.recentDocs || []).map((doc) => (
              <div
                key={doc.id}
                onClick={() => openPreview(doc.id)}
                className="flex cursor-pointer items-center justify-between gap-3 py-2.5 transition-colors hover:bg-[#F8FAFC] px-2 -mx-2 rounded-lg"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-[#0F172A]">{doc.name}</div>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-[#64748B]">
                    <span>{doc.folder_name || 'Root'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatBytes(doc.size_bytes)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{doc.chunk_count} chunks</span>
                  </div>
                </div>
                <span
                  className={`shrink-0 text-xs font-medium capitalize ${
                    doc.status === 'indexed'
                      ? 'text-emerald-700'
                      : doc.status === 'failed'
                        ? 'text-red-600'
                        : 'text-[#4169E1]'
                  }`}
                >
                  {doc.status}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Activities */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#0F172A]">Recent Activities</h2>
            <Link to="/logs" className="text-xs font-medium text-[#4169E1] hover:underline">
              All Activity Logs
            </Link>
          </div>
          <div className="divide-y divide-[#E2E8F0]">
            {(data?.recentActivities || []).map((act) => (
              <div key={act.id} className="flex items-start justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#0F172A]">{act.action}</div>
                  <p className="mt-0.5 truncate text-xs text-[#475569]">{act.details}</p>
                </div>
                <span className="shrink-0 font-mono text-xs tabular-nums text-[#64748B]">
                  {formatRelative(act.created_at)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
