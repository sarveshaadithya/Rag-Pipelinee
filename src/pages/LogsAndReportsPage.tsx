import { useEffect, useState } from 'react';
import { Download, Printer, Search } from 'lucide-react';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { useWorkspace } from '../context/WorkspaceContext';
import type { ActivityLog } from '../types';

export function LogsAndReportsPage({ mode = 'logs' }: { mode?: 'logs' | 'reports' }) {
  const { refreshKey } = useWorkspace();
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [category, setCategory] = useState('all');
  const [level, setLevel] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    api
      .get('/logs', { params: { category, level, q: search } })
      .then((res) => setLogs(res.data.logs || []));
  }, [refreshKey, category, level, search]);

  const exportCsv = () => {
    const header = ['Timestamp', 'Category', 'Level', 'Action', 'Details'];
    const rows = logs.map((l) => [l.created_at, l.category, l.level, l.action, l.details]);
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rag-studio-${mode}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-5 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A]">
            {mode === 'reports' ? 'Executive Reports & Audit Export' : 'System Activity & Pipeline Logs'}
          </h1>
          <p className="mt-0.5 text-sm text-[#475569]">
            Audit document uploads, folder operations, AI queries, pipeline stages, and export CSV/PDF reports.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F5F8FF]"
          >
            <Printer className="h-3.5 w-3.5 text-[#4169E1]" />
            Print / Save PDF
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#4169E1] px-4 py-2 text-xs font-medium text-white hover:bg-[#3154C4]"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search activity actions or details..."
            className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-2 pl-9 pr-3 text-sm focus:border-[#4169E1] focus:bg-white focus:outline-none"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#334155]"
        >
          <option value="all">All Categories</option>
          <option value="upload">Uploads</option>
          <option value="folder">Folders</option>
          <option value="chat">AI Chat Queries</option>
          <option value="pipeline">Pipeline Runs</option>
          <option value="vector">Vector DB</option>
          <option value="evaluation">Evaluations</option>
          <option value="error">Errors</option>
        </select>
        <select
          value={level}
          onChange={(e) => setLevel(e.target.value)}
          className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#334155]"
        >
          <option value="all">All Severities</option>
          <option value="info">Info</option>
          <option value="success">Success</option>
          <option value="warning">Warning</option>
          <option value="error">Error</option>
        </select>
      </div>

      {/* Log Table */}
      <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-3 py-3">Category</th>
                <th className="px-3 py-3">Level</th>
                <th className="px-3 py-3">Action</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-xs text-[#64748B]">
                    No activity logs match your filters.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#F8FAFC]">
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs tabular-nums text-[#64748B]">
                      {formatDateTime(log.created_at)}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs capitalize text-[#334155]">
                      {log.category}
                    </td>
                    <td className="px-3 py-2.5 text-xs font-medium capitalize">
                      <span
                        className={
                          log.level === 'error'
                            ? 'text-red-600'
                            : log.level === 'warning'
                              ? 'text-amber-700'
                              : log.level === 'success'
                                ? 'text-emerald-700'
                                : 'text-[#4169E1]'
                        }
                      >
                        {log.level}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-medium text-[#0F172A]">{log.action}</td>
                    <td className="px-4 py-2.5 text-xs text-[#475569]">{log.details}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
