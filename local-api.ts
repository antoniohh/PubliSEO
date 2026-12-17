import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'

const MAX_BYTES = 5 * 1024 * 1024
const TIMEOUT_MS = 25_000
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const HEADERS = {
  'User-Agent': BROWSER_UA,
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
  'Upgrade-Insecure-Requests': '1',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Sec-Fetch-User': '?1',
}

type ProxyPayload =
  | { ok: true; url: string; final_url: string; status: number; bytes: number; html: string }
  | { ok: false; error: string }

function sendJson(res: ServerResponse, status: number, payload: ProxyPayload): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store, max-age=0')
  res.end(JSON.stringify(payload))
}

function isHoyHost(hostname: string): boolean {
  const host = hostname.toLowerCase()
  return host === 'hoy.es' || host.endsWith('.hoy.es')
}

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number)
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return true
  }
  const [a, b] = parts
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51) ||
    (a === 203 && b === 0) ||
    a >= 224
  )
}

function isPrivateIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase()
  return (
    normalized === '::1' ||
    normalized === '::' ||
    normalized.startsWith('fc') ||
    normalized.startsWith('fd') ||
    normalized.startsWith('fe8') ||
    normalized.startsWith('fe9') ||
    normalized.startsWith('fea') ||
    normalized.startsWith('feb') ||
    normalized.startsWith('::ffff:127.') ||
    normalized.startsWith('::ffff:10.') ||
    normalized.startsWith('::ffff:192.168.')
  )
}

function validateTarget(rawUrl: string): { target: URL } | { error: string } {
  let target: URL
  try {
    target = new URL(rawUrl)
  } catch {
    return { error: 'La URL no es válida.' }
  }

  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    return { error: 'Solo se permiten URLs http o https.' }
  }
  if (target.username || target.password) {
    return { error: 'La URL no puede incluir usuario o contraseña.' }
  }
  if (!isHoyHost(target.hostname)) {
    return { error: 'Solo se pueden analizar URLs de hoy.es o de sus subdominios.' }
  }

  return { target }
}

async function handleFetch(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET') {
    sendJson(res, 405, { ok: false, error: 'Método no permitido.' })
    return
  }

  const requestUrl = new URL(req.url ?? '/', 'http://localhost')
  const rawUrl = (requestUrl.searchParams.get('url') ?? '').trim()
  if (!rawUrl) {
    sendJson(res, 400, { ok: false, error: 'Falta el parámetro url.' })
    return
  }

  const validated = validateTarget(rawUrl)
  if ('error' in validated) {
    sendJson(res, 400, { ok: false, error: validated.error })
    return
  }

  const { target } = validated
  const { lookup } = await import('node:dns/promises')
  try {
    const addresses = await lookup(target.hostname, { all: true })
    const hasPrivate = addresses.some(({ address, family }) =>
      family === 4 ? isPrivateIpv4(address) : isPrivateIpv6(address),
    )
    if (addresses.length === 0 || hasPrivate) {
      sendJson(res, 400, {
        ok: false,
        error: 'El dominio de la URL resuelve a una dirección no pública.',
      })
      return
    }
  } catch {
    sendJson(res, 502, { ok: false, error: 'No se pudo resolver el dominio de la URL.' })
    return
  }

  try {
    const response = await fetch(target.toString(), {
      redirect: 'follow',
      headers: HEADERS,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })

    if (!response.ok) {
      sendJson(res, 502, {
        ok: false,
        error: `La página respondió HTTP ${response.status}. No se puede analizar.`,
      })
      return
    }

    const finalUrl = response.url || target.toString()
    if (!isHoyHost(new URL(finalUrl).hostname)) {
      sendJson(res, 502, { ok: false, error: 'La URL ha redirigido fuera de hoy.es.' })
      return
    }

    const html = await response.text()
    const bytes = Buffer.byteLength(html, 'utf8')
    if (bytes > MAX_BYTES) {
      sendJson(res, 413, { ok: false, error: 'La página supera el límite de 5 MB.' })
      return
    }

    sendJson(res, 200, {
      ok: true,
      url: rawUrl,
      final_url: finalUrl,
      status: response.status,
      bytes,
      html,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'error de red desconocido'
    sendJson(res, 502, { ok: false, error: `No se pudo descargar la página: ${message}.` })
  }
}

type MiddlewareStack = {
  use: (
    handler: (req: IncomingMessage, res: ServerResponse, next: () => void) => void,
  ) => void
}

function attachFetchMiddleware(middlewares: MiddlewareStack): void {
  middlewares.use((req, res, next) => {
    const pathname = (req.url ?? '').split('?')[0]
    if (pathname !== '/api/fetch') {
      next()
      return
    }
    void handleFetch(req, res)
  })
}

/**
 * Proxy local con Node para Vite (dev y preview).
 * PubliSEO se usa solo en local: no hay backend ni despliegue.
 */
export function localFetchProxy(): Plugin {
  return {
    name: 'publiseo-local-fetch-proxy',
    configureServer(server) {
      attachFetchMiddleware(server.middlewares)
    },
    configurePreviewServer(server) {
      attachFetchMiddleware(server.middlewares)
    },
  }
}
