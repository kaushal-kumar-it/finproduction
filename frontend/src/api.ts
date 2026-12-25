import type {
  AppConfig,
  AugmentResponse,
  BenchmarkResultsResponse,
  BenchmarkSummaryResponse,
  DocumentSummary,
  DocumentTreeResponse,
  LLMSettings,
  QueryResponse,
  SectionDetail,
  UploadResponse,
} from './types'

const API_BASE = ''
const STORAGE_KEY = 'finsight_llm_settings_v1'

export function loadLLMSettings(): LLMSettings | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw) as LLMSettings
  } catch {
    return null
  }
}

export function saveLLMSettings(settings: LLMSettings | null): void {
  if (!settings || !settings.api_key) {
    localStorage.removeItem(STORAGE_KEY)
    return
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const isFormData = options.body instanceof FormData
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers || {}),
    },
  })
  const text = await res.text()
  let data: Record<string, unknown> | null = null
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : null
  } catch {
    data = { detail: text || 'Unexpected response' }
  }
  if (!res.ok) {
    const detail = typeof data?.detail === 'string' ? data.detail : `Request failed (${res.status})`
    throw new Error(detail)
  }
  return data as T
}

export const api = {
  getConfig: () => request<AppConfig>('/api/config'),
  getDocuments: () => request<{ documents: DocumentSummary[] }>('/api/documents'),
  restoreSamples: () => request<{ seeded: number }>('/api/documents/seed', { method: 'POST' }),
  getDocumentTree: (docId: string) =>
    request<DocumentTreeResponse>(`/api/documents/${encodeURIComponent(docId)}/tree`),
  getSection: (sectionId: string) =>
    request<SectionDetail>(`/api/sections/${encodeURIComponent(sectionId)}`),
  deleteDocument: (docId: string) =>
    request<{ deleted: string }>(`/api/documents/${encodeURIComponent(docId)}`, { method: 'DELETE' }),
  uploadDocument: (file: File, company?: string, year?: string) => {
    const fd = new FormData()
    fd.append('file', file)
    if (company) fd.append('company', company)
    if (year) fd.append('year', year)
    return request<UploadResponse>('/api/documents/upload', { method: 'POST', body: fd })
  },
  augmentDocument: (docId: string, llm: LLMSettings | null) =>
    request<AugmentResponse>(`/api/documents/${encodeURIComponent(docId)}/augment`, {
      method: 'POST',
      body: JSON.stringify({ llm: llm || null }),
    }),
  query: (question: string, companyHint: string | null, llm: LLMSettings | null) =>
    request<QueryResponse>('/api/query', {
      method: 'POST',
      body: JSON.stringify({
        question,
        company_hint: companyHint || null,
        llm: llm || null,
      }),
    }),
  getBenchmark: () => request<BenchmarkSummaryResponse>('/api/benchmark'),
  getBenchmarkResults: (params: Record<string, string | number | null | undefined>) => {
    const qs = new URLSearchParams()
    Object.entries(params || {}).forEach(([k, v]) => {
      if (v !== '' && v !== null && v !== undefined) qs.set(k, String(v))
    })
    return request<BenchmarkResultsResponse>(`/api/benchmark/results?${qs.toString()}`)
  },
}
