# AGENTS.md — PubliSEO

Guía para agentes de IA y colaboradores que trabajen en este repositorio.

## Resumen del proyecto

**PubliSEO** es una app local para periodistas que audita publirreportajes publicados en `hoy.es` (Méthode Prime) frente a los requisitos SEO del cliente.

- **Versión actual:** `1.0.1` (corrección de cabecera PDF y email corporativo, 17/12/2026).
- **Uso:** exclusivamente local con Node.
- **Stack:** Vite 8 + React 19 + TypeScript 7 + Tailwind CSS 4 + Lucide + jsPDF.
- **Idioma:** interfaz, textos, documentación y mensajes en español.
- **Autor:** Antonio Horrillo · `ahorrillo@hoy.es`.

## Reglas críticas (no romper)

1. **Solo local con Node.** No añadir backend PHP, Apache, bases de datos, login, historial ni despliegue remoto. El único componente servidor es el middleware de Vite en `local-api.ts`, que sirve `/api/fetch` en `dev` y `preview`.
2. **Solo `hoy.es`.** La interfaz y el proxy aceptan únicamente URLs `http`/`https` de `hoy.es` o sus subdominios. El proxy valida DNS/IP pública, tamaño máximo (5 MB), timeout (25 s) y que la redirección final siga en `hoy.es`. No convertirlo en un proxy abierto.
3. **Requisitos ≠ recomendaciones.** Los requisitos obligatorios son cinco y bloquean el veredicto. Las recomendaciones son mejoras opcionales y nunca deben presentarse como requisitos.
4. **Evidencias siempre visibles.** Cada requisito debe mostrar directamente sus hechos comprobados y el código HTML/JSON-LD que los justifica. No volver a esconder las evidencias en desplegables.
5. **El PDF cliente no incluye recomendaciones.** El PDF contiene veredicto, datos de página y requisitos con evidencias/código. Las recomendaciones solo van en la interfaz y en el JSON.
6. **Sin persistencia.** No guardar URLs, HTML ni informes en servidor, `localStorage` ni bases de datos. Las descargas se generan en el navegador.
7. **No exponer el proxy.** `npm run dev` y `npm run preview` deben usarse en localhost.

## Comandos

```bash
npm install
npm run dev         # Vite en http://127.0.0.1:5173 + proxy Node /api/fetch
npm run typecheck   # tsc --noEmit
npm run build       # typecheck + build estático en dist/
npm run preview     # sirve dist/ en local con el proxy Node
```

Requisitos de Node: `^20.19.0 || >=22.12.0`.

No hay suite de tests automatizada. Antes de cerrar un cambio:

1. Ejecutar `npm run typecheck` y `npm run build`.
2. Probar `npm run dev` con una URL real de `hoy.es` (o un fixture local temporal que devuelva HTML de prueba desde `/api/fetch`).
3. Verificar que las evidencias se ven sin desplegables en los cinco requisitos.
4. Descargar el PDF cliente y comprobar que incluye las evidencias y **no** menciona «Recomendaciones».
5. Comprobar el layout móvil (390 px sin scroll horizontal).

## Arquitectura y archivos clave

```text
local-api.ts                 Proxy local Node para Vite (dev + preview), ruta /api/fetch
src/App.tsx                  Interfaz principal, formulario, resultado, descargas
src/components/CheckCard.tsx Tarjetas de requisitos con evidencias y recomendaciones
src/lib/analyze.ts           Análisis SEO con DOMParser y extracción de evidencias
src/lib/pdf.ts               Generación del PDF cliente con jsPDF (carga diferida)
src/lib/app-meta.ts          Nombre, versión, autor, email y año
src/index.css                Tailwind, fuentes locales y tema editorial
index.html                   Shell HTML y metadatos
public/favicon.svg           Icono de PubliSEO (lupa SEO + barras)
docs/                        Documentos originales del cliente y resumen de requisitos
```

### Flujo de datos

1. El usuario pega una URL de `hoy.es` en `src/App.tsx`.
2. `fetchAndAnalyze()` en `src/lib/analyze.ts` llama a `GET /api/fetch?url=...`.
3. `local-api.ts` valida la URL, descarga el HTML y devuelve `{ ok, html, final_url, ... }`.
4. `analyzeHtml()` parsea el HTML con `DOMParser` y construye `AnalysisResult` con `requirements`, `recommendations`, `evidence` y `summary`.
5. La UI pinta los requisitos y recomendaciones. El botón JSON serializa `AnalysisResult`; el botón «PDF cliente» llama a `downloadPdfReport()`.

## Modelo de datos (`src/lib/analyze.ts`)

- `CheckStatus`: `'pass' | 'fail' | 'warn'`.
- `EvidenceItem`: `{ label, language: 'html' | 'json' | 'text', code }`.
- `Check`: `{ id, title, description, status, summary, details, evidence }`.
- `AnalysisResult`: `{ url, finalUrl, fetchedAt, profile, page, requirements, recommendations, summary }`.
- `summary.verdict`: `'fail'` si hay algún requisito en `fail`; `'warn'` si hay avisos; `'ok'` si todo cumple.

