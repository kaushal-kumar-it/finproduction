import { useEffect, useState } from 'react'
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Search,
  Trophy,
  XCircle,
} from 'lucide-react'
import { api } from '../api'
import type {
  BenchmarkItem,
  BenchmarkOutcome,
  BenchmarkSummaryResponse,
} from '../types'

interface AccuracyBarRowProps {
  label: string
  v1: number
  v2: number
  total?: number
}

function AccuracyBarRow({ label, v1, v2, total }: AccuracyBarRowProps) {
  const delta = (v2 - v1).toFixed(1)
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-800 dark:text-slate-200">{label}</span>
        <div className="flex items-center gap-3 tabular-nums">
          <span className="text-slate-500 dark:text-slate-400">v1: {v1.toFixed(1)}%</span>
          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
            v2: {v2.toFixed(1)}%
          </span>
          <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
            {Number(delta) >= 0 ? `+${delta}` : delta} pts
          </span>
          {total ? <span className="text-[11px] text-slate-400">n={total}</span> : null}
        </div>
      </div>
      <div className="space-y-1">
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full rounded-full bg-slate-400 transition-all duration-500 dark:bg-slate-500"
            style={{ width: `${Math.min(100, v1)}%` }}
          />
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-teal-500 transition-all duration-500 dark:from-emerald-500 dark:to-cyan-400"
            style={{ width: `${Math.min(100, v2)}%` }}
          />
        </div>
      </div>
    </div>
  )
}

function OutcomeBadge({ outcome }: { outcome: BenchmarkOutcome }) {
  if (outcome === 'v2_win') {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
        v2 Win
      </span>
    )
  }
  if (outcome === 'v1_win') {
    return (
      <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
        v1 Win
      </span>
    )
  }
  if (outcome === 'both_correct') {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
        Both Correct
      </span>
    )
  }
  if (outcome === 'both_wrong') {
    return (
      <span className="inline-flex items-center rounded-full bg-red-50 px-2 py-0.5 text-[10.5px] font-medium text-red-600 dark:bg-red-500/15 dark:text-red-300">
        Both Wrong
      </span>
    )
  }
  return (
    <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
      v2 Only
    </span>
  )
}

