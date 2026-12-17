import type { jsPDF } from 'jspdf'
import type { AnalysisResult, Check, CheckStatus, EvidenceItem } from './analyze'
import { APP_AUTHOR, APP_EMAIL, APP_VERSION } from './app-meta'

type RGB = readonly [number, number, number]
type FontFamily = 'helvetica' | 'times' | 'courier'
type FontStyle = 'normal' | 'bold' | 'italic' | 'bolditalic'
type JsPdfConstructor = new (options: { unit: string; format: string; compress: boolean }) => jsPDF

const PAGE = {
  width: 210,
  height: 297,
  marginX: 16,
  innerTop: 25.5,
  bottom: 21,
}

const CONTENT_W = PAGE.width - PAGE.marginX * 2
const BODY_LIMIT = PAGE.height - PAGE.bottom
const RIGHT = PAGE.width - PAGE.marginX
const FOOTER_LINE_Y = 280.5
const FOOTER_TEXT_Y = 283

const COLOR: Record<string, RGB> = {
  ink: [28, 27, 24],
  soft: [59, 56, 50],
  muted: [110, 103, 91],
  line: [220, 211, 195],
  lineSoft: [234, 227, 214],
  paper: [245, 241, 232],
  paperDeep: [237, 231, 218],
  card: [255, 253, 248],
  red: [197, 49, 30],
  redDark: [171, 37, 20],
  success: [47, 111, 78],
  warning: [164, 90, 19],
  danger: [179, 38, 30],
  white: [255, 255, 255],
}

const STATUS: Record<CheckStatus, { label: string; color: RGB; soft: RGB }> = {
  pass: {
    label: 'CUMPLE',
    color: [47, 111, 78],
    soft: [231, 242, 235],
  },
  fail: {
    label: 'NO CUMPLE',
    color: [179, 38, 30],
    soft: [249, 231, 229],
  },
  warn: {
    label: 'AVISO',
    color: [164, 90, 19],
    soft: [248, 238, 226],
  },
}

const VERDICTS: Record<AnalysisResult['summary']['verdict'], { title: string; text: string }> = {
  ok: {
    title: 'El publirreportaje cumple los requisitos',
    text: 'Todos los puntos obligatorios del checklist del cliente están presentes en la página publicada.',
  },
  warn: {
    title: 'Cumple, pero hay avisos',
    text: 'No hay requisitos incumplidos, aunque hay puntos que conviene revisar antes de dar el visto bueno.',
  },
  fail: {
    title: 'Hay requisitos sin cumplir',
    text: 'Alguno de los requisitos obligatorios del checklist del cliente no está presente en la página publicada.',
  },
}

function pdfText(value: string): string {
  return value
    .replace(/\u00a0/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2013|\u2014/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '-')
    .replace(/\u2192/g, '->')
    .replace(/\u26a0/g, '!')
    .replace(/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff\u20ac]/g, '')
}

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeStyle: 'short' }).format(new Date(iso))
}

function fileSlug(url: string): string {
  try {
    return new URL(url).pathname.split('/').filter(Boolean).pop() ?? 'informe'
  } catch {
    return 'informe'
  }
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

async function loadLogoPng(): Promise<string | null> {
  try {
    const image = new Image()
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('No se pudo cargar el icono.'))
      image.src = new URL('favicon.svg', document.baseURI).toString()
    })
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 256
    const context = canvas.getContext('2d')
    if (!context) return null
    context.drawImage(image, 0, 0, 256, 256)
    return canvas.toDataURL('image/png')
  } catch {
    return null
  }
}

class PdfReport {
  private readonly doc: jsPDF
  private y = 0
  private pagesStarted = 0

  constructor(
    private readonly result: AnalysisResult,
    JsPdf: JsPdfConstructor,
    private readonly logoPng: string | null,
  ) {
    this.doc = new JsPdf({ unit: 'mm', format: 'a4', compress: true })
    this.doc.setProperties({
      title: 'Informe SEO de publirreportaje · PubliSEO',
      subject: result.finalUrl,
      author: APP_AUTHOR,
      creator: `PubliSEO v${APP_VERSION}`,
      keywords: `SEO, publirreportaje, hoy.es, ${result.profile.name}`,
    })
    this.newPage(true)
  }

