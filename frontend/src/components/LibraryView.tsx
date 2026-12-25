import { useEffect, useState } from 'react'
import {
  Download,
  FileText,
  FolderTree,
  Loader2,
  MessageSquareText,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react'
import { api } from '../api'
import type {
  DocumentSummary,
  DocumentTreeResponse,
  FocusTarget,
  LLMSettings,
  SectionDetail,
} from '../types'

interface LibraryViewProps {
  documents: DocumentSummary[]
  onRefreshDocuments: () => Promise<DocumentSummary[]>
  llmSettings: LLMSettings | null
  serverConfigured?: boolean
  onOpenSettings: () => void
  focusTarget: FocusTarget | null
  onClearFocusTarget: () => void
  onAskCompany: (company: string) => void
}

export default function LibraryView({
  documents,
  onRefreshDocuments,
  llmSettings,
  serverConfigured,
  onOpenSettings,
  focusTarget,
  onClearFocusTarget,
  onAskCompany,
}: LibraryViewProps) {
  const [activeDocId, setActiveDocId] = useState<string | null>(documents[0]?.doc_id || null)
  const [treeData, setTreeData] = useState<DocumentTreeResponse | null>(null)
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null)
  const [sectionDetail, setSectionDetail] = useState<SectionDetail | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [onlyAugmented, setOnlyAugmented] = useState(false)

  const [uploading, setUploading] = useState(false)
  const [uploadCompany, setUploadCompany] = useState('')
  const [uploadYear, setUploadYear] = useState('')
  const [augmenting, setAugmenting] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [dragActive, setDragActive] = useState(false)

  useEffect(() => {
    if (focusTarget?.docId) {
      setActiveDocId(focusTarget.docId)
      if (focusTarget.sectionId) setSelectedSectionId(focusTarget.sectionId)
      onClearFocusTarget()
    } else if (!activeDocId && documents.length > 0) {
      setActiveDocId(documents[0].doc_id)
    }
  }, [focusTarget, documents, activeDocId, onClearFocusTarget])

  useEffect(() => {
    if (!activeDocId) {
      setTreeData(null)
      return
    }
    let cancelled = false
    api
      .getDocumentTree(activeDocId)
      .then((data) => {
        if (cancelled) return
        setTreeData(data)
        if (data.sections.length > 0) {
          setSelectedSectionId((prev) =>
            prev && data.sections.some((s) => s.section_id === prev)
              ? prev
              : data.sections[0].section_id,
          )
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to load document tree.')
        }
      })
    return () => {
      cancelled = true
    }
  }, [activeDocId])

  useEffect(() => {
    if (!selectedSectionId) {
      setSectionDetail(null)
      return
    }
    let cancelled = false
    api
      .getSection(selectedSectionId)
      .then((d) => {
        if (!cancelled) setSectionDetail(d)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [selectedSectionId])

  const handleFileUpload = async (file: File) => {
    setErrorMsg('')
    setStatusMsg('')
    setUploading(true)
    try {
      const res = await api.uploadDocument(file, uploadCompany, uploadYear)
      setStatusMsg(`Indexed "${res.source}" with ${res.section_count} heading-tree sections.`)
      setUploadCompany('')
      setUploadYear('')
      await onRefreshDocuments()
      setActiveDocId(res.doc_id)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Upload failed.')
    } finally {
      setUploading(false)
    }
  }

  const handleAugment = async () => {
    if (!activeDocId) return
    if (!llmSettings?.api_key && !serverConfigured) {
      onOpenSettings()
      return
    }
    setErrorMsg('')
    setStatusMsg('')
    setAugmenting(true)
    try {
      const res = await api.augmentDocument(activeDocId, llmSettings)
      setStatusMsg(
        `Flagged ${res.opaque_flagged} opaque heading(s) and augmented ${res.augmented_count}.`,
      )
      const refreshed = await api.getDocumentTree(activeDocId)
      setTreeData(refreshed)
      await onRefreshDocuments()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Augmentation failed.')
    } finally {
      setAugmenting(false)
    }
  }

  const handleDelete = async (docId: string) => {
    setErrorMsg('')
    setStatusMsg('')
    try {
      await api.deleteDocument(docId)
      setStatusMsg(`Deleted ${docId}.`)
      const updated = await onRefreshDocuments()
      if (activeDocId === docId) {
        setActiveDocId(updated[0]?.doc_id || null)
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete failed.')
    }
  }

  const handleRestoreSamples = async () => {
    setErrorMsg('')
    try {
      await api.restoreSamples()
      await onRefreshDocuments()
      setStatusMsg('Restored sample NovaTech 10-K filings.')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Restore failed.')
    }
  }

  const handleDownloadJson = () => {
    if (!treeData) return
    const blob = new Blob([JSON.stringify(treeData, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${treeData.document.doc_id}_tree.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const filteredSections = (treeData?.sections || []).filter((s) => {
    if (onlyAugmented && !s.is_augmented) return false
    if (!searchTerm.trim()) return true
    const q = searchTerm.toLowerCase()
    return (
      s.display_heading.toLowerCase().includes(q) ||
      s.heading.toLowerCase().includes(q) ||
      s.section_id.toLowerCase().includes(q)
    )
  })

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-4 sm:p-6">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Upload Dropzone */}
        <div
          className={`rounded-2xl border-2 border-dashed p-5 transition lg:col-span-5 ${
            dragActive
              ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/10'
              : 'border-slate-300 bg-white hover:border-slate-400 dark:border-slate-700 dark:bg-[#111827] dark:hover:border-slate-600'
          }`}
          onDragOver={(e) => {
            e.preventDefault()
            setDragActive(true)
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragActive(false)
            const file = e.dataTransfer.files?.[0]
            if (file) void handleFileUpload(file)
          }}
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-emerald-500 dark:text-slate-950">
              {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
            </div>
            <div className="flex-1">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Upload Financial Filing (PDF, MD, TXT)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Automatically extracts SEC heading hierarchy (Part, Item, Note, Tables) into SQLite.
              </p>

              <div className="mt-3 flex flex-wrap gap-2">
                <input
                  type="text"
                  value={uploadCompany}
                  onChange={(e) => setUploadCompany(e.target.value)}
                  placeholder="Company (optional)"
                  className="w-36 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs outline-none focus:border-slate-900 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-emerald-500"
                />
                <input
                  type="text"
                  value={uploadYear}
                  onChange={(e) => setUploadYear(e.target.value)}
                  placeholder="Year (e.g. 2024)"
                  className="w-28 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs outline-none focus:border-slate-900 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-emerald-500"
                />
                <label className="cursor-pointer rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400">
                  Choose File
                  <input
                    type="file"
                    accept=".pdf,.md,.txt,.markdown"
                    className="hidden"
                    disabled={uploading}
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) void handleFileUpload(f)
                      e.target.value = ''
                    }}
                  />
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Document Switcher */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-[#111827]">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Indexed Filings ({documents.length})
            </h2>
            <button
              type="button"
              onClick={() => void handleRestoreSamples()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3 w-3" />
              Restore Samples
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {documents.map((d) => {
              const active = d.doc_id === activeDocId
              return (
                <div
                  key={d.doc_id}
                  onClick={() => setActiveDocId(d.doc_id)}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 transition ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white shadow-sm dark:border-emerald-500/60 dark:bg-emerald-500/15 dark:text-white'
                      : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <FileText
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-emerald-400' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <span>{d.company}</span>
                      <span className={active ? 'text-slate-300' : 'text-slate-400'}>{d.year}</span>
                      {d.is_sample && (
                        <span
                          className={`rounded px-1 py-0.5 text-[9.5px] font-medium uppercase ${
                            active
                              ? 'bg-white/15 text-slate-200 dark:bg-emerald-500/20 dark:text-emerald-300'
                              : 'bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          Sample
                        </span>
                      )}
                    </div>
                    <div
                      className={`text-[10.5px] ${
                        active ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {d.section_count} sections • {d.augmented_count || 0} augmented
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      void handleDelete(d.doc_id)
                    }}
                    className={`ml-1 rounded p-1 transition ${
                      active
                        ? 'text-slate-400 hover:bg-white/15 hover:text-white'
                        : 'text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/15 dark:hover:text-red-400'
                    }`}
                    title="Delete filing"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )
            })}
            {documents.length === 0 && (
              <p className="text-xs text-slate-400">
                No documents indexed yet. Upload a file or click Restore Samples.
              </p>
            )}
          </div>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {treeData && (
        <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white lg:grid-cols-12 dark:border-slate-800 dark:bg-[#111827]">
          {/* Left Tree Pane */}
          <div className="flex max-h-[650px] flex-col border-b border-slate-200 lg:col-span-5 lg:border-r lg:border-b-0 dark:border-slate-800">
            <div className="border-b border-slate-100 p-4 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <FolderTree className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    {treeData.document.source}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onAskCompany(treeData.document.company)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    title="Query this company in Ask FinSight"
                  >
                    <MessageSquareText className="h-3 w-3" />
                    Ask
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadJson}
                    className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    title="Export heading tree JSON"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleAugment()}
                    disabled={augmenting}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-60 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
                    title="Run FinSight v2 two-pass LLM heading augmentation"
                  >
                    {augmenting ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Sparkles className="h-3 w-3" />
                    )}
                    Augment
                  </button>
                </div>
              </div>

              <div className="mt-3 flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="absolute top-2 left-3 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Filter headings or section IDs..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs outline-none focus:border-slate-900 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-emerald-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setOnlyAugmented((v) => !v)}
                  className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    onlyAugmented
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-300'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
                >
                  Augmented
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-0.5 overflow-y-auto p-3">
              {filteredSections.map((node) => {
                const selected = node.section_id === selectedSectionId
                const indentPx = Math.min(node.level, 4) * 16
                return (
                  <button
                    key={node.section_id}
                    type="button"
                    onClick={() => setSelectedSectionId(node.section_id)}
                    style={{ paddingLeft: `${12 + indentPx}px` }}
                    className={`flex w-full items-start justify-between gap-2 rounded-lg py-2 pr-3 text-left transition ${
                      selected
                        ? 'bg-slate-900 text-white dark:bg-emerald-500/20 dark:text-white dark:ring-1 dark:ring-emerald-500/40'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`truncate text-xs font-medium ${
                            node.level === 0 ? 'font-bold uppercase tracking-wide' : ''
                          }`}
                        >
                          {node.display_heading}
                        </span>
                        {node.is_augmented && (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9.5px] font-semibold ${
                              selected
                                ? 'bg-emerald-500/25 text-emerald-300'
                                : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                            }`}
                          >
                            Augmented
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                        {node.section_id}
                        {node.page_start ? ` • p.${node.page_start}` : ''}
                      </div>
                    </div>
                    <span className="shrink-0 text-[10px] tabular-nums text-slate-400">
                      {node.char_count} ch
                    </span>
                  </button>
                )
              })}
              {filteredSections.length === 0 && (
                <div className="py-10 text-center text-xs text-slate-400">
                  No sections match your filter.
                </div>
              )}
            </div>
          </div>

          {/* Right Section Content Pane */}
          <div className="flex max-h-[650px] flex-col lg:col-span-7">
            {sectionDetail ? (
              <>
                <div className="border-b border-slate-100 px-6 py-4 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {sectionDetail.section_id}
                    </span>
                    {sectionDetail.page_start && (
                      <span className="text-xs text-slate-400">
                        Starts on page {sectionDetail.page_start}
                      </span>
                    )}
                    <span className="text-xs text-slate-400">
                      Level {sectionDetail.level}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-base font-semibold text-slate-900 dark:text-white">
                    {sectionDetail.display_heading || sectionDetail.heading}
                  </h3>
                  {sectionDetail.heading_augmented &&
                    sectionDetail.heading_augmented !== sectionDetail.heading && (
                      <div className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">
                        Opaque heading{' '}
                        <code className="rounded bg-emerald-50 px-1 py-0.5 font-mono dark:bg-emerald-500/15">
                          &ldquo;{sectionDetail.heading}&rdquo;
                        </code>{' '}
                        was clarified by FinSight&apos;s augmenter.
                      </div>
                    )}
                </div>
                <div className="flex-1 overflow-y-auto p-6">
                  {sectionDetail.content ? (
                    <pre className="whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-slate-50/80 p-4 font-mono text-[12px] leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-200">
                      {sectionDetail.content}
                    </pre>
                  ) : (
                    <p className="text-sm text-slate-400">
                      (Structural parent heading with no direct body text — select a child section.)
                    </p>
                  )}
                </div>
              </>
            ) : (
              <div className="flex h-full items-center justify-center p-8 text-sm text-slate-400">
                Select a section from the heading tree to inspect its content.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
