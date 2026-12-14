import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import { api } from '../lib/api';
import { formatBytes } from '../lib/format';
import { useWorkspace } from '../context/WorkspaceContext';

interface AnalyticsPayload {
  uploadsByDay: Array<{ date: string; count: number; bytes: number }>;
  queriesByDay: Array<{ date: string; count: number; avg_latency: number; tokens: number }>;
  topDocuments: Array<{
    id: string;
    name: string;
    extension: string;
    access_count: number;
    chunk_count: number;
    size_bytes: number;
  }>;
  folderActivity: Array<{ id: string; name: string; file_count: number; size_bytes: number }>;
  pipelinePerf: { total: number; succeeded: number; avg_duration_ms: number };
  tokenStats: { total_tokens: number; avg_latency_ms: number };
}

export function AnalyticsPage() {
  const { refreshKey, openPreview } = useWorkspace();
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [dateRange, setDateRange] = useState<'7d' | '30d' | 'all'>('30d');

  useEffect(() => {
    api.get('/analytics').then((res) => setData(res.data));
  }, [refreshKey]);

  const filterByRange = <T extends { date: string }>(arr: T[]): T[] => {
    if (dateRange === 'all') return arr;
    const days = dateRange === '7d' ? 7 : 30;
    const cutoff = Date.now() - days * 86400_000;
    return arr.filter((item) => new Date(item.date).getTime() >= cutoff);
  };

  const uploads = filterByRange(data?.uploadsByDay || []).map((u) => ({
    ...u,
    label: u.date.slice(5),
  }));
  const queries = filterByRange(data?.queriesByDay || []).map((q) => ({
    ...q,
    label: q.date.slice(5),
    avg_latency: Math.round(q.avg_latency),
  }));

  const successRate =
    data?.pipelinePerf.total && data.pipelinePerf.total > 0
      ? ((data.pipelinePerf.succeeded / data.pipelinePerf.total) * 100).toFixed(1)
      : '100.0';

  const exportCsv = () => {
    if (!data) return;
    const rows = [
      ['Metric', 'Value'],
      ['Total Tokens Used', String(data.tokenStats.total_tokens)],
      ['Average Query Latency (ms)', String(Math.round(data.tokenStats.avg_latency_ms))],
      ['Pipeline Success Rate (%)', successRate],
      ['Average Ingestion Duration (ms)', String(Math.round(data.pipelinePerf.avg_duration_ms))],
      [],
      ['Top Document', 'Access Count', 'Chunks', 'Size (Bytes)'],
      ...data.topDocuments.map((d) => [d.name, String(d.access_count), String(d.chunk_count), String(d.size_bytes)]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rag-studio-analytics-${dateRange}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-5 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A]">Knowledge & AI Usage Analytics</h1>
          <p className="mt-0.5 text-sm text-[#475569]">
            Track upload velocity, retrieval frequency, token consumption, and pipeline reliability.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="flex items-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-xs">
            {(['7d', '30d', 'all'] as const).map((range) => (
              <button
                key={range}
                type="button"
                onClick={() => setDateRange(range)}
                className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                  dateRange === range ? 'bg-white text-[#4169E1] shadow-xs' : 'text-[#64748B]'
                }`}
              >
                {range === '7d' ? 'Last 7 Days' : range === '30d' ? 'Last 30 Days' : 'All Time'}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#4169E1] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#3154C4]"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs font-medium text-[#64748B]">Total Tokens Consumed</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
            {(data?.tokenStats.total_tokens || 0).toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs font-medium text-[#64748B]">Avg AI Response Time</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
            {Math.round(data?.tokenStats.avg_latency_ms || 0)} ms
          </div>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs font-medium text-[#64748B]">Pipeline Success Rate</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
            {successRate}%
          </div>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs font-medium text-[#64748B]">Avg Indexing Duration</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
            {Math.round(data?.pipelinePerf.avg_duration_ms || 0)} ms
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h2 className="mb-1 text-base font-semibold text-[#0F172A]">Document Uploads Over Time</h2>
          <p className="mb-4 text-xs text-[#64748B]">Daily documents ingested into vector storage</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={uploads} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Bar dataKey="count" name="Uploads" fill="#4169E1" radius={[5, 5, 0, 0]} maxBarSize={38} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h2 className="mb-1 text-base font-semibold text-[#0F172A]">AI Queries & Token Velocity</h2>
          <p className="mb-4 text-xs text-[#64748B]">Daily query throughput across RAG sessions</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={queries} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="count"
                  name="AI Queries"
                  stroke="#8B7CF6"
                  strokeWidth={2.2}
                  dot={{ r: 3.5, fill: '#8B7CF6' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Tables: Top Accessed Docs + Active Folders */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h2 className="mb-4 text-base font-semibold text-[#0F172A]">Most Retrieved & Accessed Documents</h2>
          <div className="divide-y divide-[#E2E8F0]">
            {(data?.topDocuments || []).map((doc) => (
              <div key={doc.id} className="flex items-center justify-between py-2.5 text-sm">
                <button
                  type="button"
                  onClick={() => openPreview(doc.id)}
                  className="min-w-0 truncate font-medium text-[#0F172A] hover:text-[#4169E1]"
                >
                  {doc.name}
                </button>
                <div className="ml-3 flex shrink-0 items-center gap-3 font-mono text-xs tabular-nums text-[#64748B]">
                  <span>{doc.access_count} hits</span>
                  <span>·</span>
                  <span>{doc.chunk_count} chunks</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h2 className="mb-4 text-base font-semibold text-[#0F172A]">Most Active Folders</h2>
          <div className="divide-y divide-[#E2E8F0]">
            {(data?.folderActivity || []).map((fld) => (
              <div key={fld.id} className="flex items-center justify-between py-2.5 text-sm">
                <span className="truncate font-medium text-[#0F172A]">{fld.name}</span>
                <div className="ml-3 flex shrink-0 items-center gap-3 font-mono text-xs tabular-nums text-[#64748B]">
                  <span>{fld.file_count} files</span>
                  <span>·</span>
                  <span>{formatBytes(fld.size_bytes)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