  private setFont(family: FontFamily, style: FontStyle, size: number, color: RGB): void {
    this.doc.setFont(family, style)
    this.doc.setFontSize(size)
    this.doc.setTextColor(color[0], color[1], color[2])
  }

  private setFill(color: RGB): void {
    this.doc.setFillColor(color[0], color[1], color[2])
  }

  private setDraw(color: RGB): void {
    this.doc.setDrawColor(color[0], color[1], color[2])
  }

  private drawLogo(x: number, y: number, size: number): void {
    if (this.logoPng) {
      this.doc.addImage(this.logoPng, 'PNG', x, y, size, size, undefined, 'FAST')
      return
    }
    this.setFill(COLOR.red)
    this.doc.roundedRect(x, y, size, size, size * 0.23, size * 0.23, 'F')
    this.setDraw(COLOR.paper)
    this.doc.setLineWidth(Math.max(0.2, size * 0.075))
    this.doc.circle(x + size * 0.42, y + size * 0.42, size * 0.22, 'S')
    this.doc.line(x + size * 0.59, y + size * 0.59, x + size * 0.79, y + size * 0.79)
  }

  private drawCoverHeader(): void {
    this.drawLogo(PAGE.marginX, 17.5, 13.5)
    this.setFont('times', 'bold', 22, COLOR.red)
    this.doc.text('PubliSEO', PAGE.marginX + 17.5, 17.2, { baseline: 'top' })
    this.setFont('helvetica', 'normal', 8.4, COLOR.muted)
    this.doc.text('Auditor SEO de publirreportajes', PAGE.marginX + 17.8, 27.8, { baseline: 'top' })
    this.setFont('helvetica', 'bold', 7.6, COLOR.muted)
    this.doc.text(`v${APP_VERSION}`, RIGHT, 19, { baseline: 'top', align: 'right' })
    this.setDraw(COLOR.line)
    this.doc.setLineWidth(0.3)
    this.doc.line(PAGE.marginX, 39, RIGHT, 39)
  }

  private drawInnerHeader(): void {
    this.drawLogo(PAGE.marginX, 7.6, 7.6)
    this.setFont('times', 'bold', 12.5, COLOR.red)
    this.doc.text('PubliSEO', PAGE.marginX + 10, 7.4, { baseline: 'top' })
    this.setFont('helvetica', 'normal', 7, COLOR.muted)
    this.doc.text('Informe SEO de publirreportaje', PAGE.marginX + 30.5, 9.7, { baseline: 'top' })
    this.doc.text(`v${APP_VERSION}`, RIGHT, 9.7, { baseline: 'top', align: 'right' })
    this.setDraw(COLOR.line)
    this.doc.setLineWidth(0.25)
    this.doc.line(PAGE.marginX, 18.3, RIGHT, 18.3)
  }

  private newPage(cover = false): void {
    if (this.pagesStarted > 0) this.doc.addPage()
    this.pagesStarted += 1
    if (cover) {
      this.drawCoverHeader()
      this.y = 47
    } else {
      this.drawInnerHeader()
      this.y = PAGE.innerTop
    }
  }

  private ensureSpace(height: number): void {
    if (this.y + height > BODY_LIMIT) this.newPage(false)
  }

  private hardWrap(line: string, width: number): string[] {
    if (!line || this.doc.getTextWidth(line) <= width) return [line]
    const chunks: string[] = []
    let current = ''
    for (const character of Array.from(line)) {
      if (current && this.doc.getTextWidth(current + character) > width) {
        chunks.push(current)
        current = character
      } else {
        current += character
      }
    }
    if (current) chunks.push(current)
    return chunks
  }

