# Requisitos extraídos de los documentos

Resumen operativo de los dos documentos de Philip Morris para programar PubliSEO.

## Requisitos obligatorios (bloquean la publicación)

| Requisito | Qué se comprueba |
|---|---|
| **Encabezados HTML** | Un único `H1`, presencia de `H2` y `H3` y jerarquía sin saltos. |
| **Schema FAQPage** | Marcado `FAQPage` en JSON-LD o microdatos (`itemscope`/`itemtype`) con preguntas y respuestas; el bloque visible de preguntas frecuentes debe existir. |
| **Tablas HTML reales** | Al menos una tabla HTML con filas y celdas de texto; no se acepta una tabla como imagen. |
| **Etiquetado de portavocía** | Las citas deben estar dentro de `<blockquote>`; si hay texto entrecomillado fuera, se avisa. |
| **Hipervínculos naturales** | Enlaces con texto ancla descriptivo, sin URLs desnudas. |

## Perfiles detectados

### Philip Morris en España

- Documento: `1 BC huella Philip Morris en España_IA_VF.docx`.
- Preguntas FAQ de referencia: 4.
- Tabla de referencia: 11 filas de datos.
- La nota de portavocía aplica a futuras declaraciones: si no hay cita, se marca aviso, no fallo.

### Extremadura y Philip Morris

- Documento: `4 BC IA_Extremadura_Cultivo y ESG.docx`.
- Preguntas FAQ visibles: 2.
- Tabla de referencia: 6 filas de datos.
- La declaración de Cesare Trippella debe ir en `<blockquote>`.

Si la URL no coincide con ninguno de los dos títulos, PubliSEO aplica el checklist genérico.

## Recomendaciones (no bloquean)

- `<title>` de 30 a 70 caracteres.
- Meta descripción de 70 a 160 caracteres.
- URL canónica.
- `lang="es"`.
- Open Graph básico.
- Schema Article/NewsArticle con autor y fecha.
- Imágenes con `alt`.
- Contenido de al menos 300 palabras.
- Página indexable (sin `noindex`).
- HTTPS.

## Notas de implementación

- El análisis se hace en el navegador; el proxy local Node solo descarga el HTML de `hoy.es`.
- Cada requisito muestra su evidencia siempre visible, con el código HTML/JSON-LD que la justifica, y el informe PDF para el cliente incluye esas evidencias.
- Sin login, sin base de datos y sin guardar informes.
- Herramienta de uso exclusivamente local con Node; sin backend, sin login y sin base de datos.
