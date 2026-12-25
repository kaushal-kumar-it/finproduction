import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Cpu,
  FileText,
  GitBranch,
  Layers,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react'
import { api } from '../api'
import type {
  DocumentSummary,
  LLMSettings,
  QueryResponse,
  SampleQuestion,
  SectionDetail,
} from '../types'
import MarkdownText from './MarkdownText'

interface AskViewProps {
  documents: DocumentSummary[]
  sampleQuestions: SampleQuestion[]
  llmSettings: LLMSettings | null
  serverConfigured?: boolean
  onOpenSettings: () => void
  onInspectSection: (docId: string, sectionId: string) => void
  companyPreset?: string
  onClearCompanyPreset?: () => void
}

type ChatMessage =
  | { role: 'user'; question: string; companyHint: string }
  | { role: 'assistant'; result: QueryResponse }
  | { role: 'error'; error: string }

export default function AskView({
  documents,
  sampleQuestions,
  llmSettings,
  serverConfigured,
  onOpenSettings,
  onInspectSection,
  companyPreset,
  onClearCompanyPreset,
}: AskViewProps) {
  const [question, setQuestion] = useState('')
  const [companyHint, setCompanyHint] = useState('')
  const [loading, setLoading] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [selectedTurnIdx, setSelectedTurnIdx] = useState<number | null>(null)
  const [drawerSection, setDrawerSection] = useState<SectionDetail | null>(null)
  const [mobileTraceOpen, setMobileTraceOpen] = useState(false)
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null)
  const [error, setError] = useState('')
  const endRef = useRef<HTMLDivElement | null>(null)

  const companies = [...new Set(documents.map((d) => d.company))].sort()
  const activeLLM = Boolean(llmSettings?.api_key || serverConfigured)

  useEffect(() => {
    if (companyPreset) {
      setCompanyHint(companyPreset)
      onClearCompanyPreset?.()
    }
  }, [companyPreset, onClearCompanyPreset])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  const submitQuery = async (text: string, hint: string = companyHint) => {
    const q = (text || '').trim()
    if (!q || loading) return
    setError('')
    setQuestion('')
    setLoading(true)

    const userMsg: ChatMessage = { role: 'user', question: q, companyHint: hint }
    setMessages((prev) => [...prev, userMsg])

    try {
      const result = await api.query(q, hint || null, llmSettings)
      setMessages((prev) => {
        const next: ChatMessage[] = [...prev, { role: 'assistant', result }]
        setSelectedTurnIdx(next.length - 1)
        return next
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Query failed.'
      setError(message)
      setMessages((prev) => [...prev, { role: 'error', error: message }])
    } finally {
      setLoading(false)
    }
  }

  const handleCitationClick = async (sid: string) => {
    const selectedMsg = selectedTurnIdx !== null ? messages[selectedTurnIdx] : undefined
    const activeTurn = selectedMsg?.role === 'assistant' ? selectedMsg.result : null
    const found = activeTurn?.sections?.find((s) => s.section_id === sid)
    if (found) {
      setDrawerSection(found)
      return
    }
    try {
      const fetched = await api.getSection(sid)
      setDrawerSection(fetched)
    } catch {
      // ignore missing section lookup
    }
  }

  const handleCopy = async (idx: number, res: QueryResponse) => {
    const text = res.final_answer ? `${res.final_answer}\n\n${res.answer}` : res.answer
    try {
      await navigator.clipboard.writeText(text)
      setCopiedIdx(idx)
      setTimeout(() => setCopiedIdx(null), 1800)
    } catch {
      // ignore clipboard errors
    }
  }

  const handleClearChat = () => {
    setMessages([])
    setSelectedTurnIdx(null)
    setError('')
  }

  const selectedMsg = selectedTurnIdx !== null ? messages[selectedTurnIdx] : undefined
  const activeResult: QueryResponse | null =
    selectedMsg?.role === 'assistant'
      ? selectedMsg.result
      : [...messages].reverse().find((m): m is Extract<ChatMessage, { role: 'assistant' }> => m.role === 'assistant')?.result || null

  const renderTraceContent = (res: QueryResponse) => (
    <div className="space-y-5">
      <div className="space-y-2.5">
        {(res.trace || []).map((t, i) => (
          <div
            key={i}
            className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-[#111827]"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2
                className={`h-4 w-4 shrink-0 ${
                  t.status === 'warning' ? 'text-amber-500' : 'text-emerald-600 dark:text-emerald-400'
                }`}
              />
              <span className="text-xs font-semibold text-slate-900 dark:text-white">{t.title}</span>
            </div>
            <p className="mt-1 pl-6 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {t.detail}
            </p>
          </div>
        ))}
      </div>

      <div>
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Retrieved Sections ({res.sections?.length || 0})
          </span>
        </div>

        <div className="space-y-2">
          {(res.sections || []).map((s) => (
            <button
              key={s.section_id}
              type="button"
              onClick={() => {
                setMobileTraceOpen(false)
                setDrawerSection(s)
              }}
              className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-left transition hover:border-slate-400 hover:shadow-xs dark:border-slate-800 dark:bg-[#111827] dark:hover:border-emerald-500/50"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  {s.section_id}
                </span>
                {s.page_start && (
                  <span className="text-[10.5px] text-slate-400">p. {s.page_start}</span>
                )}
              </div>
              <div className="mt-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                {s.heading_augmented || s.heading}
              </div>
              {s.heading_augmented && s.heading_augmented !== s.heading && (
                <div className="mt-0.5 text-[10.5px] text-emerald-700 dark:text-emerald-400">
                  Augmented from &ldquo;{s.heading}&rdquo;
                </div>
              )}
              <p className="mt-1.5 line-clamp-2 text-[11.5px] leading-relaxed text-slate-500 dark:text-slate-400">
                {s.preview || s.content}
              </p>
            </button>
          ))}
        </div>
      </div>
    </div>
  )

  return (
    <div className="grid h-[calc(100vh-4.05rem)] grid-cols-1 overflow-hidden lg:grid-cols-12">
      {/* Left: Chat & Reasoning Workspace */}
      <div className="flex h-full flex-col overflow-hidden border-r border-slate-200 bg-white transition-colors duration-200 lg:col-span-7 xl:col-span-8 dark:border-slate-800 dark:bg-[#0D131F]">
        {/* Top Context Strip */}
        {!activeLLM ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50/90 px-5 py-2.5 text-xs text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200">
            <div className="flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                <strong>Offline Keyword Tree Preview</strong> — try queries now, or add a free Gemini / Groq API key for full LLM routing &amp; math.
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenSettings}
              className="shrink-0 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-100 dark:border-amber-400/40 dark:bg-amber-500/20 dark:text-amber-200 dark:hover:bg-amber-500/30"
            >
              Add Free API Key
            </button>
          </div>
        ) : (
          messages.length > 0 && (
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-2 text-xs dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">
                {messages.filter((m) => m.role === 'user').length} turn(s) in session
              </span>
              <button
                type="button"
                onClick={handleClearChat}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <RotateCcw className="h-3 w-3" />
                Clear chat
              </button>
            </div>
          )
        )}

        <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
          {messages.length === 0 ? (
            <div className="mx-auto flex max-w-2xl flex-col items-center justify-center py-6 text-center">
              <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                <Sparkles className="h-3 w-3" />
                Vectorless Financial Document Routing
              </div>

              <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
                Navigate filings like a{' '}
                <span className="bg-gradient-to-r from-emerald-600 to-teal-500 bg-clip-text text-transparent dark:from-emerald-400 dark:to-cyan-400">
                  human analyst.
                </span>
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                Instead of chunking PDFs into vector embeddings, FinSight shows the LLM a document&apos;s augmented heading tree, routes to the exact notes &amp; financial statements, and synthesizes cited answers.
              </p>

              {/* How-it-works mini pipeline strip */}
              <div className="mt-6 flex w-full flex-wrap items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-[11px] font-medium text-slate-600 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 font-mono text-[10px] text-white dark:bg-emerald-500 dark:text-slate-950">
                    1
                  </span>
                  Filter Company &amp; Year
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                <span className="inline-flex items-center gap-1.5">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 font-mono text-[10px] text-white dark:bg-emerald-500 dark:text-slate-950">
                    2
                  </span>
                  Route Heading Tree
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                <span className="inline-flex items-center gap-1.5">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 font-mono text-[10px] text-white dark:bg-emerald-500 dark:text-slate-950">
                    3
                  </span>
                  Cite &amp; Calculate
                </span>
              </div>

              {/* KPI Grid */}
              <div className="mt-4 grid w-full grid-cols-3 gap-3">
                <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3.5 dark:border-emerald-500/25 dark:bg-emerald-500/10">
                  <div className="text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                    82.0%
                  </div>
                  <div className="mt-0.5 text-[11px] font-medium text-emerald-800/80 dark:text-emerald-200/80">
                    FinanceBench v2
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-[#111827]">
                  <div className="text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                    +17.6 pts
                  </div>
                  <div className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    vs Chunk RAG (64.4%)
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-[#111827]">
                  <div className="text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                    SQLite
                  </div>
                  <div className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Zero Vector DB
                  </div>
                </div>
              </div>

              {sampleQuestions && sampleQuestions.length > 0 && (
                <div className="mt-7 w-full text-left">
                  <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Try a question on the sample NovaTech 10-K
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {sampleQuestions.map((sq, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => void submitQuery(sq.question, sq.company)}
                        className="group rounded-xl border border-slate-200 bg-white p-3.5 text-left transition hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md dark:border-slate-800 dark:bg-[#111827] dark:hover:border-emerald-500/60"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-900 dark:text-white">
                            {sq.label}
                          </span>
                          <ChevronRight className="h-3.5 w-3.5 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-emerald-600 dark:text-slate-600 dark:group-hover:text-emerald-400" />
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                          {sq.question}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6">
              {messages.map((m, idx) => {
                if (m.role === 'user') {
                  return (
                    <div key={idx} className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-slate-900 px-4 py-3 text-sm leading-relaxed text-white shadow-sm dark:bg-emerald-600 dark:text-white">
                        {m.question}
                      </div>
                    </div>
                  )
                }
                if (m.role === 'error') {
                  return (
                    <div
                      key={idx}
                      className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{m.error}</span>
                    </div>
                  )
                }

                const res = m.result
                const isSelected = selectedTurnIdx === idx
                return (
                  <div
                    key={idx}
                    onClick={() => setSelectedTurnIdx(idx)}
                    className={`cursor-pointer rounded-2xl border p-5 transition ${
                      isSelected
                        ? 'border-slate-300 bg-white shadow-sm ring-1 ring-slate-900/5 dark:border-emerald-500/40 dark:bg-[#111827] dark:ring-emerald-500/10'
                        : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 dark:border-slate-800 dark:bg-[#111827]/60 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            res.mode === 'llm'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                              : 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                          }`}
                        >
                          <Cpu className="h-3 w-3" />
                          {res.mode === 'llm' ? res.model : 'Keyword Tree Preview'}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                          <Clock className="h-3 w-3" />
                          {(res.elapsed_ms / 1000).toFixed(2)}s
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>{res.sections?.length || 0} sections</span>
                        <span>•</span>
                        <span>{res.iterations} iter</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            void handleCopy(idx, res)
                          }}
                          className="ml-1 inline-flex items-center gap-1 rounded-md border border-slate-200 px-1.5 py-0.5 text-[10.5px] font-medium text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          title="Copy answer"
                        >
                          {copiedIdx === idx ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {res.final_answer && (
                      <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                          Final Answer
                        </div>
                        <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                          {res.final_answer}
                        </div>
                      </div>
                    )}

                    <MarkdownText
                      content={res.answer}
                      onCitationClick={(sid) => void handleCitationClick(sid)}
                    />

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="mr-1 text-[11px] font-medium text-slate-400">Sources:</span>
                        {(res.sections || []).map((s) => (
                          <button
                            key={s.section_id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              setSelectedTurnIdx(idx)
                              setDrawerSection(s)
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10.5px] text-slate-700 transition hover:border-slate-400 hover:bg-white dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-emerald-500/50"
                          >
                            <FileText className="h-3 w-3 text-slate-400" />
                            {s.section_id}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setSelectedTurnIdx(idx)
                          setMobileTraceOpen(true)
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 lg:hidden dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <Layers className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                        View Trace
                      </button>
                    </div>
                  </div>
                )
              })}

              {loading && (
                <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-5 py-4 text-sm text-slate-600 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-300">
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-600 dark:text-emerald-400" />
                  <span>Navigating heading tree &amp; synthesizing answer...</span>
                </div>
              )}
              <div ref={endRef} />
            </div>
          )}
        </div>

        <div className="border-t border-slate-200 bg-slate-50/80 px-4 py-3 sm:px-6 dark:border-slate-800 dark:bg-[#0F1522]">
          {error && (
            <div className="mx-auto mb-2 max-w-3xl text-xs text-red-600 dark:text-red-400">
              {error}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void submitQuery(question)
            }}
            className="mx-auto flex max-w-3xl flex-col gap-2 sm:flex-row sm:items-center"
          >
            <select
              value={companyHint}
              onChange={(e) => setCompanyHint(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-700 outline-none focus:border-slate-900 sm:w-44 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:focus:border-emerald-500"
              title="Optional company filter"
            >
              <option value="">Auto-detect company</option>
              {companies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <div className="relative flex flex-1 items-center">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask a question about your indexed filings..."
                disabled={loading}
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-12 pl-4 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20"
              />
              <button
                type="submit"
                disabled={loading || !question.trim()}
                className="absolute right-1.5 flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white transition hover:bg-slate-800 disabled:bg-slate-300 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 dark:disabled:bg-slate-700 dark:disabled:text-slate-500"
                title="Run tree routing query"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleClearChat}
                className="hidden h-[42px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 sm:inline-flex dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                title="New conversation"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </form>
        </div>
      </div>

      {/* Right: Desktop Live Routing Trace & Retrieved Sections */}
      <div className="hidden h-full flex-col overflow-hidden bg-[#F6F7F9] lg:col-span-5 lg:flex xl:col-span-4 dark:bg-[#0B0F17]">
        <div className="border-b border-slate-200 bg-white px-5 py-3.5 dark:border-slate-800 dark:bg-[#0F1522]">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <GitBranch className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            Routing Trace Inspector
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {!activeResult ? (
            <div className="flex h-full flex-col items-center justify-center text-center text-slate-400 dark:text-slate-500">
              <BookOpen className="mb-2.5 h-8 w-8 stroke-[1.5]" />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                No active trace yet
              </p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed">
                Ask any financial question to inspect filter extraction, selected heading-tree nodes, and the exact source text read by the model.
              </p>
            </div>
          ) : (
            renderTraceContent(activeResult)
          )}
        </div>
      </div>

      {/* Mobile Trace Drawer */}
      {mobileTraceOpen && activeResult && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-xs lg:hidden dark:bg-black/70"
          onClick={() => setMobileTraceOpen(false)}
        >
          <div
            className="flex h-full w-full max-w-md flex-col bg-[#F6F7F9] shadow-2xl dark:bg-[#0B0F17]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-[#0F1522]">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <GitBranch className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Routing Trace
              </div>
              <button
                type="button"
                onClick={() => setMobileTraceOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">{renderTraceContent(activeResult)}</div>
          </div>
        </div>
      )}

      {/* Section Content Modal Drawer */}
      {drawerSection && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs dark:bg-black/70"
          onClick={() => setDrawerSection(null)}
        >
          <div
            className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl dark:bg-[#111827]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                    {drawerSection.section_id}
                  </span>
                  {drawerSection.page_start && (
                    <span className="text-xs text-slate-400">Page {drawerSection.page_start}</span>
                  )}
                </div>
                <h3 className="mt-1.5 text-base font-semibold text-slate-900 dark:text-white">
                  {drawerSection.heading_augmented || drawerSection.heading}
                </h3>
                {drawerSection.heading_augmented &&
                  drawerSection.heading_augmented !== drawerSection.heading && (
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Original heading: {drawerSection.heading}
                    </p>
                  )}
              </div>
              <button
                type="button"
                onClick={() => setDrawerSection(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-5">
              <pre className="whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-[12px] leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-200">
                {drawerSection.content}
              </pre>
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 px-6 py-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  const docId = drawerSection.doc_id
                  const sid = drawerSection.section_id
                  setDrawerSection(null)
                  onInspectSection(docId, sid)
                }}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300"
              >
                Open in Document Tree Explorer →
              </button>
              <button
                type="button"
                onClick={() => setDrawerSection(null)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
