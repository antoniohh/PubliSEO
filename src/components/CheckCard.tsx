import type { LucideIcon } from 'lucide-react'
import { AlertTriangle, CheckCircle2, Code2, XCircle } from 'lucide-react'
import type { Check, CheckStatus } from '../lib/analyze'

const TONES: Record<
  CheckStatus,
  {
    label: string
    border: string
    text: string
    soft: string
    iconBg: string
    icon: LucideIcon
  }
> = {
  pass: {
    label: 'Cumple',
    border: 'border-l-success',
    text: 'text-success',
    soft: 'bg-success/5',
    iconBg: 'bg-success/10 text-success',
    icon: CheckCircle2,
  },
  fail: {
    label: 'No cumple',
    border: 'border-l-danger',
    text: 'text-danger',
    soft: 'bg-danger/5',
    iconBg: 'bg-danger/10 text-danger',
    icon: XCircle,
  },
  warn: {
    label: 'Aviso',
    border: 'border-l-warning',
    text: 'text-warning',
    soft: 'bg-warning/5',
    iconBg: 'bg-warning/10 text-warning',
    icon: AlertTriangle,
  },
}

export function StatusBadge({ status }: { status: CheckStatus }) {
  const tone = TONES[status]
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide ${tone.soft} ${tone.text}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {tone.label}
    </span>
  )
}

export function CheckCard({
  check,
  icon: Icon,
}: {
  check: Check
  icon: LucideIcon
}) {
  const tone = TONES[check.status]
  const StatusIcon = tone.icon

  return (
    <article className={`card min-w-0 border-l-4 ${tone.border} p-4 sm:p-5`}>
      <div className="flex items-start gap-3">
        <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tone.iconBg}`}>
          <Icon size={18} strokeWidth={1.8} />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-serif text-lg font-bold leading-tight">{check.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted">{check.description}</p>
            </div>
            <StatusBadge status={check.status} />
          </div>

          <p className={`mt-3 flex items-start gap-2 text-sm font-medium leading-relaxed ${tone.text}`}>
            <StatusIcon size={16} className="mt-0.5 shrink-0" />
            <span>{check.summary}</span>
          </p>

          <div className="mt-4 border-t border-line pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
                <Code2 size={14} className="text-red" /> Evidencia
              </p>
              <span className="text-[10px] text-muted">Prueba extraída del HTML publicado</span>
            </div>

            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-ink-soft">
              {check.details.map((detail, index) => (
                <li key={`${check.id}-${index}`} className="break-words">
                  {detail}
                </li>
              ))}
            </ul>

            <div className="mt-3 space-y-3">
              {check.evidence.map((item, index) => (
                <figure
                  key={`${check.id}-evidence-${index}`}
                  className="overflow-hidden rounded-lg border border-line bg-paper/70"
                >
                  <figcaption className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-paper-deep/60 px-3 py-2">
                    <span className="text-[11px] font-semibold text-ink-soft">{item.label}</span>
                    <span className="mono rounded bg-white/70 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-muted">
                      {item.language}
                    </span>
                  </figcaption>
                  <pre className="evidence-code overflow-x-auto px-3 py-2.5 text-[11px] leading-relaxed text-ink-soft">
                    <code className="mono whitespace-pre-wrap break-words">{item.code}</code>
                  </pre>
                </figure>
              ))}
            </div>
          </div>
        </div>
      </div>
    </article>
  )
}

export function RecommendationCard({ check }: { check: Check }) {
  const ok = check.status === 'pass'
  const Icon = ok ? CheckCircle2 : AlertTriangle

  return (
    <article className="card min-w-0 p-4">
      <div className="flex items-start gap-3">
        <span
          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
            ok ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'
          }`}
        >
          <Icon size={16} strokeWidth={1.8} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-sm font-semibold leading-snug">{check.title}</h3>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                ok ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'
              }`}
            >
              {ok ? 'OK' : 'Mejorable'}
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted">{check.description}</p>
          <p className="mt-2 break-words text-xs font-medium text-ink-soft">{check.summary}</p>
          {!ok && check.details.length > 0 && (
            <p className="mt-1 break-words text-[11px] leading-relaxed text-muted">{check.details[0]}</p>
          )}
        </div>
      </div>
    </article>
  )
}