  private wrap(text: string, width: number): string[] {
    const lines: string[] = []
    for (const rawLine of text.split('\n')) {
      const chunks = this.doc.splitTextToSize(rawLine, width) as string[]
      if (chunks.length === 0) {
        lines.push('')
        continue
      }
      chunks.forEach((chunk) => lines.push(...this.hardWrap(chunk, width)))
    }
    return lines
  }

  private paragraph(
    text: string,
    options: {
      size: number
      family?: FontFamily
      style?: FontStyle
      color?: RGB
      x?: number
      width?: number
      lineHeight?: number
      gapAfter?: number
    },
  ): void {
    const x = options.x ?? PAGE.marginX
    const width = options.width ?? RIGHT - x
    const family = options.family ?? 'helvetica'
    const style = options.style ?? 'normal'
    const color = options.color ?? COLOR.ink
    const lineHeight = options.lineHeight ?? options.size * 0.352778 * 1.35

    this.setFont(family, style, options.size, color)
    const lines = this.wrap(pdfText(text), width)
    lines.forEach((line) => {
      this.ensureSpace(lineHeight)
      if (line) this.doc.text(line, x, this.y, { baseline: 'top' })
      this.y += lineHeight
    })
    if (options.gapAfter) this.y += options.gapAfter
  }

  private bullet(text: string): void {
    const size = 8.15
    const lineHeight = size * 0.352778 * 1.35
    const indent = 3.2
    this.setFont('helvetica', 'normal', size, COLOR.soft)
    const lines = this.wrap(pdfText(text.replace(/^·\s*/, '')), CONTENT_W - indent)
    lines.forEach((line, index) => {
      this.ensureSpace(lineHeight)
      if (index === 0) {
        this.doc.text('·', PAGE.marginX, this.y, { baseline: 'top' })
      }
      if (line) this.doc.text(line, PAGE.marginX + indent, this.y, { baseline: 'top' })
      this.y += lineHeight
    })
  }

  private codeBlock(item: EvidenceItem): void {
    const size = 7.05
    const lineHeight = 3.3
    const padX = 3.2
    const padY = 2.5
    const accent = 1.15
    const innerX = PAGE.marginX + padX + accent
    const innerW = CONTENT_W - padX * 2 - accent

    this.setFont('courier', 'normal', size, COLOR.soft)
    const clean = pdfText(item.code).replace(/\t/g, '  ').replace(/\r\n?/g, '\n')
    const lines: string[] = []
    for (const rawLine of clean.split('\n')) {
      if (!rawLine) {
        lines.push('')
        continue
      }
      const chunks = this.doc.splitTextToSize(rawLine, innerW) as string[]
      chunks.forEach((chunk) => lines.push(...this.hardWrap(chunk, innerW)))
    }
    if (lines.length === 0) lines.push('')

    let index = 0
    while (index < lines.length) {
      this.ensureSpace(padY * 2 + lineHeight * 2)
      const available = Math.floor((BODY_LIMIT - this.y - padY * 2) / lineHeight)
      if (available < 2) {
        this.newPage(false)
        continue
      }
      const chunk = lines.slice(index, index + available)
      const boxHeight = chunk.length * lineHeight + padY * 2

      this.setFill(COLOR.card)
      this.setDraw(COLOR.line)
      this.doc.setLineWidth(0.25)
      this.doc.roundedRect(PAGE.marginX, this.y, CONTENT_W, boxHeight, 1.5, 1.5, 'FD')

      this.setFill(COLOR.red)
      this.doc.rect(PAGE.marginX, this.y, accent, boxHeight, 'F')

      this.setFont('courier', 'normal', size, COLOR.soft)
      let cursorY = this.y + padY
      chunk.forEach((line) => {
        if (line) this.doc.text(line, innerX, cursorY, { baseline: 'top' })
        cursorY += lineHeight
      })

      this.y += boxHeight
      index += chunk.length
      if (index < lines.length) this.newPage(false)
    }
    this.y += 3.2
  }

