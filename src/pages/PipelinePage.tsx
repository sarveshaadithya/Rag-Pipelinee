import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  Database,
  FileSearch,
  FileText,
  Filter,
  GitBranch,
  MessageSquareText,
  Scissors,
  Sparkles,
  Upload,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { useWorkspace } from '../context/WorkspaceContext';
import type { PipelineRun } from '../types';

const PIPELINE_STAGES = [
  { num: 1, name: 'Document Upload', desc: 'Multi-format file validation', icon: Upload, group: 'Ingestion' },
  { num: 2, name: 'Document Extraction', desc: 'PDF, DOCX, XLSX, PPTX parsers', icon: FileText, group: 'Ingestion' },
  { num: 3, name: 'Text Cleaning', desc: 'Normalize spacing & encoding', icon: Filter, group: 'Ingestion' },
  { num: 4, name: 'Text Chunking', desc: 'LangChain recursive splitter', icon: Scissors, group: 'Ingestion' },
  { num: 5, name: 'Embedding Generation', desc: 'Dense semantic vectors', icon: Cpu, group: 'Indexing' },
  { num: 6, name: 'ChromaDB Vector Storage', desc: 'Cosine similarity collection', icon: Database, group: 'Indexing' },
  { num: 7, name: 'Similarity Search', desc: 'Hybrid Top-K retrieval', icon: FileSearch, group: 'Retrieval' },
  { num: 8, name: 'Context Retrieval', desc: 'Rank & assemble source chunks', icon: GitBranch, group: 'Retrieval' },
  { num: 9, name: 'Groq / Gemini LLM Generation', desc: 'Low-latency inference', icon: Sparkles, group: 'Generation' },
  { num: 10, name: 'Final Answer with Citations', desc: 'Grounded markdown + refs', icon: MessageSquareText, group: 'Generation' },
];

