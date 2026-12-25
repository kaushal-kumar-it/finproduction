import React, { useEffect, useState } from 'react'
import { CheckCircle2, KeyRound, ShieldCheck, Trash2, X } from 'lucide-react'
import type { AppConfig, LLMSettings } from '../types'

interface SettingsModalProps {
  open: boolean
  onClose: () => void
  config: AppConfig | null
  llmSettings: LLMSettings | null
  onSave: (settings: LLMSettings | null) => void
}

export default function SettingsModal({ open, onClose, config, llmSettings, onSave }: SettingsModalProps) {
  const providers = config?.providers || {}
  const [provider, setProvider] = useState<string>(llmSettings?.provider || 'gemini')
  const [apiKey, setApiKey] = useState<string>(llmSettings?.api_key || '')
  const [baseUrl, setBaseUrl] = useState<string>(llmSettings?.base_url || '')
  const [routerModel, setRouterModel] = useState<string>(llmSettings?.router_model || '')
  const [answerModel, setAnswerModel] = useState<string>(llmSettings?.answer_model || '')

  useEffect(() => {
    if (!open) return
    const p = llmSettings?.provider || 'gemini'
    const preset = providers[p]
    setProvider(p)
    setApiKey(llmSettings?.api_key || '')
    setBaseUrl(llmSettings?.base_url || preset?.base_url || '')
    setRouterModel(llmSettings?.router_model || preset?.router_model || '')
    setAnswerModel(llmSettings?.answer_model || preset?.answer_model || '')
  }, [open, llmSettings, providers])

  if (!open) return null

  const selectProvider = (key: string) => {
    setProvider(key)
    const preset = providers[key]
    setBaseUrl(preset?.base_url || '')
    setRouterModel(preset?.router_model || '')
    setAnswerModel(preset?.answer_model || '')
  }

  const handleSave = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!apiKey.trim()) {
      onSave(null)
    } else {
      onSave({
        provider,
        api_key: apiKey.trim(),
        base_url: baseUrl.trim(),
        router_model: routerModel.trim(),
        answer_model: answerModel.trim(),
      })
    }
    onClose()
  }

  const handleClear = () => {
    setApiKey('')
    onSave(null)
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs dark:bg-black/70"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#111827]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-emerald-500 dark:text-slate-950">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">LLM Provider Settings</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Bring your own free or paid OpenAI-compatible API key
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-5 p-6">
          {config?.server_llm_configured && (
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div>
                A server-side API key is already active ({config.server_provider} •{' '}
                <span className="font-mono">{config.server_answer_model}</span>). Leave the key blank to use it, or add your own below to override.
              </div>
            </div>
          )}

          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Provider Preset
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {Object.entries(providers).map(([id, info]) => {
                const active = provider === id
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => selectProvider(id)}
                    className={`relative rounded-xl border px-3 py-2 text-left transition ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white shadow-sm dark:border-emerald-500 dark:bg-emerald-500/15 dark:text-emerald-200'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-semibold">{info.label}</div>
                    {info.free_tier && (
                      <span
                        className={`mt-0.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          active
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                        }`}
                      >
                        Free tier
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
            {providers[provider]?.note && (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{providers[provider].note}</p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              API Key
            </label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={provider === 'openai' ? 'sk-...' : provider === 'gemini' ? 'AIza...' : 'Enter your API key'}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-xs text-slate-900 outline-none transition focus:border-slate-900 focus:bg-white focus:ring-2 focus:ring-slate-900/10 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Router Model
              </label>
              <input
                type="text"
                value={routerModel}
                onChange={(e) => setRouterModel(e.target.value)}
                placeholder="gpt-4.1-mini"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none transition focus:border-slate-900 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Answer Model
              </label>
              <input
                type="text"
                value={answerModel}
                onChange={(e) => setAnswerModel(e.target.value)}
                placeholder="gpt-4.1"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none transition focus:border-slate-900 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Base URL
            </label>
            <input
              type="text"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://api.openai.com/v1"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none transition focus:border-slate-900 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-emerald-500"
            />
          </div>

          <div className="flex items-start gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-[11.5px] text-slate-600 dark:bg-slate-900/70 dark:text-slate-400">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            <span>
              Your API key is stored only in your browser&apos;s <code className="font-mono">localStorage</code> and sent per-request. The server never saves keys to disk or database.
            </span>
          </div>

          <div className="flex items-center justify-between pt-1">
            {llmSettings?.api_key ? (
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3 py-2 text-xs font-medium text-red-600 transition hover:bg-red-50 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove Key
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
              >
                Save Settings
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
