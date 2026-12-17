export type CheckStatus = 'pass' | 'fail' | 'warn'

export type EvidenceLanguage = 'html' | 'json' | 'text'

export type EvidenceItem = {
  label: string
  language: EvidenceLanguage
  code: string
}

export type Check = {
  id: string
  title: string
  description: string
  status: CheckStatus
  summary: string
  details: string[]
  evidence: EvidenceItem[]
}

export type Profile = {
  id: string
  name: string
  description: string
  expectedFaq?: number
  expectedTableRows?: number
  quoteExpected: boolean
  quoteHint?: string
}

export type AnalysisResult = {
  url: string
  finalUrl: string
  fetchedAt: string
  profile: Profile
  page: {
    title: string
    h1: string
    metaDescription: string
    canonical: string
    lang: string
    wordCount: number
    images: number
    links: number
  }
  requirements: Check[]
  recommendations: Check[]
  summary: {
    passed: number
    failed: number
    warnings: number
    total: number
    verdict: 'ok' | 'warn' | 'fail'
  }
}

type Heading = { level: number; text: string }

const PROFILES: Profile[] = [
  {
    id: 'extremadura-philip-morris',
    name: 'Extremadura y Philip Morris',
    description: 'Publirreportaje sobre el campo extremeño, el cultivo y ESG.',
    expectedFaq: 2,
    expectedTableRows: 6,
    quoteExpected: true,
    quoteHint: 'Cesare Trippella',
  },
  {
    id: 'philip-morris-espana',
    name: 'Philip Morris en España',
    description: 'Publirreportaje sobre la huella y la transformación de Philip Morris en España.',
    expectedFaq: 4,
    expectedTableRows: 11,
    quoteExpected: false,
  },
  {
    id: 'generic',
    name: 'Checklist genérico',
    description: 'No se ha identificado el publirreportaje concreto; se aplica el checklist común de los documentos.',
    quoteExpected: false,
  },
]