export function PipelinePage() {
  const { refreshKey, openUpload } = useWorkspace();
  const [runs, setRuns] = useState<PipelineRun[]>([]);
  const [stats, setStats] = useState({
    total_runs: 0,
    completed_runs: 0,
    failed_runs: 0,
    avg_duration_ms: 0,
    total_chunks_processed: 0,
  });
  const [config, setConfig] = useState<Record<string, string>>({});
  const [selectedRun, setSelectedRun] = useState<PipelineRun | null>(null);

  useEffect(() => {
    api.get('/pipeline').then((res) => {
      const list: PipelineRun[] = res.data.runs || [];
      setRuns(list);
      setStats(res.data.stats || {});
      setConfig(res.data.config || {});
      if (list.length > 0 && !selectedRun) setSelectedRun(list[0]);
    });
  }, [refreshKey]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-5 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A]">RAG Pipeline Architecture & Monitor</h1>
          <p className="mt-0.5 text-sm text-[#475569]">
            End-to-end 10-stage ingestion, LangChain chunking, vector storage, retrieval, and LLM generation trace.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/settings"
            className="rounded-lg border border-[#E2E8F0] px-3.5 py-2 text-xs font-medium text-[#334155] hover:bg-[#F5F8FF]"
          >
            Configure Pipeline
          </Link>
          <button
            type="button"
            onClick={() => openUpload()}
            className="rounded-lg bg-[#4169E1] px-4 py-2 text-xs font-medium text-white hover:bg-[#3154C4]"
          >
            Trigger Ingestion Run
          </button>
        </div>
      </div>

      {/* Pipeline KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs font-medium text-[#64748B]">Total Executions</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
            {stats.total_runs || 0}
          </div>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs font-medium text-[#64748B]">Chunks Generated</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
            {stats.total_chunks_processed || 0}
          </div>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs font-medium text-[#64748B]">Avg Pipeline Latency</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
            {Math.round(stats.avg_duration_ms || 0)} ms
          </div>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs font-medium text-[#64748B]">Active Chunk Config</div>
          <div className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-[#4169E1]">
            {config.chunk_size || 800} / {config.chunk_overlap || 120}
          </div>
        </div>
      </div>

      {/* Visual 10-Stage Flow Diagram */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#0F172A]">10-Stage RAG Data Flow</h2>
          <span className="font-mono text-xs text-[#64748B]">
            Model: {config.llm_model || 'gemini-4-hydrogen'} · Top-K: {config.top_k || 5}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {PIPELINE_STAGES.map((st, idx) => {
            const Icon = st.icon;
            const runStage = selectedRun?.stages?.find((rs) => rs.stageNumber === st.num);
            const isFailed = runStage?.status === 'failed';
            const isCompleted = runStage?.status === 'completed';

            return (
              <div
                key={st.num}
                className={`relative flex flex-col justify-between rounded-xl border p-3.5 transition-colors ${
                  isFailed
                    ? 'border-red-300 bg-red-50/50'
                    : isCompleted
                      ? 'border-[#4169E1]/40 bg-[#F5F8FF]/60'
                      : 'border-[#E2E8F0] bg-white'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] font-semibold text-[#4169E1]">
                      Stage {String(st.num).padStart(2, '0')}
                    </span>
                    <span className="text-[11px] text-[#64748B]">{st.group}</span>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white border border-[#E2E8F0] text-[#4169E1]">
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div className="text-xs font-semibold text-[#0F172A] leading-snug">
                      {st.name}
                    </div>
                  </div>
                  <p className="mt-1.5 text-[11px] text-[#475569]">{st.desc}</p>
                </div>

                {runStage && (
                  <div className="mt-2.5 border-t border-[#E2E8F0] pt-2 text-[11px] text-[#334155]">
                    <div className="flex items-center justify-between font-mono tabular-nums">
                      <span className={isFailed ? 'text-red-600' : 'text-emerald-700'}>
                        {runStage.status}
                      </span>
                      <span>{runStage.durationMs} ms</span>
                    </div>
                  </div>
                )}

                {idx < PIPELINE_STAGES.length - 1 && idx % 5 !== 4 && (
                  <ArrowRight className="pointer-events-none absolute -right-2.5 top-1/2 hidden h-4 w-4 -translate-y-1/2 text-[#94A3B8] lg:block" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Execution History + Stage Detail */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-[#E2E8F0] bg-white lg:col-span-7">
          <div className="border-b border-[#E2E8F0] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-[#0F172A]">Pipeline Execution History</h2>
          </div>
          <div className="max-h-96 overflow-y-auto divide-y divide-[#E2E8F0]">
            {runs.map((run) => (
              <button
                key={run.id}
                type="button"
                onClick={() => setSelectedRun(run)}
                className={`flex w-full items-center justify-between px-5 py-3 text-left transition-colors hover:bg-[#F5F8FF]/60 ${
                  selectedRun?.id === run.id ? 'bg-[#F5F8FF]' : ''
                }`}
              >
                <div className="min-w-0 pr-3">
                  <div className="flex items-center gap-2">
                    {run.status === 'failed' ? (
                      <XCircle className="h-4 w-4 shrink-0 text-red-600" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    )}
                    <span className="truncate text-sm font-medium text-[#0F172A]">
                      {run.document_name}
                    </span>
                  </div>
                  <div className="mt-0.5 pl-6 text-xs text-[#64748B]">
                    {run.stage} · {run.chunks_generated} chunks · {run.embedding_model}
                  </div>
                </div>
                <div className="shrink-0 text-right font-mono text-xs tabular-nums text-[#64748B]">
                  <div className="text-[#0F172A]">{run.duration_ms} ms</div>
                  <div>{formatDateTime(run.created_at)}</div>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 lg:col-span-5">
          <h2 className="text-sm font-semibold text-[#0F172A]">Selected Run Stage Trace</h2>
          {selectedRun ? (
            <div className="mt-3 space-y-2.5">
              <div className="text-xs text-[#475569]">
                Target: <span className="font-medium text-[#0F172A]">{selectedRun.document_name}</span>
              </div>
              {selectedRun.error_message && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {selectedRun.error_message}
                </div>
              )}
              <div className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0]">
                {selectedRun.stages.map((s) => (
                  <div key={s.stageNumber} className="px-3.5 py-2.5 text-xs">
                    <div className="flex items-center justify-between font-medium text-[#0F172A]">
                      <span>
                        {s.stageNumber}. {s.name}
                      </span>
                      <span className="font-mono tabular-nums text-[#64748B]">{s.durationMs} ms</span>
                    </div>
                    <p className="mt-0.5 text-[#64748B]">{s.details}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="mt-4 text-xs text-[#64748B]">Select a run on the left to inspect stage telemetry.</p>
          )}
        </div>
      </div>
    </div>
  );
}