### Requisitos obligatorios y evidencia esperada

| id | Requisito | Evidencia |
|---|---|---|
| `headings` | H1 único, al menos un H2 y un H3, jerarquía sin saltos | Etiquetas `h1`–`h6` con su texto |
| `faq` | `FAQPage` en JSON-LD o microdatos + bloque visible de preguntas frecuentes | JSON-LD o HTML de microdatos |
| `tables` | Tabla HTML real con filas y celdas de texto, no imagen | HTML de la tabla o de la imagen si no hay tabla |
| `blockquote` | Citas de portavocía dentro de `<blockquote>` | HTML del `blockquote` o del texto entrecomillado fuera |
| `links` | Enlaces con texto ancla natural, sin URLs desnudas | HTML de los enlaces analizados y de los problemáticos |

### Perfiles

- `extremadura-philip-morris`: 2 preguntas FAQ de referencia, ~6 filas de datos, cita de Cesare Trippella esperada en `<blockquote>`.
- `philip-morris-espana`: 4 preguntas FAQ de referencia, ~11 filas de datos; la cita no es obligatoria, pero si existe debe estar en `<blockquote>`.
- `generic`: checklist común.

Las cifras de referencia generan avisos (`warn`), no nuevos requisitos duros.

### Recomendaciones

`title`, `meta-description`, `canonical`, `lang`, `open-graph`, `article-schema`, `images-alt`, `word-count`, `indexability`, `https`. No afectan al veredicto global.

## Convenciones de código y UI

- TypeScript estricto; evitar `any` y mantener tipos explícitos en el modelo de análisis.
- Componentes React funcionales y utilidades pequeñas; no añadir librerías de estado ni routers.
- Tailwind CSS 4 con tokens del tema en `src/index.css` (`paper`, `ink`, `red`, `line`, `muted`, `success`, `warning`, `danger`).
- Estética editorial: fondo papel, tipografía serif Lora para títulos, Poppins para texto, rojo `#c5311e` como acento. Las fuentes son locales en `public/fonts/`.
- Iconos con `lucide-react`. No usar emojis en la interfaz.
- Textos en español, claros y orientados al periodista; evitar jerga innecesaria.
- Mantener accesibilidad: `label` para el input, `role="alert"` para errores, `aria-live="polite"` para estados y foco/contraste correctos.
- En evidencias, dejar que el código haga wrap (`whitespace-pre-wrap break-words`) y mantener `min-w-0` en tarjetas/grids para evitar overflow móvil.
- No cargar jsPDF de forma estática: debe seguir importándose dinámicamente dentro de `downloadPdfReport()`.

## Cómo cambiar el análisis o añadir evidencias

1. Extraer la evidencia desde el DOM real (`outerHTML`, JSON-LD parseado, etc.), no inventar fragmentos.
2. Truncar snippets largos con los helpers `formatHtmlSnippet` / `formatJsonSnippet` e indicar que son extractos.
3. Para elementos ausentes, mostrar un comentario HTML o la búsqueda realizada que justifique el fallo.
4. Mantener los campos existentes del JSON para no romper el formato del informe sin subir la versión mayor.
5. Si se añade un requisito nuevo, actualizar: `analyze.ts`, iconos de `REQUIREMENT_ICONS` en `App.tsx`, checklist de la portada, PDF, README y `docs/requisitos-resumen.md`. Los requisitos deben salir de los documentos del cliente; cualquier comprobación extra va como recomendación.

## Versionado y releases

- Versión actual en `package.json`, `src/lib/app-meta.ts` y tabla de control de versiones del `README.md` (deben coincidir).
- Usar SemVer: `MAJOR` para cambios incompatibles, `MINOR` para nuevas funciones compatibles, `PATCH` para correcciones.
- Al publicar una versión, actualizar la tabla del README, añadir la entrada de release y anotar los cambios principales. Si cambia `package.json`, regenerar `package-lock.json` con `npm install --package-lock-only` si hace falta.
- La primera release documentada es `v1.0.0` (17/12/2026).

## Checklist antes de entregar cambios

- [ ] `npm run typecheck` sin errores.
- [ ] `npm run build` correcto y `dist/` actualizado si se ha tocado código.
- [ ] Sin referencias a PHP/Apache ni a rutas `api/fetch.php`.
- [ ] `/api/fetch` funciona con `npm run dev`.
- [ ] Evidencias visibles y con código en los cinco requisitos.
- [ ] PDF cliente se descarga, incluye evidencias/código y no incluye recomendaciones.
- [ ] Pie de página con autoría (`Antonio Horrillo · ahorrillo@hoy.es`) y versión visibles.
- [ ] Sin scroll horizontal en móvil (390 px).
- [ ] README/AGENTS actualizados si cambia el comportamiento o la versión.
