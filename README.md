# PubliSEO

![Versión](https://img.shields.io/badge/version-1.0.1-c5311e)
![React](https://img.shields.io/badge/React-19-1c1b18)
![Vite](https://img.shields.io/badge/Vite-8-1c1b18)
![TypeScript](https://img.shields.io/badge/TypeScript-7-1c1b18)
![Node](https://img.shields.io/badge/Node-local-2f6f4e)

Auditor SEO local para publirreportajes de `hoy.es` escritos con Méthode Prime.

Pega la URL publicada del publirreportaje y PubliSEO comprueba si cumple los requisitos SEO del cliente, muestra la **evidencia siempre visible** con el **código que la justifica** y genera un **informe PDF para el cliente** (o un JSON con todo el análisis).

> **Uso exclusivamente local con Node.** No tiene login, base de datos, historial, backend PHP ni despliegue remoto. Todo el análisis y la generación de informes ocurren en el navegador; el único componente servidor es un middleware local de Vite que descarga el HTML de `hoy.es`.

---

## Qué hace

- Acepta únicamente URLs públicas de `hoy.es` o sus subdominios.
- Descarga el HTML mediante un proxy local Node para evitar CORS.
- Analiza la página en el navegador con `DOMParser`.
- Separa claramente **requisitos obligatorios** y **recomendaciones**.
- Muestra en cada requisito:
  - el veredicto (`Cumple`, `No cumple` o `Aviso`);
  - los hechos comprobados;
  - un bloque de código extraído del HTML publicado como prueba.
- Detecta el perfil del publirreportaje para ajustar los avisos de referencia.
- Descarga un **PDF cliente** con el veredicto, los datos de la página y los requisitos con sus evidencias.
- Descarga un **JSON** con el análisis completo, incluidas evidencias y recomendaciones.
- No guarda la URL ni el informe: no hay login, base de datos ni historial.

---

## Requisitos del entorno

- **Node.js** `^20.19.0 || >=22.12.0` (probado con Node `22.24.0`).
- **npm**.
- Un navegador moderno con `DOMParser`, `fetch` e `Intl`.
- Conexión a Internet para descargar la página publicada de `hoy.es`.
- **No hace falta PHP, Apache, base de datos ni servidor adicional.**

---

## Uso local

```bash
cd PubliSEO
npm install
npm run dev
```

Abre `http://127.0.0.1:5173` en el navegador.

Vite atiende `/api/fetch` con Node (`local-api.ts`). No hay un segundo terminal ni servicio que arrancar.

### Scripts disponibles

| Script | Qué hace |
|---|---|
| `npm run dev` | Arranca la app en local con Vite y el proxy Node. |
| `npm run build` | Comprueba tipos y genera el build estático en `dist/`. |
| `npm run preview` | Sirve el build localmente; también usa el proxy Node. |
| `npm run typecheck` | Ejecuta `tsc --noEmit`. |

`dist/` es solo un artefacto local de comprobación o preview: PubliSEO no está pensado para publicarse en un servidor. Si se usa `npm run preview`, hay que abrirlo solo en localhost y no exponerlo a una red pública.

---

## Cómo funciona

```text
Navegador (React + Vite)
   │
   ├─ 1. El periodista pega la URL de hoy.es
   ├─ 2. GET /api/fetch?url=...  ──►  Middleware Node local (local-api.ts)
   │                                     ├─ valida host hoy.es / subdominios
   │                                     ├─ resuelve DNS y comprueba IP pública
   │                                     ├─ descarga HTML (máx. 5 MB, timeout 25 s)
   │                                     └─ devuelve { ok, html, final_url, ... }
   ├─ 3. analyzeHtml() analiza el HTML con DOMParser (src/lib/analyze.ts)
   ├─ 4. La interfaz muestra requisitos, evidencias y recomendaciones
   └─ 5. JSON o PDF cliente se generan y descargan en el navegador
```

- **Proxy local:** `local-api.ts` (plugin de Vite para `dev` y `preview`). No hay backend PHP ni ruta de producción.
- **Analizador:** `src/lib/analyze.ts`. Extrae encabezados, `FAQPage` (JSON-LD o microdatos), tablas HTML, `blockquote` y enlaces; genera las evidencias.
- **Informe PDF:** `src/lib/pdf.ts`. Usa jsPDF con carga diferida (`import('jspdf')`) para no cargar la librería hasta que se pulsa «PDF cliente».
- **Interfaz:** `src/App.tsx`, `src/components/CheckCard.tsx` y `src/index.css`.

### Límites del proxy local

- Solo `hoy.es` y subdominios (`http` o `https`).
- Rechaza URLs con usuario o contraseña.
- Resuelve el dominio y rechaza direcciones privadas o reservadas.
- Comprueba que la redirección final siga dentro de `hoy.es`.
- Tamaño máximo de página: **5 MB**.
- Timeout de descarga: **25 segundos**.
- Rechaza métodos distintos de `GET` en `/api/fetch`.
- No es un proxy abierto: no debe exponerse fuera de localhost.

---

## Requisitos SEO que comprueba

Los requisitos obligatorios salen de los dos documentos del cliente incluidos en `docs/`.

| Requisito | Qué se comprueba | Evidencia que muestra |
|---|---|---|
| **Encabezados HTML H1, H2 y H3** | Un único `H1`, al menos un `H2` y un `H3`, y jerarquía sin saltos. | Secuencia real de etiquetas `h1`–`h6` con su texto. |
| **Marcado Schema FAQPage** | `FAQPage` de Schema.org con preguntas y respuestas, en JSON-LD o microdatos, y bloque visible de «Preguntas frecuentes». | JSON-LD `FAQPage` o HTML de los microdatos detectados. |
| **Tablas HTML reales** | Al menos una `<table>` con filas y celdas de texto; nunca una tabla como imagen. | Código HTML de la tabla detectada o de la imagen encontrada si no hay tabla. |
| **Etiquetado de portavocía** | Las declaraciones deben ir dentro de `<blockquote>`. | HTML del `<blockquote>` o del texto entrecomillado que esté fuera. |
| **Hipervínculos naturales** | Enlaces con texto ancla descriptivo, sin URLs desnudas. | Código HTML de los enlaces analizados y de los que tengan URL desnuda o sin texto. |

### Perfiles detectados

PubliSEO reconoce automáticamente el publirreportaje a partir del título, el `H1` o la URL:

| Perfil | Referencias del documento |
|---|---|
| **Extremadura y Philip Morris** | 2 preguntas FAQ visibles, tabla de ~6 filas de datos y declaración de Cesare Trippella en `<blockquote>`. |
| **Philip Morris en España** | 4 preguntas FAQ de referencia y tabla de ~11 filas de datos. La cita no es obligatoria; si existe, debe ir en `<blockquote>`. |
| **Checklist genérico** | Se aplica el checklist común cuando no se identifica ninguno de los dos publirreportajes. |

Las cifras de preguntas o filas son referencias de aviso: si la página tiene menos, se marca advertencia, pero la obligación principal sigue siendo que el elemento exista y sea correcto.

---

## Evidencias

Cada requisito muestra su evidencia **directamente, sin desplegables**, tanto en pantalla como en el PDF cliente:

- Un resumen de los hechos comprobados (conteos, saltos de jerarquía, tipo de FAQPage, filas de tabla, etc.).
- Uno o varios bloques de código con el HTML o JSON-LD que justifican el veredicto.
- Si falta algo, se muestra la búsqueda realizada o el fragmento que demuestra el fallo (por ejemplo, comillas fuera de `<blockquote>` o una imagen en lugar de una tabla).

Las evidencias también se incluyen en la descarga JSON.

---

## Recomendaciones

Las recomendaciones **no bloquean la publicación** y se muestran separadas de los requisitos:

- `<title>` de 30 a 70 caracteres.
- Meta descripción de 70 a 160 caracteres.
- URL canónica.
- `lang="es"`.
- Open Graph básico (`og:title`, `og:description`, `og:image`).
- Schema `Article` / `NewsArticle` con autor y fecha.
- Texto alternativo (`alt`) en las imágenes.
- Contenido de al menos 300 palabras.
- Página indexable (sin `noindex`).
- HTTPS.

Las recomendaciones aparecen en la interfaz y en el JSON. **El PDF cliente no las incluye**: es un informe de cumplimiento de los requisitos obligatorios con sus evidencias.

---

## Informes

| Formato | Nombre de archivo | Contenido |
|---|---|---|
| **PDF cliente** | `publiseo-informe-<slug>.pdf` | Cabecera PubliSEO, fecha, perfil, veredicto, URL analizada, resumen (cumplen / no cumplen / avisos), datos de la página, requisitos con evidencias y código, número de página y nota final. **Sin recomendaciones.** |
| **JSON** | `publiseo-<slug>.json` | Resultado completo: URL, perfil, datos de página, resumen, requisitos, recomendaciones y evidencias. |

Ambos se generan en el navegador. La descarga JSON usa un `Blob`; el PDF se genera con jsPDF.

---

## Estructura del proyecto

```text
PubliSEO/
├── docs/                       Documentos del cliente y resumen de requisitos
│   ├── README.md
│   └── requisitos-resumen.md
├── public/
│   ├── favicon.svg             Icono de la app
│   └── fonts/                  Fuentes locales Lora y Poppins
├── src/
│   ├── components/
│   │   └── CheckCard.tsx       Tarjetas de requisitos, evidencias y recomendaciones
│   ├── lib/
│   │   ├── analyze.ts          Analizador SEO y extracción de evidencias
│   │   ├── app-meta.ts         Nombre, versión, autor, email y año
│   │   └── pdf.ts              Generación del informe PDF cliente
│   ├── App.tsx                 Interfaz principal
│   ├── index.css               Tailwind, tema y estilos base
│   └── main.tsx                Punto de entrada React
├── local-api.ts                Proxy local Node para Vite (dev y preview)
├── index.html
├── vite.config.ts
├── tsconfig.json
├── package.json
├── README.md
├── AGENTS.md                   Guía para agentes y colaboradores
└── dist/                       Build local generado (no versionado)
```

---

## Control de versiones

PubliSEO usa versionado semántico (`MAJOR.MINOR.PATCH`). La versión vigente está en `package.json` y los cambios relevantes se registran aquí.

| Versión | Fecha | Estado | Cambios principales |
|---|---|---|---|
| **v1.0.1** | 17/12/2026 | Corrección | Cabecera del PDF más compacta y alineada en todas las páginas, con «Auditor SEO de publirreportajes» y la versión a la derecha; email corporativo `ahorrillo@hoy.es`. |
| v1.0.0 | 17/12/2026 | Primera release | Primera versión estable local con Node: identidad PubliSEO, análisis SEO de publirreportajes de `hoy.es`, evidencias visibles con código, `FAQPage` en JSON-LD o microdatos, informe PDF cliente sin recomendaciones y descarga JSON. |

### Criterios de versionado

- **MAJOR:** cambios que rompen el uso o el formato del informe/JSON.
- **MINOR:** nuevas comprobaciones, nuevos campos de evidencia o mejoras funcionales compatibles.
- **PATCH:** correcciones de texto, estilos, maquetación del PDF o errores sin cambios de formato.

---

## Corrección: v1.0.1

**Fecha:** 17 de diciembre de 2026  
**Estado:** corrección de maquetación del informe PDF y datos de contacto.

### Cambios

- Cabecera del PDF de la primera página más compacta, con el logo y la marca alineados.
- Cabecera de las páginas interiores alineada verticalmente con el logo.
- «Auditor SEO de publirreportajes» y la versión, juntos a la derecha en todas las páginas.
- Email de autoría actualizado a `ahorrillo@hoy.es` en la interfaz, el PDF y la documentación.

---

## Primera release: v1.0.0

**Fecha:** 17 de diciembre de 2026  
**Estado:** primera versión estable para uso local con Node.

### Incluye

- Identidad **PubliSEO** en interfaz, título, favicon, PDF, descargas y documentación.
- Ejecución exclusivamente local con Node: Vite + middleware en `local-api.ts`.
- Análisis de URLs públicas de `hoy.es` y subdominios, sin login, base de datos ni historial.
- Checklist de los cinco requisitos obligatorios del cliente, con veredicto global.
- Evidencias siempre visibles para cada requisito, con hechos comprobados y código HTML/JSON-LD.
- Soporte de `FAQPage` tanto en JSON-LD como en microdatos.
- Perfiles automáticos para «Extremadura y Philip Morris», «Philip Morris en España» y checklist genérico.
- Recomendaciones separadas de los requisitos, visibles en pantalla y en JSON.
- Informe PDF cliente maquetado, con requisitos, evidencias y código, sin recomendaciones.
- Descarga JSON completa con evidencias.
- Interfaz responsive con estilo editorial (papel, tinta y rojo), fuentes locales Lora y Poppins.
- Versión visible en la cabecera y autoría de Antonio Horrillo en el pie de la app y del PDF.
- Carga diferida de jsPDF para no penalizar la carga inicial.

### Fuera de alcance en esta release

- Backend PHP/Apache, login, base de datos, historial o despliegue remoto.
- Dominios distintos de `hoy.es`.
- Edición del publirreportaje o corrección automática del HTML.
- Historial de análisis o comparación entre versiones.

---

## Limitaciones conocidas

- El análisis depende del HTML público devuelto por `hoy.es`; si la página cambia de estructura o no es accesible, el resultado puede variar.
- La detección de perfiles se basa en el título, el `H1` y la URL; una página con un título muy distinto puede recibir el checklist genérico.
- No hay suite de tests automatizada incluida; las comprobaciones se hacen con `npm run typecheck`, `npm run build` y pruebas manuales sobre URLs publicadas.
- El proyecto está pensado para ejecutarse en localhost. No lo expongas en una interfaz pública.

---

## Documentación relacionada

- [`docs/requisitos-resumen.md`](docs/requisitos-resumen.md): resumen operativo de los requisitos extraídos de los documentos del cliente.
- [`docs/README.md`](docs/README.md): índice de la documentación.
- [`AGENTS.md`](AGENTS.md): guía para agentes de IA y colaboradores del proyecto.

---

## Autor

**Antonio Horrillo** · [ahorrillo@hoy.es](mailto:ahorrillo@hoy.es)

PubliSEO v1.0.1 · 2026
