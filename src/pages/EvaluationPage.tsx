import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckSquare, Download, FlaskConical, Loader2, Play, Square, Trash2 } from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { useWorkspace } from '../context/WorkspaceContext';
import type { CollectionItem, EvaluationItem } from '../types';

export function EvaluationPage() {
  const { notify, refreshKey } = useWorkspace();
  const [evaluations, setEvaluations] = useState<EvaluationItem[]>([]);
  const [collections, setCollections] = useState<CollectionItem[]>([]);
  const [question, setQuestion] = useState('');
  const [expectedAnswer, setExpectedAnswer] = useState('');
  const [collectionName, setCollectionName] = useState('all');
  const [running, setRunning] = useState(false);
  const [compareIds, setCompareIds] = useState<Set<string>>(new Set());

  const loadData = () => {
    Promise.all([api.get('/evaluations'), api.get('/collections')]).then(([eRes, cRes]) => {
      setEvaluations(eRes.data.evaluations || []);
      setCollections(cRes.data.collections || []);
    });
  };

  useEffect(() => {
    loadData();
  }, [refreshKey]);

  const handleRunEval = async () => {
    if (!question.trim()) return;
    setRunning(true);
    try {
      await api.post('/evaluations/run', {
        question: question.trim(),
        expected_answer: expectedAnswer.trim(),
        collection_name: collectionName,
      });
      notify('Evaluation test completed and scored.', 'success');
      setQuestion('');
      setExpectedAnswer('');
      loadData();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setRunning(false);
    }
  };

  const handleDeleteEval = async (id: string) => {
    await api.delete(`/evaluations/${id}`);
    setEvaluations((prev) => prev.filter((e) => e.id !== id));
    setCompareIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < 4) next.add(id);
      return next;
    });
  };

  const avg = (key: keyof Pick<EvaluationItem, 'retrieval_accuracy' | 'faithfulness' | 'context_relevance' | 'answer_relevance'>) => {
    if (evaluations.length === 0) return '0.0';
    const total = evaluations.reduce((acc, e) => acc + Number(e[key] || 0), 0);
    return ((total / evaluations.length) * 100).toFixed(1);
  };

  const chartData = (compareIds.size > 0
    ? evaluations.filter((e) => compareIds.has(e.id))
    : evaluations.slice(0, 6)
  ).map((e, i) => ({
    name: `Test #${i + 1}`,
    Retrieval: Number((e.retrieval_accuracy * 100).toFixed(1)),
    Faithfulness: Number((e.faithfulness * 100).toFixed(1)),
    Context: Number((e.context_relevance * 100).toFixed(1)),
    Answer: Number((e.answer_relevance * 100).toFixed(1)),
  }));

  const exportReport = () => {
    const header = ['Question', 'Retrieval %', 'Faithfulness %', 'Context Relevance %', 'Answer Relevance %', 'Latency ms', 'Model'];
    const rows = evaluations.map((e) => [
      e.question,
      (e.retrieval_accuracy * 100).toFixed(1),
      (e.faithfulness * 100).toFixed(1),
      (e.context_relevance * 100).toFixed(1),
      (e.answer_relevance * 100).toFixed(1),
      String(e.latency_ms),
      e.model,
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'rag-evaluation-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-5 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A]">RAG Evaluation & Testing Bench</h1>
          <p className="mt-0.5 text-sm text-[#475569]">
            Benchmark retrieval accuracy, faithfulness, context relevance, and answer relevance on live queries.
          </p>
        </div>
        <button
          type="button"
          onClick={exportReport}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F5F8FF]"
        >
          <Download className="h-3.5 w-3.5 text-[#4169E1]" />
          Export Evaluation Report
        </button>
      </div>

      {/* Aggregate RAGAS Metrics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs font-medium text-[#64748B]">Retrieval Accuracy</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#4169E1]">
            {avg('retrieval_accuracy')}%
          </div>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs font-medium text-[#64748B]">Faithfulness</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
            {avg('faithfulness')}%
          </div>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs font-medium text-[#64748B]">Context Relevance</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#8B7CF6]">
            {avg('context_relevance')}%
          </div>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs font-medium text-[#64748B]">Answer Relevance</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
            {avg('answer_relevance')}%
          </div>
        </div>
      </div>

      {/* Run New Evaluation + Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 lg:col-span-5">
          <h2 className="flex items-center gap-2 text-base font-semibold text-[#0F172A]">
            <FlaskConical className="h-4 w-4 text-[#4169E1]" />
            Run Live Q&A Test
          </h2>
          <div className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#334155]">Test Question</label>
              <textarea
                rows={3}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="e.g., How does LangChain chunk documents in our pipeline?"
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-sm focus:border-[#4169E1] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#334155]">
                Expected Ground-Truth Answer (Optional)
              </label>
              <textarea
                rows={2}
                value={expectedAnswer}
                onChange={(e) => setExpectedAnswer(e.target.value)}
                placeholder="Reference answer for accuracy scoring..."
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-sm focus:border-[#4169E1] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#334155]">Collection Scope</label>
              <select
                value={collectionName}
                onChange={(e) => setCollectionName(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm"
              >
                <option value="all">All Collections</option>
                {collections.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={handleRunEval}
              disabled={running || !question.trim()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#4169E1] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#3154C4] disabled:opacity-50"
            >
              {running ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Evaluating RAG Response...
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  Execute Evaluation
                </>
              )}
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                {compareIds.size > 0 ? `Comparing ${compareIds.size} Selected Tests` : 'Recent Evaluation Scores'}
              </h2>
              <p className="text-xs text-[#64748B]">
                Select checkboxes in the test history table below to compare up to 4 results
              </p>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="Retrieval" fill="#4169E1" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Faithfulness" fill="#16A34A" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Context" fill="#8B7CF6" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Answer" fill="#0EA5E9" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Test History Table */}
      <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
        <div className="border-b border-[#E2E8F0] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[#0F172A]">Evaluation Test History</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
              <tr>
                <th className="w-10 px-4 py-3">Compare</th>
                <th className="px-3 py-3">Question & Generated Answer</th>
                <th className="px-3 py-3 text-right">Retrieval</th>
                <th className="px-3 py-3 text-right">Faithfulness</th>
                <th className="px-3 py-3 text-right">Context</th>
                <th className="px-3 py-3 text-right">Answer</th>
                <th className="px-3 py-3 text-right">Latency</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {evaluations.map((ev) => {
                const checked = compareIds.has(ev.id);
                return (
                  <tr key={ev.id} className={checked ? 'bg-[#F5F8FF]/60' : 'hover:bg-slate-50'}>
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => toggleCompare(ev.id)}>
                        {checked ? (
                          <CheckSquare className="h-4 w-4 text-[#4169E1]" />
                        ) : (
                          <Square className="h-4 w-4 text-[#94A3B8]" />
                        )}
                      </button>
                    </td>
                    <td className="max-w-md px-3 py-3">
                      <div className="font-medium text-[#0F172A]">{ev.question}</div>
                      <div className="mt-1 line-clamp-2 text-xs text-[#475569]">
                        {ev.generated_answer}
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-[#64748B]">
                        {ev.model} · {formatDateTime(ev.created_at)}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-[#0F172A]">
                      {(ev.retrieval_accuracy * 100).toFixed(1)}%
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-emerald-700">
                      {(ev.faithfulness * 100).toFixed(1)}%
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-[#0F172A]">
                      {(ev.context_relevance * 100).toFixed(1)}%
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-[#0F172A]">
                      {(ev.answer_relevance * 100).toFixed(1)}%
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-[#64748B]">
                      {ev.latency_ms} ms
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteEval(ev.id)}
                        className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
