import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { LucideIcon } from 'lucide-react'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Code2,
  Download,
  ExternalLink,
  FileText,
  Info,
  Link2,
  Loader2,
  Quote,
  RotateCcw,
  Search,
  ShieldCheck,
  Table2,
  Type,
  XCircle,
} from 'lucide-react'
import { CheckCard, RecommendationCard } from './components/CheckCard'
import { fetchAndAnalyze, type AnalysisResult } from './lib/analyze'
import { APP_AUTHOR, APP_EMAIL, APP_VERSION, APP_YEAR } from './lib/app-meta'
import { downloadPdfReport } from './lib/pdf'

const REQUIREMENT_ICONS: Record<string, LucideIcon> = {
  headings: Type,
  faq: Code2,
  tables: Table2,
  blockquote: Quote,
  links: Link2,
}

const CHECKLIST = [
  ['Encabezados', 'H1 único y jerarquía H2/H3'],
  ['FAQPage', 'Schema de preguntas frecuentes'],
  ['Tablas HTML', 'Datos reales, no capturas'],
  ['Portavocía', 'Citas dentro de blockquote'],
  ['Enlaces', 'Texto ancla natural, sin URLs desnudas'],
]

const STEPS = [
  ['Pega la URL', 'Del publirreportaje publicado en hoy.es.'],
  ['PubliSEO lee el HTML', 'Descarga la página y revisa el checklist.'],
  ['Consulta el informe', 'Requisitos, recomendaciones y descarga en PDF o JSON.'],
]

const VERDICTS: Record<
  AnalysisResult['summary']['verdict'],
  { title: string; text: string; icon: LucideIcon; border: string; iconClass: string }
> = {
  ok: {
    title: 'El publirreportaje cumple los requisitos',
    text: 'Todos los puntos obligatorios del checklist están presentes.',
    icon: ShieldCheck,
    border: 'border-t-success',
    iconClass: 'bg-success/10 text-success',
  },
  warn: {
    title: 'Cumple, pero hay avisos',
    text: 'No hay requisitos incumplidos, aunque hay puntos que conviene revisar antes de dar el visto bueno.',
    icon: AlertTriangle,
    border: 'border-t-warning',
    iconClass: 'bg-warning/10 text-warning',
  },
  fail: {
    title: 'Hay requisitos sin cumplir',
    text: 'Revisa los puntos marcados en rojo. Alguno de los requisitos obligatorios no está en la página publicada.',
    icon: XCircle,
    border: 'border-t-danger',
    iconClass: 'bg-danger/10 text-danger',
  },
}

function validateUrl(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return 'Pega la URL publicada del publirreportaje.'

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return 'Eso no parece una URL válida. Debe empezar por http:// o https://.'
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return 'Solo se pueden analizar URLs http o https.'
  }

  const host = parsed.hostname.toLowerCase()
  if (host !== 'hoy.es' && !host.endsWith('.hoy.es')) {
    return 'PubliSEO solo analiza URLs de hoy.es o de sus subdominios.'
  }

  return null
}

function SummaryStat({ label, value, className }: { label: string; value: number; className: string }) {
  return (
    <div className="min-w-20 rounded-lg border border-line bg-white px-3 py-2 text-center">
      <p className={`font-serif text-2xl font-bold leading-none ${className}`}>{value}</p>
      <p className="mt-1 text-[10px] font-medium uppercase tracking-wider text-muted">{label}</p>
    </div>
  )
}

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
}

