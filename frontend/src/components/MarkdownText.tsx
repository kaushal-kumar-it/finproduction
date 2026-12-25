import React from 'react'

interface MarkdownTextProps {
  content: string
  onCitationClick?: (sectionId: string) => void
  className?: string
}

/**
 * Lightweight, XSS-safe markdown renderer tailored for FinSight answers.
 * Highlights inline [DOC::s_X] section citations and financial reasoning cleanly.
 */
function renderInline(text: string, onCitationClick?: (sectionId: string) => void): React.ReactNode[] {
  const parts: React.ReactNode[] = []
  const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|\[[A-Za-z0-9_]+::s_\d+\])/g
  let last = 0
  let match: RegExpExecArray | null

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > last) {
      parts.push(text.slice(last, match.index))
    }
    const tok = match[0]
    if (tok.startsWith('**') && tok.endsWith('**')) {
      parts.push(
        <strong key={match.index} className="font-semibold text-slate-900 dark:text-white">
          {tok.slice(2, -2)}
        </strong>,
      )
    } else if (tok.startsWith('`') && tok.endsWith('`')) {
      parts.push(
        <code
          key={match.index}
          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[12px] text-slate-800 dark:bg-slate-800 dark:text-slate-200"
        >
          {tok.slice(1, -1)}
        </code>,
      )
    } else if (tok.startsWith('*') && tok.endsWith('*')) {
      parts.push(
        <em key={match.index} className="italic text-slate-600 dark:text-slate-400">
          {tok.slice(1, -1)}
        </em>,
      )
    } else if (tok.startsWith('[') && tok.includes('::s_') && tok.endsWith(']')) {
      const sid = tok.slice(1, -1)
      parts.push(
        <button
          key={match.index}
          type="button"
          onClick={() => onCitationClick?.(sid)}
          className="mx-0.5 inline-flex items-center rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-emerald-700 transition hover:border-emerald-300 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
        >
          {sid}
        </button>,
      )
    } else {
      parts.push(tok)
    }
    last = match.index + tok.length
  }

  if (last < text.length) {
    parts.push(text.slice(last))
  }
  return parts
}

export default function MarkdownText({ content, onCitationClick, className = '' }: MarkdownTextProps) {
  if (!content) return null
  const lines = content.split('\n')
  const blocks: React.ReactNode[] = []
  let i = 0

  while (i < lines.length) {
    const trimmed = lines[i].trim()

    if (!trimmed) {
      i++
      continue
    }

    if (/^FINAL ANSWER:/i.test(trimmed)) {
      i++
      continue
    }

    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = []
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''))
        i++
      }
      blocks.push(
        <div
          key={`q-${i}`}
          className="my-2 rounded-lg border-l-2 border-emerald-400/70 bg-slate-50 px-3 py-2 font-mono text-[12px] leading-relaxed text-slate-700 dark:border-emerald-500/60 dark:bg-slate-900/90 dark:text-slate-300"
        >
          {quoteLines.map((ql, idx) => (
            <div key={idx}>{renderInline(ql, onCitationClick)}</div>
          ))}
        </div>,
      )
      continue
    }

    if (/^#{1,3}\s+/.test(trimmed)) {
      const heading = trimmed.replace(/^#{1,3}\s+/, '')
      blocks.push(
        <h4 key={`h-${i}`} className="mt-3 mb-1 text-sm font-semibold text-slate-900 dark:text-white">
          {renderInline(heading, onCitationClick)}
        </h4>,
      )
      i++
      continue
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''))
        i++
      }
      blocks.push(
        <ul key={`ul-${i}`} className="my-1.5 list-disc space-y-1 pl-5 text-[13.5px] leading-relaxed text-slate-700 dark:text-slate-300">
          {items.map((it, idx) => (
            <li key={idx}>{renderInline(it, onCitationClick)}</li>
          ))}
        </ul>,
      )
      continue
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''))
        i++
      }
      blocks.push(
        <ol key={`ol-${i}`} className="my-1.5 list-decimal space-y-1 pl-5 text-[13.5px] leading-relaxed text-slate-700 dark:text-slate-300">
          {items.map((it, idx) => (
            <li key={idx}>{renderInline(it, onCitationClick)}</li>
          ))}
        </ol>,
      )
      continue
    }

    blocks.push(
      <p key={`p-${i}`} className="my-1.5 text-[13.5px] leading-relaxed text-slate-700 dark:text-slate-300">
        {renderInline(trimmed, onCitationClick)}
      </p>,
    )
    i++
  }

  return <div className={`space-y-0.5 ${className}`}>{blocks}</div>
}