  private sectionHeading(kicker: string, title: string, meta: string): void {
    this.ensureSpace(25)
    this.paragraph(kicker, { size: 7.2, style: 'bold', color: COLOR.red, gapAfter: 1.3 })
    this.paragraph(title, {
      size: 18,
      family: 'times',
      style: 'bold',
      lineHeight: 7,
      gapAfter: 0.8,
    })
    this.paragraph(meta, { size: 8.3, color: COLOR.muted, gapAfter: 5 })
  }

  private urlBox(): void {
    const url = this.result.finalUrl
    this.setFont('helvetica', 'normal', 8.4, COLOR.soft)
    const lines = this.wrap(pdfText(url), CONTENT_W - 9.5)
    const lineHeight = 4
    const boxHeight = 7.4 + lines.length * lineHeight + 3.2

    this.setFill(COLOR.card)
    this.setDraw(COLOR.line)
    this.doc.setLineWidth(0.25)
    this.doc.roundedRect(PAGE.marginX, this.y, CONTENT_W, boxHeight, 2, 2, 'FD')
    this.setFill(COLOR.red)
    this.doc.rect(PAGE.marginX, this.y, 1.2, boxHeight, 'F')

    this.setFont('helvetica', 'bold', 6.8, COLOR.red)
    this.doc.text('URL ANALIZADA', PAGE.marginX + 4.8, this.y + 3.2, { baseline: 'top' })
    this.setFont('helvetica', 'normal', 8.4, COLOR.soft)
    lines.forEach((line, index) => {
      if (line) this.doc.text(line, PAGE.marginX + 4.8, this.y + 7.4 + index * lineHeight, { baseline: 'top' })
    })
    this.y += boxHeight + 7
  }

  private summaryBoxes(): void {
    const { summary } = this.result
    const items = [
      { label: 'REQUISITOS CUMPLIDOS', value: summary.passed, color: COLOR.success, soft: STATUS.pass.soft },
      { label: 'REQUISITOS NO CUMPLIDOS', value: summary.failed, color: COLOR.danger, soft: STATUS.fail.soft },
      { label: 'AVISOS', value: summary.warnings, color: COLOR.warning, soft: STATUS.warn.soft },
    ]
    const gap = 4
    const boxWidth = (CONTENT_W - gap * 2) / 3
    const boxHeight = 24
    this.ensureSpace(boxHeight + 6)

    items.forEach((item, index) => {
      const x = PAGE.marginX + index * (boxWidth + gap)
      this.setFill(item.soft)
      this.setDraw(COLOR.lineSoft)
      this.doc.setLineWidth(0.25)
      this.doc.roundedRect(x, this.y, boxWidth, boxHeight, 2.5, 2.5, 'FD')

      this.setFont('times', 'bold', 23, item.color)
      this.doc.text(String(item.value), x + 5, this.y + 4, { baseline: 'top' })

      this.setFont('helvetica', 'bold', 6.3, COLOR.muted)
      this.doc.text(item.label, x + 5, this.y + 17, { baseline: 'top' })
    })

    this.y += boxHeight + 5
  }

  private pageDataPanel(): void {
    const { page } = this.result
    const labelWidth = 31
    const lineHeight = 3.65
    const rows: Array<[string, string]> = [
      ['Title', page.title || '—'],
      ['H1', page.h1 || '—'],
      ['URL canónica', page.canonical || '—'],
      ['Idioma', page.lang || '—'],
      ['Contenido', `${page.wordCount} palabras · ${page.images} imágenes · ${page.links} enlaces`],
      ['Meta descripción', page.metaDescription || '—'],
    ]

    this.paragraph('DATOS DE LA PÁGINA', { size: 6.9, style: 'bold', color: COLOR.red, gapAfter: 2.4 })
    rows.forEach(([label, value]) => {
      this.setFont('helvetica', 'normal', 8, COLOR.soft)
      const valueLines = this.wrap(pdfText(value), CONTENT_W - labelWidth)
      const height = valueLines.length * lineHeight
      this.ensureSpace(height + 1)
      this.setFont('helvetica', 'bold', 7.1, COLOR.muted)
      this.doc.text(pdfText(label), PAGE.marginX, this.y, { baseline: 'top' })
      this.setFont('helvetica', 'normal', 8, COLOR.soft)
      valueLines.forEach((line, index) => {
        if (line) this.doc.text(line, PAGE.marginX + labelWidth, this.y + index * lineHeight, { baseline: 'top' })
      })
      this.y += height + 1.2
    })
    this.y += 4
  }