function App() {
  const [url, setUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<AnalysisResult | null>(null)
  const resultRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (result) {
      resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [result])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const validation = validateUrl(url)
    if (validation) {
      setError(validation)
      setResult(null)
      return
    }

    setLoading(true)
    setError('')
    setResult(null)

    try {
      const analysis = await fetchAndAnalyze(url.trim())
      setResult(analysis)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo analizar la página.')
    } finally {
      setLoading(false)
    }
  }

  const reset = () => {
    setUrl('')
    setError('')
    setResult(null)
  }

  const downloadJson = () => {
    if (!result) return
    const slug = new URL(result.finalUrl).pathname.split('/').filter(Boolean).pop() ?? 'informe'
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json;charset=utf-8' })
    const href = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = href
    link.download = `publiseo-${slug}.json`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(href)
  }

  const verdict = result ? VERDICTS[result.summary.verdict] : null
  const VerdictIcon = verdict?.icon

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur no-print">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <a href="./" className="flex items-center gap-2.5" aria-label="PubliSEO, inicio">
            <img
              src={`${import.meta.env.BASE_URL}favicon.svg`}
              alt=""
              width={36}
              height={36}
              className="h-9 w-9 shrink-0"
            />
            <span className="font-serif text-2xl font-bold tracking-tight">PubliSEO</span>
            <span className="mono rounded-full border border-line bg-white px-2 py-0.5 text-[10px] font-semibold text-muted">
              v{APP_VERSION}
            </span>
          </a>
          <div className="flex items-center gap-3 text-xs text-muted">
            <span className="hidden md:inline">Auditor SEO de publirreportajes</span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-16 pt-10 sm:px-6 sm:pt-14">
        <section className="max-w-4xl">
          <h1 className="max-w-4xl font-serif text-4xl font-bold leading-[1.08] tracking-tight sm:text-6xl">
            Análisis SEO de publirreportajes
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted">
            Pega la URL publicada del publirreportaje. PubliSEO lee la página y comprueba los requisitos SEO del
            cliente: encabezados, FAQPage, tablas reales, portavocía y enlaces naturales.
          </p>
        </section>

        <section className="mt-8 grid gap-5 lg:grid-cols-[1.25fr_0.75fr] lg:items-start">
          <div className="card p-5 sm:p-6 lg:h-[408px]">
            <form onSubmit={submit}>
              <label htmlFor="url" className="kicker">
                URL publicada
              </label>
              <div className="mt-2 flex flex-col gap-3 sm:flex-row">
                <div className="relative min-w-0 flex-1">
                  <Link2
                    size={18}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
                  />
                  <input
                    id="url"
                    type="url"
                    inputMode="url"
                    autoComplete="url"
                    spellCheck={false}
                    value={url}
                    onChange={(event) => {
                      setUrl(event.target.value)
                      if (error) setError('')
                    }}
                    placeholder="https://www.hoy.es/..."
                    className="input has-icon"
                    disabled={loading}
                  />
                </div>
                <button type="submit" disabled={loading} className="btn btn-primary shrink-0">
                  {loading ? <Loader2 size={17} className="animate-spin" /> : <Search size={17} />}
                  {loading ? 'Analizando…' : 'Analizar URL'}
                </button>
              </div>
            </form>

            <p className="mt-3 text-xs leading-relaxed text-muted">
              Solo páginas públicas de <strong className="font-medium text-ink-soft">hoy.es</strong>. No se guarda la
              URL ni el informe: el análisis se hace al vuelo y puedes descargarlo en PDF o JSON.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-lg border border-danger/20 bg-danger/5 px-3.5 py-3 text-sm text-danger"
              >
                <AlertTriangle size={17} className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="mt-5 border-t border-line pt-4">
              <p className="kicker text-[10px]">Cómo funciona</p>
              <ol className="mt-3 grid gap-3 sm:grid-cols-3">
                {STEPS.map(([title, detail], index) => (
                  <li key={title} className="flex gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red/10 text-[10px] font-bold text-red">
                      {index + 1}
                    </span>
                    <span className="min-w-0 text-xs leading-snug">
                      <span className="block font-semibold">{title}</span>
                      <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">{detail}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          <aside className="card p-5 sm:p-6 lg:h-[408px]">
            <div className="flex items-center gap-2">
              <Info size={16} className="text-red" />
              <h2 className="text-sm font-semibold">Qué se comprueba</h2>
            </div>
            <ul className="mt-4 space-y-3">
              {CHECKLIST.map(([title, detail]) => (
                <li key={title} className="flex items-start gap-2.5 text-sm">
                  <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-red" />
                  <span>
                    <span className="font-medium">{title}</span>
                    <span className="block text-xs leading-relaxed text-muted">{detail}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-5 border-t border-line pt-4 text-xs leading-relaxed text-muted">
              Al final del informe se añaden <strong className="font-medium text-ink-soft">recomendaciones</strong> que
              no bloquean la publicación.
            </p>
          </aside>
        </section>

        {loading && (
          <div
            className="card mt-6 flex items-start gap-3 p-5 text-sm text-muted"
            role="status"
            aria-live="polite"
          >
            <Loader2 size={18} className="mt-0.5 shrink-0 animate-spin text-red" />
            <div>
              <p className="font-medium text-ink">Leyendo la página publicada…</p>
              <p className="mt-1 text-xs">Descargando el HTML y revisando encabezados, FAQPage, tablas, citas y enlaces.</p>
            </div>
          </div>
        )}

        {result && verdict && VerdictIcon && (
          <section ref={resultRef} className="mt-10 scroll-mt-24" aria-live="polite">
            <div className={`card overflow-hidden border-t-4 ${verdict.border}`}>
              <div className="p-5 sm:p-6">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="kicker">Resultado</p>
                  <span
                    className="rounded-full border border-line bg-white px-2.5 py-1 text-[11px] font-medium text-ink-soft"
                    title={result.profile.description}
                  >
                    {result.profile.name}
                  </span>
                  <span className="ml-auto text-[11px] text-muted">Análisis: {formatDate(result.fetchedAt)}</span>
                </div>

                <div className="mt-5 flex flex-col gap-6 xl:flex-row xl:items-start xl:justify-between">
                  <div className="min-w-0">
                    <div className="flex items-start gap-3">
                      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${verdict.iconClass}`}>
                        <VerdictIcon size={23} strokeWidth={1.8} />
                      </span>
                      <div>
                        <h2 className="font-serif text-2xl font-bold leading-tight sm:text-3xl">{verdict.title}</h2>
                        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted">{verdict.text}</p>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-full bg-paper px-2.5 py-1 font-medium text-muted">URL analizada</span>
                      <a
                        href={result.finalUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-w-0 items-center gap-1 break-all text-red hover:underline"
                      >
                        {result.finalUrl}
                        <ExternalLink size={12} className="shrink-0" />
                      </a>
                    </div>
                    <p className="mt-2 line-clamp-2 text-xs text-muted" title={result.page.title}>
                      {result.page.title || 'Sin título'}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-col gap-3">
                    <div className="grid grid-cols-3 gap-2">
                      <SummaryStat label="Cumplen" value={result.summary.passed} className="text-success" />
                      <SummaryStat label="No cumplen" value={result.summary.failed} className="text-danger" />
                      <SummaryStat label="Avisos" value={result.summary.warnings} className="text-warning" />
                    </div>
                    <div className="flex gap-2 no-print">
                      <button type="button" onClick={downloadJson} className="btn btn-secondary flex-1 px-3 py-2 text-xs">
                        <Download size={14} /> JSON
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void downloadPdfReport(result)
                        }}
                        className="btn btn-secondary flex-1 px-3 py-2 text-xs"
                        title="Descargar informe en PDF para el cliente"
                      >
                        <FileText size={14} /> PDF cliente
                      </button>
                    </div>
                  </div>
                </div>

                <details className="mt-5 border-t border-line pt-4">
                  <summary className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-muted hover:text-ink">
                    Datos de la página
                    <ChevronDown size={14} className="ml-auto" />
                  </summary>
                  <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                      <dt className="font-medium uppercase tracking-wide text-muted">Title</dt>
                      <dd className="mt-1 break-words text-ink-soft">{result.page.title || '—'}</dd>
                    </div>
                    <div>
                      <dt className="font-medium uppercase tracking-wide text-muted">H1</dt>
                      <dd className="mt-1 break-words text-ink-soft">{result.page.h1 || '—'}</dd>
                    </div>
                    <div>
                      <dt className="font-medium uppercase tracking-wide text-muted">Canonical</dt>
                      <dd className="mt-1 break-all text-ink-soft">{result.page.canonical || '—'}</dd>
                    </div>
                    <div>
                      <dt className="font-medium uppercase tracking-wide text-muted">Idioma</dt>
                      <dd className="mt-1 text-ink-soft">{result.page.lang || '—'}</dd>
                    </div>
                    <div>
                      <dt className="font-medium uppercase tracking-wide text-muted">Contenido</dt>
                      <dd className="mt-1 text-ink-soft">
                        {result.page.wordCount} palabras · {result.page.images} imágenes · {result.page.links} enlaces
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium uppercase tracking-wide text-muted">Meta descripción</dt>
                      <dd className="mt-1 break-words text-ink-soft">{result.page.metaDescription || '—'}</dd>
                    </div>
                  </dl>
                </details>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="kicker">Checklist del cliente</p>
                <h2 className="mt-1 font-serif text-2xl font-bold">Requisitos</h2>
              </div>
              <span className="text-xs text-muted">
                {result.summary.passed} de {result.summary.total} cumplen
              </span>
            </div>

            <div className="mt-3 grid gap-3">
              {result.requirements.map((check) => (
                <CheckCard
                  key={`${result.fetchedAt}-${check.id}`}
                  check={check}
                  icon={REQUIREMENT_ICONS[check.id] ?? FileText}
                />
              ))}
            </div>

            <div className="mt-10 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="kicker">No bloquean la publicación</p>
                <h2 className="mt-1 font-serif text-2xl font-bold">Recomendaciones</h2>
              </div>
              <span className="text-xs text-muted">Mejoras opcionales de SEO y publicación</span>
            </div>

            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {result.recommendations.map((check) => (
                <RecommendationCard key={check.id} check={check} />
              ))}
            </div>

            <div className="mt-6 flex justify-end no-print">
              <button type="button" onClick={reset} className="btn btn-secondary text-xs">
                <RotateCcw size={14} /> Analizar otra URL
              </button>
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-line py-6 no-print">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-xs text-muted sm:flex-row sm:px-6">
          <span>PubliSEO · comprobación SEO de publirreportajes</span>
          <span>
            © {APP_YEAR} {APP_AUTHOR} ·{' '}
            <a href={`mailto:${APP_EMAIL}`} className="text-red hover:underline">
              {APP_EMAIL}
            </a>
          </span>
        </div>
      </footer>
    </div>
  )
}

export default App
