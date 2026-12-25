export interface ProviderPreset {
  label: string
  base_url: string
  router_model: string
  answer_model: string
  note: string
  free_tier: boolean
}

export interface LLMSettings {
  provider: string
  api_key: string
  base_url: string
  router_model: string
  answer_model: string
}

export interface SampleQuestion {
  label: string
  question: string
  company: string
}

export interface AppConfig {
  server_llm_configured: boolean
  server_provider: string | null
  server_router_model: string | null
  server_answer_model: string | null
  providers: Record<string, ProviderPreset>
  companies: string[]
  sample_questions: SampleQuestion[]
  max_upload_mb: number
}

export interface DocumentSummary {
  doc_id: string
  company: string
  year: string
  source: string
  section_count: number
  augmented_count: number
  is_sample: boolean
}

export interface TreeNode {
  section_id: string
  heading: string
  heading_augmented: string | null
  display_heading: string
  is_augmented: boolean
  level: number
  parent_id: string | null
  page_start: number | null
  preview: string
  char_count: number
  children: string[]
}

export interface DocumentTreeResponse {
  document: {
    doc_id: string
    company: string
    year: string
    source: string
    is_sample: boolean
  }
  sections: TreeNode[]
}

export interface SectionDetail {
  section_id: string
  doc_id: string
  heading: string
  heading_augmented: string | null
  display_heading?: string
  level: number
  parent_id?: string | null
  page_start: number | null
  preview?: string
  content: string
}

export interface UploadResponse {
  doc_id: string
  company: string
  year: string
  source: string
  section_count: number
}

export interface AugmentResponse {
  doc_id: string
  total_sections: number
  opaque_flagged: number
  augmented_count: number
  changes: Array<{ section_id: string; from: string; to: string }>
}

export interface TraceStep {
  step: string
  title: string
  status: 'done' | 'warning'
  detail: string
  meta?: Record<string, unknown>
}

export interface QueryResponse {
  mode: 'llm' | 'offline_preview'
  model: string
  answer: string
  final_answer: string
  filters: {
    company: string | null
    years: string[]
  }
  documents: Array<{
    doc_id: string
    company: string
    year: string
    source: string
  }>
  sections: SectionDetail[]
  iterations: number
  elapsed_ms: number
  trace: TraceStep[]
}

export interface GroupAccuracy {
  total: number
  correct: number
  accuracy: number
}

export interface EvalSummary {
  total: number
  correct: number
  accuracy: number
  by_type?: Record<string, GroupAccuracy>
  by_reasoning?: Record<string, GroupAccuracy>
}

export interface BenchmarkSummaryResponse {
  v1_summary: EvalSummary
  v2_summary: EvalSummary
  head_to_head: {
    v2_wins: number
    v1_wins: number
    both_correct: number
    both_wrong: number
    avg_v2_iterations: number
    avg_v2_sections: number
  }
  companies: string[]
  question_types: string[]
}

export type BenchmarkOutcome = 'v2_win' | 'v1_win' | 'both_correct' | 'both_wrong' | 'single'

export interface BenchmarkItem {
  id: string
  company: string
  question: string
  question_type: string
  question_reasoning: string
  gold_answer: string
  outcome: BenchmarkOutcome
  v1: {
    correct: boolean | null
    predicted_answer: string
    judge_reason: string
    num_chunks: number | null
  } | null
  v2: {
    correct: boolean | null
    predicted_answer: string
    judge_reason: string
    num_sections: number | null
    iterations: number | null
    filters: { company?: string; years?: string[] } | null
  } | null
}

export interface BenchmarkResultsResponse {
  total: number
  items: BenchmarkItem[]
}

export interface FocusTarget {
  docId: string
  sectionId?: string
}