  private renderCover(): void {
    const { result } = this
    const verdict = VERDICTS[result.summary.verdict]

    this.paragraph('INFORME SEO · PUBLIRREPORTAJE', {
      size: 7.4,
      style: 'bold',
      color: COLOR.red,
      gapAfter: 3,
    })
    this.paragraph(verdict.title, {
      size: 25,
      family: 'times',
      style: 'bold',
      lineHeight: 10.4,
      gapAfter: 2.4,
    })
    this.paragraph(verdict.text, {
      size: 9.4,
      color: COLOR.muted,
      lineHeight: 4.4,
      gapAfter: 3.8,
    })
    this.paragraph(
      `Perfil detectado: ${result.profile.name}  ·  Fecha del análisis: ${formatDate(result.fetchedAt)}`,
      { size: 8, color: COLOR.muted, gapAfter: 4.5 },
    )

    this.urlBox()
    this.summaryBoxes()
    this.paragraph(`${result.summary.passed} de ${result.summary.total} requisitos obligatorios cumplen.`, {
      size: 8,
      color: COLOR.muted,
      gapAfter: 7,
    })
    this.pageDataPanel()
    this.noteBox()
  }

  private requirement(check: Check, index: number, total: number): void {
    const tone = STATUS[check.status]

    this.ensureSpace(44)

    this.paragraph(`REQUISITO ${pad2(index + 1)} DE ${pad2(total)}`, {
      size: 6.5,
      style: 'bold',
      color: COLOR.muted,
      gapAfter: 1.6,
    })

    this.setFont('helvetica', 'bold', 6.6, tone.color)
    const badgeLabel = tone.label
    const badgeWidth = this.doc.getTextWidth(badgeLabel) + 5.2
    const badgeHeight = 5.3
    this.setFill(tone.soft)
    this.doc.roundedRect(PAGE.marginX, this.y, badgeWidth, badgeHeight, 1.7, 1.7, 'F')
    this.setFont('helvetica', 'bold', 6.6, tone.color)
    this.doc.text(badgeLabel, PAGE.marginX + badgeWidth / 2, this.y + 1.45, {
      baseline: 'top',
      align: 'center',
    })

    this.paragraph(check.title, {
      x: PAGE.marginX + badgeWidth + 3.2,
      width: CONTENT_W - badgeWidth - 3.2,
      size: 13,
      family: 'times',
      style: 'bold',
      lineHeight: 5.8,
      gapAfter: 1.5,
    })

    this.paragraph(check.description, { size: 8.1, color: COLOR.muted, gapAfter: 1.8 })
    this.paragraph(check.summary, { size: 9.2, style: 'bold', color: tone.color, gapAfter: 3.4 })

    this.ensureSpace(5)
    this.setFont('helvetica', 'bold', 6.8, COLOR.red)
    this.doc.text('EVIDENCIA', PAGE.marginX, this.y, { baseline: 'top' })
    this.setFont('helvetica', 'normal', 6.7, COLOR.muted)
    this.doc.text('Extraída del HTML publicado', RIGHT, this.y, { baseline: 'top', align: 'right' })
    this.y += 4.2

    check.details.forEach((detail) => this.bullet(detail))

    if (check.evidence.length > 0) this.y += 2
    check.evidence.forEach((item) => {
      this.ensureSpace(9)
      this.paragraph(`${item.label} · ${item.language.toUpperCase()}`, {
        size: 7.8,
        style: 'bold',
        color: COLOR.soft,
        gapAfter: 1.3,
      })
      this.codeBlock(item)
    })

    this.y += 1
    this.ensureSpace(6)
    this.setDraw(COLOR.line)
    this.doc.setLineWidth(0.25)
    this.doc.line(PAGE.marginX, this.y, RIGHT, this.y)
    this.y += 5.5
  }