function detectProfile(title: string, h1: string, url: string): Profile {
  const haystack = `${title} ${h1} ${url}`.toLowerCase()
  const match = PROFILES.find((profile) => {
    if (profile.id === 'extremadura-philip-morris') {
      return (
        /extremadura\s+y\s+philip\s+morris/i.test(haystack) ||
        /tres\s+d[eé]cadas\s+transformando/i.test(haystack) ||
        /transformando\s+el\s+campo\s+extreme[nñ]o/i.test(haystack)
      )
    }
    if (profile.id === 'philip-morris-espana') {
      return (
        /philip\s+morris\s+en\s+espa[nñ]a/i.test(haystack) ||
        /transformaci[oó]n\s+de\s+una\s+compa[nñ][ií]a/i.test(haystack) ||
        /huella\s+philip\s+morris/i.test(haystack)
      )
    }
    return true
  })

  return match ?? PROFILES[PROFILES.length - 1]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function textOf(element: Element | null): string {
  return (element?.textContent ?? '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim()
}

function truncate(value: string, max: number): string {
  if (value.length <= max) return value
  return `${value.slice(0, max - 1).trimEnd()}…`
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function escapeAttr(value: string): string {
  return escapeHtml(value).replace(/"/g, '&quot;')
}

function formatHtmlSnippet(raw: string, max = 2600): string {
  const formatted = raw
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/>\s*</g, '>\n<')
  if (formatted.length <= max) return formatted
  return `${formatted.slice(0, max - 42).trimEnd()}\n<!-- … extracto truncado (${formatted.length} caracteres en total) -->`
}

function formatJsonSnippet(value: unknown, max = 2600): string {
  const pretty = JSON.stringify(value, null, 2)
  if (pretty.length <= max) return pretty
  return `${pretty.slice(0, max - 34).trimEnd()}\n// … extracto truncado (${pretty.length} caracteres en total)`
}

function parseJsonLd(doc: Document): unknown[] {
  const values: unknown[] = []
  Array.from(doc.querySelectorAll('script[type="application/ld+json"]')).forEach((script) => {
    const raw = (script.textContent ?? '').trim()
    if (!raw) return
    try {
      values.push(JSON.parse(raw))
    } catch {
      // Un JSON-LD roto no debe impedir el resto del análisis.
    }
  })
  return values
}

function flattenObjects(value: unknown): Record<string, unknown>[] {
  const result: Record<string, unknown>[] = []
  const seen = new Set<object>()

  const visit = (current: unknown): void => {
    if (Array.isArray(current)) {
      current.forEach(visit)
      return
    }
    if (!isRecord(current) || seen.has(current)) return
    seen.add(current)
    result.push(current)
    Object.keys(current).forEach((key) => visit(current[key]))
  }

  visit(value)
  return result
}

function typesOf(object: Record<string, unknown>): string[] {
  const type = object['@type']
  if (typeof type === 'string') return [type]
  if (Array.isArray(type)) return type.filter((item): item is string => typeof item === 'string')
  return []
}

type FaqQuestion = { question: string; answer: string }

type FaqCollection = { questions: FaqQuestion[]; formats: string[]; evidence: EvidenceItem[] }

function hasItemtype(element: Element, type: string): boolean {
  const raw = element.getAttribute('itemtype') ?? ''
  return raw.split(/\s+/).some((value) => {
    const normalized = value.replace(/^http:/i, 'https:').replace(/\/$/, '').toLowerCase()
    return normalized === `https://schema.org/${type.toLowerCase()}`
  })
}

function hasItemprop(element: Element, prop: string): boolean {
  const raw = element.getAttribute('itemprop') ?? ''
  return raw.split(/\s+/).includes(prop)
}

function firstItemprop(root: Element, prop: string): Element | null {
  const elements = Array.from(root.querySelectorAll('[itemprop]'))
  return elements.find((element) => hasItemprop(element, prop)) ?? null
}

function collectFaq(doc: Document): FaqCollection {
  const questions: FaqQuestion[] = []
  const formats: string[] = []
  const evidence: EvidenceItem[] = []
  const seen = new Set<string>()

  const addQuestion = (question: string, answer: string): void => {
    const cleanQuestion = question.trim()
    if (!cleanQuestion || seen.has(cleanQuestion)) return
    seen.add(cleanQuestion)
    questions.push({ question: cleanQuestion, answer: answer.trim() })
  }

  // 1) JSON-LD: <script type="application/ld+json"> con @type FAQPage.
  const objects = flattenObjects(parseJsonLd(doc))
  const faqPages = objects.filter((object) => typesOf(object).includes('FAQPage'))
  if (faqPages.length > 0) {
    formats.push('JSON-LD')
    faqPages.forEach((page, pageIndex) => {
      const entities = page.mainEntity
      const candidates = Array.isArray(entities) ? entities : entities ? [entities] : []
      candidates.forEach((item) => {
        if (!isRecord(item) || !typesOf(item).includes('Question')) return
        const question = typeof item.name === 'string' ? item.name : ''
        const answerObject = isRecord(item.acceptedAnswer) ? item.acceptedAnswer : null
        const answer = answerObject && typeof answerObject.text === 'string' ? answerObject.text : ''
        addQuestion(question, answer)
      })
      if (evidence.length < 2) {
        evidence.push({
          label: pageIndex === 0 ? 'JSON-LD FAQPage detectado' : `JSON-LD FAQPage ${pageIndex + 1}`,
          language: 'json',
          code: formatJsonSnippet(page),
        })
      }
    })
  }

  // 2) Microdatos: itemscope itemtype="https://schema.org/FAQPage".
  const microdataPages = Array.from(doc.querySelectorAll('[itemscope]')).filter((element) =>
    hasItemtype(element, 'FAQPage'),
  )
  if (microdataPages.length > 0) {
    formats.push('microdatos')
    microdataPages.forEach((page, pageIndex) => {
      const questionElements = Array.from(page.querySelectorAll('[itemscope][itemtype]')).filter(
        (element) => hasItemtype(element, 'Question') && hasItemprop(element, 'mainEntity'),
      )
      questionElements.forEach((questionElement) => {
        const nameElement = firstItemprop(questionElement, 'name')
        const answerContainer = firstItemprop(questionElement, 'acceptedAnswer')
        const answerTextElement = answerContainer ? firstItemprop(answerContainer, 'text') : null
        addQuestion(
          textOf(nameElement),
          textOf(answerTextElement ?? answerContainer),
        )
      })
      if (evidence.length < 2) {
        evidence.push({
          label:
            pageIndex === 0
              ? 'Microdatos FAQPage detectados en el HTML'
              : `Microdatos FAQPage ${pageIndex + 1}`,
          language: 'html',
          code: formatHtmlSnippet(page.outerHTML),
        })
      }
    })
  }

  return { questions, formats, evidence }
}

function hasArticleSchema(doc: Document): { found: boolean; hasAuthor: boolean; hasDate: boolean } {
  const objects = flattenObjects(parseJsonLd(doc))
  const articleTypes = ['Article', 'NewsArticle', 'BlogPosting', 'ReportageNewsArticle', 'LiveBlogPosting']
  const nodes = objects.filter((object) => typesOf(object).some((type) => articleTypes.includes(type)))
  const hasAuthor = nodes.some((node) => Boolean(node.author))
  const hasDate = nodes.some((node) => Boolean(node.datePublished))
  return { found: nodes.length > 0, hasAuthor, hasDate }
}

function mainContent(doc: Document): Element {
  const clone = doc.cloneNode(true) as Document
  clone
    .querySelectorAll('script, style, noscript, header, nav, footer, aside, form, button, iframe, svg, canvas')
    .forEach((element) => element.remove())

  const articles = Array.from(clone.querySelectorAll('article'))
  if (articles.length > 0) {
    return articles.sort((a, b) => textOf(b).length - textOf(a).length)[0]
  }
  return clone.querySelector('main') ?? clone.body
}

function headingItems(content: Element): Heading[] {
  return Array.from(content.querySelectorAll('h1, h2, h3, h4, h5, h6'))
    .map((element) => ({
      level: Number(element.tagName.slice(1)),
      text: textOf(element),
    }))
    .filter((heading) => heading.text.length > 0)
}

function isNakedAnchor(text: string, rawHref: string, absoluteHref: string): boolean {
  if (!text) return true
  if (/^(https?:\/\/|www\.)/i.test(text)) return true
  if (/^\/[a-z0-9]/i.test(text)) return true
  if (text === rawHref || text === absoluteHref) return true
  const cleanText = text.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '')
  const cleanHref = rawHref.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '')
  return cleanText === cleanHref
}

function makeRecommendation(
  id: string,
  title: string,
  description: string,
  passed: boolean,
  summary: string,
  details: string[],
): Check {
  return {
    id,
    title,
    description,
    status: passed ? 'pass' : 'warn',
    summary,
    details,
    evidence: [],
  }
}

export function analyzeHtml(html: string, url: string, finalUrl: string): AnalysisResult {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const content = mainContent(doc)
  const contentText = textOf(content)
  const title = textOf(doc.querySelector('title'))
  const h1Element = content.querySelector('h1') ?? doc.querySelector('h1')
  const h1 = textOf(h1Element)
  const metaDescription =
    doc.querySelector('meta[name="description"]')?.getAttribute('content')?.trim() ?? ''
  const canonical = doc.querySelector('link[rel="canonical"]')?.getAttribute('href')?.trim() ?? ''
  const lang = doc.documentElement.getAttribute('lang')?.trim() ?? ''
  const profile = detectProfile(title, h1, finalUrl)

  // ---------- Encabezados ----------
  let headings = headingItems(content)
  if (headings.length === 0) {
    headings = Array.from(doc.querySelectorAll('h1, h2, h3, h4, h5, h6'))
      .map((element) => ({ level: Number(element.tagName.slice(1)), text: textOf(element) }))
      .filter((heading) => heading.text.length > 0)
  }

  const hierarchy: Heading[] = [...headings]
  if (!hierarchy.some((heading) => heading.level === 1) && h1) {
    hierarchy.unshift({ level: 1, text: h1 })
  }

  const h1Count = doc.querySelectorAll('h1').length
  const h2Count = headings.filter((heading) => heading.level === 2).length
  const h3Count = headings.filter((heading) => heading.level === 3).length
  const skips: string[] = []

  hierarchy.forEach((heading, index) => {
    if (index === 0) {
      if (heading.level > 1) skips.push(`Empieza en H${heading.level} sin un H1 previo`)
      return
    }
    const previous = hierarchy[index - 1]
    if (heading.level > previous.level + 1) {
      skips.push(`Salto H${previous.level} → H${heading.level} en “${truncate(heading.text, 60)}”`)
    }
  })

  const headingsPass = h1Count === 1 && Boolean(h1) && h2Count >= 1 && h3Count >= 1 && skips.length === 0
  const headingDetails = [
    `H1: ${h1Count}${h1 ? ` · “${truncate(h1, 110)}”` : ''}`,
    `H2: ${h2Count} · H3: ${h3Count}`,
    ...skips.map((skip) => `⚠ ${skip}`),
    ...headings.slice(0, 10).map((heading) => `H${heading.level} · ${truncate(heading.text, 95)}`),
  ]
  if (headings.length > 10) headingDetails.push(`… y ${headings.length - 10} encabezados más`)
  if (h1Count === 0) headingDetails.push('No se ha encontrado ningún H1.')
  if (h1Count > 1) headingDetails.push('Hay más de un H1 en la página.')
  if (h2Count === 0) headingDetails.push('No se ha encontrado ningún H2.')
  if (h3Count === 0) headingDetails.push('No se ha encontrado ningún H3.')

  const headingCodeLines = hierarchy
    .slice(0, 14)
    .map((heading) => `<h${heading.level}>${escapeHtml(heading.text)}</h${heading.level}>`)
  if (hierarchy.length > 14) {
    headingCodeLines.push(`<!-- … y ${hierarchy.length - 14} encabezados más -->`)
  }
  if (headingCodeLines.length === 0) {
    headingCodeLines.push('<!-- No se encontraron encabezados <h1>, <h2> ni <h3> en el contenido -->')
  }
  const headingsEvidence: EvidenceItem[] = [
    {
      label: 'Secuencia real de encabezados en el HTML',
      language: 'html',
      code: headingCodeLines.join('\n'),
    },
  ]

  const headingsCheck: Check = {
    id: 'headings',
    title: 'Encabezados HTML H1, H2 y H3',
    description:
      'Los títulos deben usar correctamente las etiquetas <h1>, <h2> y <h3> según el texto optimizado.',
    status: headingsPass ? 'pass' : 'fail',
    summary: headingsPass
      ? `H1 único y estructura correcta (${h2Count} H2, ${h3Count} H3).`
      : h1Count !== 1
        ? `Hay ${h1Count} H1; debe haber exactamente uno.`
        : skips.length > 0
          ? 'La jerarquía de encabezados tiene saltos.'
          : 'Falta algún nivel obligatorio (H2 o H3).',
    details: headingDetails,
    evidence: headingsEvidence,
  }

  // ---------- FAQPage ----------
  const faqCollection = collectFaq(doc)
  const faqQuestions = faqCollection.questions
  const faqVisible = /preguntas\s+frecuentes/i.test(contentText)
  let faqStatus: CheckStatus = 'pass'
  let faqSummary = `FAQPage con ${faqQuestions.length} pregunta${faqQuestions.length === 1 ? '' : 's'}.`

  if (faqQuestions.length === 0) {
    faqStatus = 'fail'
    faqSummary = 'No se ha encontrado un marcado FAQPage válido con preguntas.'
  } else if (!faqVisible) {
    faqStatus = 'warn'
    faqSummary = 'El FAQPage existe, pero no se localiza el bloque visible de preguntas frecuentes.'
  }

  if (profile.expectedFaq !== undefined) {
    if (faqQuestions.length > 0 && faqQuestions.length < profile.expectedFaq) {
      faqStatus = faqStatus === 'fail' ? 'fail' : 'warn'
      faqSummary += ` El documento de referencia tiene ${profile.expectedFaq} preguntas.`
    }
  }

  const faqDetails = [
    `Formato detectado: ${faqCollection.formats.length > 0 ? faqCollection.formats.join(', ') : 'ninguno'}`,
    `Preguntas detectadas en FAQPage: ${faqQuestions.length}`,
    ...faqQuestions.slice(0, 5).map((item) => `· ${truncate(item.question, 110)}`),
    `Bloque visible “Preguntas frecuentes”: ${faqVisible ? 'sí' : 'no'}`,
  ]
  if (profile.expectedFaq !== undefined) {
    faqDetails.push(`Referencia del documento: ${profile.expectedFaq} preguntas.`)
  }
  if (faqQuestions.length === 0) {
    faqDetails.push('Añade el marcado FAQPage (JSON-LD o microdatos) con las preguntas y respuestas del texto.')
  }

  const faqEvidence: EvidenceItem[] = [...faqCollection.evidence]
  if (faqEvidence.length === 0) {
    faqEvidence.push({
      label: 'Búsqueda de FAQPage en el HTML',
      language: 'html',
      code: '<!-- No se encontró JSON-LD FAQPage ni microdatos itemscope itemtype="https://schema.org/FAQPage" -->',
    })
  }

  const faqCheck: Check = {
    id: 'faq',
    title: 'Marcado Schema FAQPage',
    description:
      'Debe existir marcado FAQPage de Schema.org (JSON-LD o microdatos) para las preguntas frecuentes finales.',
    status: faqStatus,
    summary: faqSummary,
    details: faqDetails,
    evidence: faqEvidence,
  }

  // ---------- Tablas HTML ----------
  const tableElements = Array.from(content.querySelectorAll('table'))
  const tableInfo = tableElements.map((element) => {
    const rows = Array.from(element.querySelectorAll('tr'))
    const columns = rows.reduce((max, row) => {
      const count = row.querySelectorAll('th, td').length
      return Math.max(max, count)
    }, 0)
    const textLength = textOf(element).length
    const images = element.querySelectorAll('img').length
    const firstRow = rows[0] ? textOf(rows[0]) : ''
    const rowCount = rows.length
    return {
      element,
      rows: rowCount,
      columns,
      textLength,
      images,
      firstRow,
      real: rowCount >= 2 && columns >= 2 && textLength >= 20,
    }
  })
  const realTables = tableInfo.filter((table) => table.real)
  const contentImages = content.querySelectorAll('img').length
  let tableStatus: CheckStatus = realTables.length > 0 ? 'pass' : 'fail'
  let tableSummary =
    realTables.length > 0
      ? `${realTables.length} tabla${realTables.length === 1 ? '' : 's'} HTML real${realTables.length === 1 ? '' : 'es'}.`
      : 'No se ha encontrado ninguna tabla HTML real.'

  const tableDetails = [
    `Tablas HTML encontradas: ${tableElements.length}`,
    ...tableInfo.slice(0, 4).map(
      (table, index) =>
        `Tabla ${index + 1}: ${table.rows} filas × ${table.columns} columnas · ${table.textLength} caracteres · encabezado “${truncate(table.firstRow, 70)}”`,
    ),
    `Imágenes dentro de tablas: ${tableInfo.reduce((sum, table) => sum + table.images, 0)}`,
    `Imágenes en el contenido: ${contentImages}`,
  ]

  const maxDataRows = tableInfo.reduce((max, table) => Math.max(max, table.rows - 1), 0)
  if (profile.expectedTableRows !== undefined && realTables.length > 0) {
    tableDetails.push(`Referencia del documento: ~${profile.expectedTableRows} filas de datos.`)
    if (maxDataRows < profile.expectedTableRows && tableStatus === 'pass') {
      // La tabla sigue siendo HTML real, pero conviene avisar de la diferencia.
      tableStatus = 'warn'
      tableSummary += ` La tabla más grande tiene ${maxDataRows} filas de datos; se esperaban ~${profile.expectedTableRows}.`
    }
  }

  if (realTables.length === 0) {
    if (contentImages > 0) {
      tableDetails.push('Hay imágenes en el contenido, pero ninguna tabla HTML; comprueba que los datos no estén como captura.')
    }
    tableDetails.push('Los datos deben ir en <table> con filas y celdas de texto, no en una imagen.')
  }

  const tableEvidence: EvidenceItem[] = []
  if (realTables.length > 0) {
    tableEvidence.push({
      label: `Código HTML de la tabla detectada (${realTables[0].rows} filas × ${realTables[0].columns} columnas)`,
      language: 'html',
      code: formatHtmlSnippet(realTables[0].element.outerHTML),
    })
  } else if (tableElements.length > 0) {
    tableEvidence.push({
      label: 'Tabla encontrada (sin estructura de datos suficiente)',
      language: 'html',
      code: formatHtmlSnippet(tableElements[0].outerHTML),
    })
  } else if (contentImages > 0) {
    const firstImage = content.querySelector('img')
    tableEvidence.push({
      label: 'Imagen encontrada en el contenido (no hay ninguna tabla HTML)',
      language: 'html',
      code: firstImage
        ? formatHtmlSnippet(firstImage.outerHTML, 900)
        : '<!-- Hay imágenes en el contenido, pero ninguna tabla HTML -->',
    })
  } else {
    tableEvidence.push({
      label: 'Búsqueda de tablas HTML',
      language: 'html',
      code: '<!-- No se encontró ninguna tabla <table> en el contenido analizado -->',
    })
  }

  const tablesCheck: Check = {
    id: 'tables',
    title: 'Tablas HTML reales',
    description:
      'Las tablas de impacto, inversión o datos deben estar maquetadas en HTML, nunca como imagen o captura.',
    status: tableStatus,
    summary: tableSummary,
    details: tableDetails,
    evidence: tableEvidence,
  }

  // ---------- Blockquote ----------
  const blockquoteElements = Array.from(content.querySelectorAll('blockquote')).filter(
    (blockquote) => textOf(blockquote).length > 0,
  )
  const blockquotes = blockquoteElements.map((blockquote) => textOf(blockquote))
  const quoteLikeElements = Array.from(content.querySelectorAll('p, li')).filter((element) =>
    /«[^»]{35,}»|“[^”]{35,}”|"[^"]{35,}"/.test(textOf(element)),
  )
  const quoteLike = quoteLikeElements.length

  let quoteStatus: CheckStatus = 'pass'
  let quoteSummary = `${blockquotes.length} cita${blockquotes.length === 1 ? '' : 's'} en <blockquote>.`
  const quoteDetails: string[] = [`Blockquotes detectados: ${blockquotes.length}`]
  if (blockquotes.length > 0) {
    quoteDetails.push(...blockquotes.slice(0, 2).map((text) => `· “${truncate(text, 140)}”`))
    if (profile.quoteExpected && profile.quoteHint && !blockquotes.join(' ').toLowerCase().includes(profile.quoteHint.toLowerCase())) {
      quoteStatus = 'warn'
      quoteSummary = 'Hay blockquote, pero no se localiza en él la declaración de ' + profile.quoteHint + '.'
      quoteDetails.push(`Referencia del documento: la declaración de ${profile.quoteHint} debe ir en <blockquote>.`)
    }
  } else if (quoteLike > 0) {
    quoteStatus = 'fail'
    quoteSummary = `Hay ${quoteLike} texto${quoteLike === 1 ? '' : 's'} entrecomillado${quoteLike === 1 ? '' : 's'} fuera de <blockquote>.`
    quoteDetails.push('Se han detectado comillas en párrafos o listas, pero no dentro de <blockquote>.')
  } else if (profile.quoteExpected) {
    quoteStatus = 'fail'
    quoteSummary = 'El documento exige un <blockquote> para la declaración del portavoz.'
    quoteDetails.push(
      profile.quoteHint
        ? `Falta la declaración de ${profile.quoteHint} envuelta en <blockquote>.`
        : 'No se ha encontrado ningún <blockquote>.',
    )
  } else {
    quoteStatus = 'warn'
    quoteSummary = 'No se detectan citas; si el texto incluye declaraciones, deben ir en <blockquote>.'
    quoteDetails.push('No hay blockquotes. El documento indica que cualquier cita de portavoz debe ir en <blockquote>.')
  }

  const quoteEvidence: EvidenceItem[] = []
  if (blockquoteElements.length > 0) {
    blockquoteElements.slice(0, 2).forEach((element, index) => {
      quoteEvidence.push({
        label:
          index === 0
            ? 'Código HTML del <blockquote> detectado'
            : `Código HTML del <blockquote> ${index + 1}`,
        language: 'html',
        code: formatHtmlSnippet(element.outerHTML, 1600),
      })
    })
  } else if (quoteLikeElements.length > 0) {
    quoteLikeElements.slice(0, 2).forEach((element, index) => {
      quoteEvidence.push({
        label:
          index === 0
            ? 'Texto entrecomillado fuera de <blockquote>'
            : `Otro texto entrecomillado fuera de <blockquote> (${index + 1})`,
        language: 'html',
        code: formatHtmlSnippet(element.outerHTML, 1200),
      })
    })
  } else {
    const missingQuote = profile.quoteHint
      ? `\n     ni la declaración de ${escapeHtml(profile.quoteHint)}`
      : ''
    quoteEvidence.push({
      label: 'Búsqueda de <blockquote> en el contenido',
      language: 'html',
      code: profile.quoteExpected
        ? `<!-- No se encontró ningún <blockquote> en el contenido${missingQuote} -->`
        : '<!-- No se detectaron citas entrecomilladas ni <blockquote> en el contenido -->',
    })
  }

  const quotesCheck: Check = {
    id: 'blockquote',
    title: 'Etiquetado de portavocía',
    description:
      'Las declaraciones o citas textuales de portavoces deben ir envueltas en <blockquote>.',
    status: quoteStatus,
    summary: quoteSummary,
    details: quoteDetails,
    evidence: quoteEvidence,
  }

  // ---------- Enlaces naturales ----------
  const anchors = Array.from(content.querySelectorAll('a[href]'))
    .map((anchor) => {
      const rawHref = (anchor.getAttribute('href') ?? '').trim()
      const text = textOf(anchor)
      let absoluteHref = rawHref
      try {
        absoluteHref = new URL(rawHref, finalUrl).href
      } catch {
        // Se conserva el href original.
      }
      return { rawHref, text, absoluteHref }
    })
    .filter((anchor) => {
      if (!anchor.rawHref) return false
      if (/^(#|javascript:|mailto:|tel:)/i.test(anchor.rawHref)) return false
      if (/google\.com\/preferences\/source/i.test(anchor.absoluteHref)) return false
      return true
    })

  const nakedAnchors = anchors.filter((anchor) =>
    isNakedAnchor(anchor.text, anchor.rawHref, anchor.absoluteHref),
  )
  let linkStatus: CheckStatus = 'pass'
  let linkSummary = `${anchors.length} enlace${anchors.length === 1 ? '' : 's'} con texto ancla natural.`
  if (anchors.length === 0) {
    linkStatus = 'fail'
    linkSummary = 'No se ha encontrado ningún hipervínculo en el contenido.'
  } else if (nakedAnchors.length > 0) {
    linkStatus = 'fail'
    linkSummary = `${nakedAnchors.length} enlace${nakedAnchors.length === 1 ? '' : 's'} con URL desnuda o sin texto ancla.`
  }

  const linkDetails = [
    `Enlaces en el contenido: ${anchors.length}`,
    `Enlaces con URL desnuda o sin texto: ${nakedAnchors.length}`,
    ...anchors.slice(0, 6).map((anchor) => `· “${truncate(anchor.text || '(sin texto)', 70)}” → ${truncate(anchor.absoluteHref, 90)}`),
    ...nakedAnchors.slice(0, 5).map((anchor) => `⚠ URL desnuda: ${truncate(anchor.rawHref, 100)}`),
  ]
  if (anchors.length === 0) {
    linkDetails.push('Integra los enlaces sobre palabras clave dentro del texto, no como URLs sueltas al final.')
  }

  const anchorCode = (anchor: (typeof anchors)[number]): string =>
    `<a href="${escapeAttr(anchor.rawHref)}">${escapeHtml(anchor.text || '(sin texto)')}</a>`

  const linkEvidence: EvidenceItem[] = []
  if (anchors.length > 0) {
    const lines = anchors.slice(0, 6).map(anchorCode)
    if (anchors.length > 6) lines.push(`<!-- … y ${anchors.length - 6} enlaces más -->`)
    linkEvidence.push({
      label: `Código HTML de los enlaces analizados (${anchors.length})`,
      language: 'html',
      code: lines.join('\n'),
    })
  }
  if (nakedAnchors.length > 0) {
    linkEvidence.push({
      label: 'Enlaces con URL desnuda o sin texto ancla',
      language: 'html',
      code: nakedAnchors.slice(0, 5).map(anchorCode).join('\n'),
    })
  }
  if (linkEvidence.length === 0) {
    linkEvidence.push({
      label: 'Búsqueda de enlaces en el contenido',
      language: 'html',
      code: '<!-- No se encontró ningún enlace <a href> en el contenido analizado -->',
    })
  }

  const linksCheck: Check = {
    id: 'links',
    title: 'Hipervínculos naturales',
    description:
      'Los enlaces deben integrarse sobre palabras clave dentro del texto, no como URLs desnudas al final.',
    status: linkStatus,
    summary: linkSummary,
    details: linkDetails,
    evidence: linkEvidence,
  }

  // ---------- Recomendaciones (no bloquean) ----------
  const titleOk = title.length >= 30 && title.length <= 70
  const metaOk = metaDescription.length >= 70 && metaDescription.length <= 160
  const langOk = /^es\b/i.test(lang)
  const httpsOk = finalUrl.toLowerCase().startsWith('https://')
  const robots = doc.querySelector('meta[name="robots"]')?.getAttribute('content') ?? ''
  const noindex = /noindex/i.test(robots)
  const ogKeys = ['og:title', 'og:description', 'og:image']
  const ogPresent = ogKeys.filter((key) =>
    Boolean(doc.querySelector(`meta[property="${key}"]`)?.getAttribute('content')),
  )
  const articleSchema = hasArticleSchema(doc)
  const imageElements = Array.from(content.querySelectorAll('img'))
  const imagesWithoutAlt = imageElements.filter((image) => {
    const alt = image.getAttribute('alt')
    return !alt || !alt.trim()
  }).length
  const wordCount = contentText.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length

  const recommendations: Check[] = [
    makeRecommendation(
      'title',
      'Título de la página',
      'Un <title> descriptivo de entre 30 y 70 caracteres ayuda en buscadores.',
      titleOk,
      `${title.length} caracteres${title ? ` · “${truncate(title, 90)}”` : ' · sin título'}`,
      [title || 'No se ha encontrado <title>.'],
    ),
    makeRecommendation(
      'meta-description',
      'Meta descripción',
      'Una descripción de entre 70 y 160 caracteres mejora el snippet de búsqueda.',
      metaOk,
      `${metaDescription.length} caracteres${metaDescription ? ` · “${truncate(metaDescription, 100)}”` : ' · sin meta descripción'}`,
      [metaDescription || 'No se ha encontrado meta[name="description"].'],
    ),
    makeRecommendation(
      'canonical',
      'URL canónica',
      'Una etiqueta canonical evita duplicados y aclara la URL principal.',
      Boolean(canonical),
      canonical ? `Canonical: ${truncate(canonical, 100)}` : 'No se ha encontrado link rel="canonical".',
      [canonical || 'Añade <link rel="canonical" href="…">.'],
    ),
    makeRecommendation(
      'lang',
      'Idioma del documento',
      'El atributo lang="es" ayuda a buscadores y lectores.',
      langOk,
      lang ? `lang="${lang}"` : 'Sin atributo lang.',
      [lang || 'Añade lang="es" a <html>.'],
    ),
    makeRecommendation(
      'open-graph',
      'Open Graph',
      'og:title, og:description y og:image mejoran las tarjetas al compartir.',
      ogPresent.length === ogKeys.length,
      `${ogPresent.length}/3 etiquetas Open Graph principales.`,
      [`Detectadas: ${ogPresent.length ? ogPresent.join(', ') : 'ninguna'}`],
    ),
    makeRecommendation(
      'article-schema',
      'Schema de artículo',
      'Un marcado Article o NewsArticle con autor y fecha refuerza la autoría editorial.',
      articleSchema.found && articleSchema.hasAuthor && articleSchema.hasDate,
      articleSchema.found
        ? `Article detectado · autor: ${articleSchema.hasAuthor ? 'sí' : 'no'} · fecha: ${articleSchema.hasDate ? 'sí' : 'no'}`
        : 'No se ha detectado Article/NewsArticle.',
      ['Se recomienda mantener NewsArticle con headline, author y datePublished.'],
    ),
    makeRecommendation(
      'images-alt',
      'Texto alternativo de imágenes',
      'Las imágenes del contenido deben tener un atributo alt descriptivo.',
      imageElements.length > 0 && imagesWithoutAlt === 0,
      imageElements.length === 0
        ? 'No hay imágenes dentro del contenido.'
        : `${imagesWithoutAlt} de ${imageElements.length} imágenes sin alt.`,
      imageElements.length === 0
        ? ['Si el publirreportaje incluye imágenes, añade alt descriptivo.']
        : [`Imágenes sin alt: ${imagesWithoutAlt}`],
    ),
    makeRecommendation(
      'word-count',
      'Extensión del contenido',
      'Un publirreportaje con contenido desarrollado suele superar las 300 palabras.',
      wordCount >= 300,
      `${wordCount} palabras en el contenido principal.`,
      [wordCount >= 300 ? 'Extensión suficiente para un contenido editorial.' : 'Revisa si el contenido se ha cargado completo.'],
    ),
    makeRecommendation(
      'indexability',
      'Indexabilidad',
      'La página no debería llevar noindex si se quiere posicionar.',
      !noindex,
      noindex ? 'La meta robots incluye noindex.' : 'Sin noindex detectado.',
      [noindex ? 'Revisa meta[name="robots"]; noindex impide indexar la página.' : 'La página permite indexación.'],
    ),
    makeRecommendation(
      'https',
      'HTTPS',
      'La URL final debería servirse por HTTPS.',
      httpsOk,
      httpsOk ? 'La URL final usa HTTPS.' : 'La URL final no usa HTTPS.',
      [finalUrl],
    ),
  ]

  const requirements = [headingsCheck, faqCheck, tablesCheck, quotesCheck, linksCheck]
  const passed = requirements.filter((check) => check.status === 'pass').length
  const failed = requirements.filter((check) => check.status === 'fail').length
  const warnings = requirements.filter((check) => check.status === 'warn').length
  const verdict: AnalysisResult['summary']['verdict'] = failed > 0 ? 'fail' : warnings > 0 ? 'warn' : 'ok'

  return {
    url,
    finalUrl,
    fetchedAt: new Date().toISOString(),
    profile,
    page: {
      title,
      h1,
      metaDescription,
      canonical,
      lang,
      wordCount,
      images: contentImages,
      links: anchors.length,
    },
    requirements,
    recommendations,
    summary: {
      passed,
      failed,
      warnings,
      total: requirements.length,
      verdict,
    },
  }
}

export async function fetchAndAnalyze(url: string): Promise<AnalysisResult> {
  const endpoint = new URL('api/fetch', document.baseURI)
  endpoint.searchParams.set('url', url)

  const response = await fetch(endpoint.toString(), {
    headers: { Accept: 'application/json' },
  })

  let payload: { ok?: boolean; error?: string; html?: string; final_url?: string; url?: string }
  try {
    payload = (await response.json()) as typeof payload
  } catch {
    throw new Error('El proxy no devolvió una respuesta válida.')
  }

  if (!response.ok || !payload.ok || !payload.html) {
    throw new Error(payload.error ?? 'No se pudo descargar la página.')
  }

  return analyzeHtml(payload.html, payload.url ?? url, payload.final_url ?? url)
}