export default function BenchmarkView() {
  const [summary, setSummary] = useState<BenchmarkSummaryResponse | null>(null)
  const [rows, setRows] = useState<BenchmarkItem[]>([])
  const [total, setTotal] = useState(0)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [breakdownTab, setBreakdownTab] = useState<'type' | 'reasoning'>('type')

  const [search, setSearch] = useState('')
  const [company, setCompany] = useState('')
  const [qType, setQType] = useState('')
  const [outcome, setOutcome] = useState('')
  const [page, setPage] = useState(0)
  const limit = 15

  useEffect(() => {
    api.getBenchmark().then(setSummary).catch(() => {})
  }, [])

  useEffect(() => {
    const t = setTimeout(() => {
      api
        .getBenchmarkResults({
          search,
          company,
          question_type: qType,
          outcome,
          limit,
          offset: page * limit,
        })
        .then((d) => {
          setRows(d.items)
          setTotal(d.total)
        })
        .catch(() => {})
    }, 150)
    return () => clearTimeout(t)
  }, [search, company, qType, outcome, page])

  if (!summary) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-slate-400">
        Loading real FinanceBench evaluation results...
      </div>
    )
  }

  const v1 = summary.v1_summary
  const v2 = summary.v2_summary
  const h2h = summary.head_to_head
  const gain = ((v2.accuracy || 0) - (v1.accuracy || 0)).toFixed(1)
  const typeKeys = ['metrics-generated', 'domain-relevant', 'novel-generated']
  const reasoningKeys = Object.entries(v2.by_reasoning || {})
    .filter(([k]) => k !== 'unknown')
    .sort((a, b) => b[1].total - a[1].total)
    .slice(0, 6)
    .map(([k]) => k)
  const totalPages = Math.max(1, Math.ceil(total / limit))

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
            <Trophy className="h-3 w-3" />
            Real FinanceBench Results
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            v1 Hybrid RAG vs v2 Tree-Based Section Routing
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Loaded live from{' '}
            <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-xs dark:bg-slate-800 dark:text-slate-200">
              v1/eval_results.json
            </code>{' '}
            ({v1.total} questions) and{' '}
            <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-xs dark:bg-slate-800 dark:text-slate-200">
              v2/eval_results.json
            </code>{' '}
            ({v2.total} questions).
          </p>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            v1 Traditional RAG
          </div>
          <div className="mt-1 text-3xl font-bold tabular-nums text-slate-700 dark:text-slate-200">
            {(v1.accuracy || 0).toFixed(1)}%
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            {v1.correct}/{v1.total} correct • OpenSearch + BGE
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 dark:border-emerald-500/30 dark:bg-emerald-500/10">
          <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            v2 Tree Routing
          </div>
          <div className="mt-1 text-3xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
            {(v2.accuracy || 0).toFixed(1)}%
          </div>
          <div className="mt-1 text-[11px] text-emerald-700/80 dark:text-emerald-200/70">
            {v2.correct}/{v2.total} correct • SQLite only
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Accuracy Gain
          </div>
          <div className="mt-1 text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
            +{gain}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">percentage points</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Head-to-Head Wins
          </div>
          <div className="mt-1 flex items-baseline gap-2 tabular-nums">
            <span className="text-3xl font-bold text-emerald-600 dark:text-emerald-400">
              {h2h.v2_wins}
            </span>
            <span className="text-sm text-slate-400">vs {h2h.v1_wins}</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">v2 wins over v1</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Avg Retrieval Cost
          </div>
          <div className="mt-1 text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
            {h2h.avg_v2_sections}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            sections • {h2h.avg_v2_iterations} avg iterations
          </div>
        </div>
      </div>

      {/* Charts & Outcome Matrix */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-8 dark:border-slate-800 dark:bg-[#111827]">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setBreakdownTab('type')}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                  breakdownTab === 'type'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                By Question Type
              </button>
              <button
                type="button"
                onClick={() => setBreakdownTab('reasoning')}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                  breakdownTab === 'reasoning'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                By Reasoning Category
              </button>
            </div>

            <div className="flex items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-400 dark:bg-slate-500" /> v1 Chunk RAG
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-600 dark:bg-emerald-400" /> v2 Tree Routing
              </span>
            </div>
          </div>

          <div className="space-y-4">
            {breakdownTab === 'type'
              ? typeKeys.map((k) => {
                  const g1 = v1.by_type?.[k] || { accuracy: 0, total: 0 }
                  const g2 = v2.by_type?.[k] || { accuracy: 0, total: 0 }
                  return (
                    <AccuracyBarRow
                      key={k}
                      label={k}
                      v1={g1.accuracy}
                      v2={g2.accuracy}
                      total={g2.total}
                    />
                  )
                })
              : reasoningKeys.map((k) => {
                  const g1 = v1.by_reasoning?.[k] || { accuracy: 0, total: 0 }
                  const g2 = v2.by_reasoning?.[k] || { accuracy: 0, total: 0 }
                  return (
                    <AccuracyBarRow
                      key={k}
                      label={k}
                      v1={g1.accuracy}
                      v2={g2.accuracy}
                      total={g2.total}
                    />
                  )
                })}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-4 dark:border-slate-800 dark:bg-[#111827]">
          <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">Outcome Matrix</h2>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => { setOutcome('v2_win'); setPage(0) }}
              className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-left transition hover:border-emerald-400 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:hover:border-emerald-400"
            >
              <div className="text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                {h2h.v2_wins}
              </div>
              <div className="mt-0.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                v2 Fixed v1
              </div>
              <div className="text-[10.5px] text-emerald-700/70 dark:text-emerald-300/70">
                Wrong → Correct
              </div>
            </button>

            <button
              type="button"
              onClick={() => { setOutcome('v1_win'); setPage(0) }}
              className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-left transition hover:border-amber-400 dark:border-amber-500/30 dark:bg-amber-500/10 dark:hover:border-amber-400"
            >
              <div className="text-2xl font-bold tabular-nums text-amber-700 dark:text-amber-300">
                {h2h.v1_wins}
              </div>
              <div className="mt-0.5 text-xs font-semibold text-amber-800 dark:text-amber-200">
                v1 Only
              </div>
              <div className="text-[10.5px] text-amber-700/70 dark:text-amber-300/70">
                Correct → Wrong
              </div>
            </button>

            <button
              type="button"
              onClick={() => { setOutcome('both_correct'); setPage(0) }}
              className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-left transition hover:border-slate-400 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-slate-600"
            >
              <div className="text-2xl font-bold tabular-nums text-slate-800 dark:text-white">
                {h2h.both_correct}
              </div>
              <div className="mt-0.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                Both Correct
              </div>
            </button>

            <button
              type="button"
              onClick={() => { setOutcome('both_wrong'); setPage(0) }}
              className="rounded-xl border border-red-200 bg-red-50/60 p-4 text-left transition hover:border-red-300 dark:border-red-500/30 dark:bg-red-500/10 dark:hover:border-red-400"
            >
              <div className="text-2xl font-bold tabular-nums text-red-700 dark:text-red-300">
                {h2h.both_wrong}
              </div>
              <div className="mt-0.5 text-xs font-semibold text-red-800 dark:text-red-200">
                Both Wrong
              </div>
            </button>
          </div>
          {outcome && (
            <button
              type="button"
              onClick={() => { setOutcome(''); setPage(0) }}
              className="mt-3 w-full rounded-lg border border-slate-200 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Clear Outcome Filter
            </button>
          )}
        </div>
      </div>

      {/* Question Explorer Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4 dark:border-slate-800">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(0) }}
              placeholder="Search FinanceBench questions, companies, or answers..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-xs outline-none focus:border-slate-900 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-emerald-500"
            />
          </div>

          <select
            value={company}
            onChange={(e) => { setCompany(e.target.value); setPage(0) }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="">All Companies</option>
            {summary.companies.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            value={qType}
            onChange={(e) => { setQType(e.target.value); setPage(0) }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="">All Types</option>
            {summary.question_types.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>

          <select
            value={outcome}
            onChange={(e) => { setOutcome(e.target.value); setPage(0) }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="">All Outcomes</option>
            <option value="v2_win">v2 Win (Fixed v1)</option>
            <option value="v1_win">v1 Win</option>
            <option value="both_correct">Both Correct</option>
            <option value="both_wrong">Both Wrong</option>
          </select>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {rows.map((item) => {
            const open = expandedId === item.id
            return (
              <div key={item.id} className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                <button
                  type="button"
                  onClick={() => setExpandedId(open ? null : item.id)}
                  className="flex w-full items-center gap-4 px-5 py-3.5 text-left"
                >
                  <div className="w-28 shrink-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      {item.company}
                    </div>
                    <div className="text-[10.5px] text-slate-400">{item.question_type}</div>
                  </div>
                  <div className="min-w-0 flex-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    {item.question}
                  </div>
                  <div className="hidden shrink-0 items-center gap-2 sm:flex">
                    <OutcomeBadge outcome={item.outcome} />
                    <span className="inline-flex w-12 items-center justify-end gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      {item.v1?.correct ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      ) : item.v1 ? (
                        <XCircle className="h-3.5 w-3.5 text-red-400" />
                      ) : null}
                      v1
                    </span>
                    <span className="inline-flex w-12 items-center justify-end gap-1 text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                      {item.v2?.correct ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5 text-red-400" />
                      )}
                      v2
                    </span>
                  </div>
                  {open ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                  )}
                </button>

                {open && (
                  <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-4 dark:border-slate-800 dark:bg-slate-950/50">
                    <div className="mb-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-[#111827]">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Gold Reference Answer ({item.id})
                      </div>
                      <div className="mt-1 whitespace-pre-wrap text-xs text-slate-900 dark:text-slate-100">
                        {item.gold_answer}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            v1 Chunk RAG
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                              item.v1?.correct
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                                : 'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300'
                            }`}
                          >
                            {item.v1 ? (item.v1.correct ? 'Correct' : 'Incorrect') : 'N/A'}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {item.v1?.predicted_answer || 'No v1 record for this question.'}
                        </p>
                        {item.v1?.judge_reason && (
                          <p className="mt-2 border-t border-slate-100 pt-2 text-[11px] italic text-slate-500 dark:border-slate-800 dark:text-slate-400">
                            Judge: {item.v1.judge_reason}
                          </p>
                        )}
                      </div>

                      <div className="rounded-xl border border-emerald-200 bg-white p-4 dark:border-emerald-500/30 dark:bg-[#111827]">
                        <div className="mb-2 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                              v2 Tree Routing
                            </span>
                            {item.v2?.num_sections != null && (
                              <span className="text-[10.5px] text-slate-400">
                                {item.v2.num_sections} sections • {item.v2.iterations} iter
                              </span>
                            )}
                          </div>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                              item.v2?.correct
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                                : 'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300'
                            }`}
                          >
                            {item.v2?.correct ? 'Correct' : 'Incorrect'}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                          {item.v2?.predicted_answer || 'No v2 record.'}
                        </p>
                        {item.v2?.judge_reason && (
                          <p className="mt-2 border-t border-slate-100 pt-2 text-[11px] italic text-slate-500 dark:border-slate-800 dark:text-slate-400">
                            Judge: {item.v2.judge_reason}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )
          })}

          {rows.length === 0 && (
            <div className="px-5 py-10 text-center text-xs text-slate-400">
              No questions match your filters.
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span className="tabular-nums">
            Showing {rows.length ? page * limit + 1 : 0}–{Math.min((page + 1) * limit, total)} of {total}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="inline-flex items-center rounded-lg border border-slate-200 px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="px-2 tabular-nums">
              {page + 1} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex items-center rounded-lg border border-slate-200 px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