  private noteBox(): void {
    const { result } = this
    const paragraphs = [
      `Este informe ha sido generado por PubliSEO v${APP_VERSION} el ${formatDate(result.fetchedAt)} a partir del HTML público de la URL analizada.`,
      'Las evidencias reproducen extractos del código publicado (HTML, JSON-LD o microdatos) y los hechos comprobados por el analizador.',
      'El documento recoge únicamente los requisitos obligatorios del checklist del cliente.',
    ]
    const size = 7.8
    const lineHeight = 3.6
    const padX = 4.4
    const padY = 3.6
    const innerW = CONTENT_W - padX * 2 - 1.2
    const gap = 1.6

    this.setFont('helvetica', 'normal', size, COLOR.soft)
    const wrapped = paragraphs.map((paragraph) => this.wrap(pdfText(paragraph), innerW))
    const totalLines = wrapped.reduce((sum, lines) => sum + lines.length, 0)
    const boxHeight = padY * 2 + 4.4 + 1.6 + totalLines * lineHeight + gap * (paragraphs.length - 1)

    this.ensureSpace(boxHeight + 2)
    this.setFill(COLOR.paper)
    this.setDraw(COLOR.line)
    this.doc.setLineWidth(0.25)
    this.doc.roundedRect(PAGE.marginX, this.y, CONTENT_W, boxHeight, 2, 2, 'FD')
    this.setFill(COLOR.red)
    this.doc.rect(PAGE.marginX, this.y, 1.2, boxHeight, 'F')

    this.setFont('helvetica', 'bold', 6.8, COLOR.red)
    this.doc.text('SOBRE ESTE INFORME', PAGE.marginX + padX + 1.2, this.y + padY, { baseline: 'top' })
    let cursorY = this.y + padY + 4.4 + 1.6
    wrapped.forEach((lines, paragraphIndex) => {
      this.setFont('helvetica', 'normal', size, COLOR.soft)
      lines.forEach((line) => {
        if (line) this.doc.text(line, PAGE.marginX + padX + 1.2, cursorY, { baseline: 'top' })
        cursorY += lineHeight
      })
      if (paragraphIndex < wrapped.length - 1) cursorY += gap
    })
    this.y += boxHeight
  }

  private footers(): void {
    const total = this.doc.getNumberOfPages()
    for (let page = 1; page <= total; page += 1) {
      this.doc.setPage(page)
      this.setDraw(COLOR.line)
      this.doc.setLineWidth(0.25)
      this.doc.line(PAGE.marginX, FOOTER_LINE_Y, RIGHT, FOOTER_LINE_Y)

      this.setFont('helvetica', 'normal', 7, COLOR.muted)
      this.doc.text(`PubliSEO v${APP_VERSION} · ${APP_AUTHOR} · ${APP_EMAIL}`, PAGE.marginX, FOOTER_TEXT_Y, {
        baseline: 'top',
      })
      this.doc.text(`Página ${page} de ${total}`, RIGHT, FOOTER_TEXT_Y, {
        baseline: 'top',
        align: 'right',
      })
    }
  }

  build(): void {
    this.renderCover()
    this.newPage(false)

    this.sectionHeading(
      'CHECKLIST DEL CLIENTE',
      'Requisitos y evidencias',
      `${this.result.summary.passed} de ${this.result.summary.total} requisitos obligatorios cumplen`,
    )
    this.result.requirements.forEach((check, index) =>
      this.requirement(check, index, this.result.requirements.length),
    )
    this.footers()
    this.doc.save(`publiseo-informe-${fileSlug(this.result.finalUrl)}.pdf`)
  }
}

export async function downloadPdfReport(result: AnalysisResult): Promise<void> {
  const [{ jsPDF: JsPdf }, logoPng] = await Promise.all([import('jspdf'), loadLogoPng()])
  new PdfReport(result, JsPdf as JsPdfConstructor, logoPng).build()
}
