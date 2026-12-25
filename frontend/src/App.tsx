import { useCallback, useEffect, useState } from 'react'
import {
  BarChart3,
  FolderTree,
  GitBranch,
  MessageSquareText,
  Moon,
  Settings,
  Sun,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { api, loadLLMSettings, saveLLMSettings } from './api'
import AskView from './components/AskView'
import BenchmarkView from './components/BenchmarkView'
import LibraryView from './components/LibraryView'
import SettingsModal from './components/SettingsModal'
import type {
  AppConfig,
  DocumentSummary,
  FocusTarget,
  LLMSettings,
} from './types'

type TabId = 'ask' | 'library' | 'benchmark'
type Theme = 'light' | 'dark'

const THEME_KEY = 'finsight_theme_v1'

const TABS: Array<{ id: TabId; label: string; icon: LucideIcon }> = [
  { id: 'ask', label: 'Ask FinSight', icon: MessageSquareText },
  { id: 'library', label: 'Document Trees', icon: FolderTree },
  { id: 'benchmark', label: 'Benchmark', icon: BarChart3 },
]

function getInitialTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    if (saved === 'light' || saved === 'dark') return saved
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark'
  } catch {
    // ignore storage errors
  }
  return 'light'
}

export default function App() {
  const [tab, setTab] = useState<TabId>('ask')
  const [theme, setTheme] = useState<Theme>(getInitialTheme)
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [documents, setDocuments] = useState<DocumentSummary[]>([])
  const [llmSettings, setLlmSettings] = useState<LLMSettings | null>(() => loadLLMSettings())
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [focusTarget, setFocusTarget] = useState<FocusTarget | null>(null)
  const [askCompanyPreset, setAskCompanyPreset] = useState<string>('')

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'dark') {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      // ignore storage errors
    }
  }, [theme])

  const refreshDocuments = useCallback(async (): Promise<DocumentSummary[]> => {
    try {
      const res = await api.getDocuments()
      const docs = res.documents || []
      setDocuments(docs)
      return docs
    } catch {
      return []
    }
  }, [])

  useEffect(() => {
    api.getConfig().then(setConfig).catch(() => {})
    void refreshDocuments()
  }, [refreshDocuments])

  const handleSaveSettings = (next: LLMSettings | null) => {
    setLlmSettings(next)
    saveLLMSettings(next)
  }

  const handleInspectSection = (docId: string, sectionId: string) => {
    setFocusTarget({ docId, sectionId })
    setTab('library')
  }

  const handleAskCompany = (company: string) => {
    setAskCompanyPreset(company)
    setTab('ask')
  }

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
  const activeLLM = Boolean(llmSettings?.api_key || config?.server_llm_configured)

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-slate-900 transition-colors duration-200 dark:bg-[#0B0F17] dark:text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/90 backdrop-blur-md transition-colors duration-200 dark:border-slate-800/90 dark:bg-[#0F1522]/90">
        <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
          {/* Brand */}
          <button
            type="button"
            onClick={() => setTab('ask')}
            className="flex items-center gap-3 text-left transition hover:opacity-90"
          >
            <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-slate-900 to-slate-700 text-white shadow-sm ring-1 ring-slate-900/10 dark:from-emerald-500 dark:to-teal-600 dark:text-slate-950 dark:ring-emerald-400/20">
              <GitBranch className="h-4.5 w-4.5" />
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                  FinSight
                </span>
                <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200/60 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30">
                  v2
                </span>
              </div>
              <div className="hidden text-[11px] text-slate-500 sm:block dark:text-slate-400">
                Tree-Based Financial Routing
              </div>
            </div>
          </button>

          {/* Center Tabs */}
          <nav className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-900/80">
            {TABS.map(({ id, label, icon: Icon }) => {
              const active = tab === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-800 dark:text-white dark:ring-slate-700'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${active ? 'text-emerald-600 dark:text-emerald-400' : ''}`} />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              )
            })}
          </nav>

          {/* Right Controls: Theme + LLM Settings */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-amber-300"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className={`inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition ${
                activeLLM
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:bg-slate-800'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  activeLLM
                    ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.7)]'
                    : 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.6)]'
                }`}
              />
              <span className="hidden md:inline">
                {llmSettings?.api_key
                  ? llmSettings.provider.toUpperCase()
                  : config?.server_llm_configured
                    ? config.server_provider?.toUpperCase()
                    : 'Preview Mode'}
              </span>
              <Settings className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main>
        {tab === 'ask' && (
          <AskView
            documents={documents}
            sampleQuestions={config?.sample_questions || []}
            llmSettings={llmSettings}
            serverConfigured={config?.server_llm_configured}
            onOpenSettings={() => setSettingsOpen(true)}
            onInspectSection={handleInspectSection}
            companyPreset={askCompanyPreset}
            onClearCompanyPreset={() => setAskCompanyPreset('')}
          />
        )}
        {tab === 'library' && (
          <LibraryView
            documents={documents}
            onRefreshDocuments={refreshDocuments}
            llmSettings={llmSettings}
            serverConfigured={config?.server_llm_configured}
            onOpenSettings={() => setSettingsOpen(true)}
            focusTarget={focusTarget}
            onClearFocusTarget={() => setFocusTarget(null)}
            onAskCompany={handleAskCompany}
          />
        )}
        {tab === 'benchmark' && <BenchmarkView />}
      </main>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        config={config}
        llmSettings={llmSettings}
        onSave={handleSaveSettings}
      />
    </div>
  )
}
