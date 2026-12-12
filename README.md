# ClixHub ES — App Multiplataforma de HeroClix en Español (PWA)

> **Autor:** Tomas Godoy · **Licencia:** Todos los derechos reservados (`All Rights Reserved`)

Aplicación web progresiva (**PWA**) rápida e instalable en **Android, iOS y PC** para jugar **HeroClix** en español: buscador de todas las expansiones con fotos reales de las figuras, dial interactivo clic a clic, traductor híbrido de habilidades, armador de equipos, asistente de partida en vivo y reglamento actualizable.

---

## Características Principales

- **Catálogo de 339 expansiones (`/`)**: búsqueda por nombre, código, expansión, universo, formato (*Modern, Silver, Golden, Pulp*), rareza, poder y puntos máximos.
- **Fotos reales de las miniaturas + Lightbox**: visualizá el esculpido real de cada figura con zoom y opción para vincular o subir fotos propias desde el celular o PC.
- **Dial interactivo en vivo (`/units/[id]`)**:
  - Selector de *Starting Lines* (múltiples costos en puntos).
  - Giro de clics (`+1 daño`, `-1 curar`, `KO`) e indicadores `STOP`.
  - Los **12 colores exactos de la PAC** + casilla blanca de Poder Especial + vista de tabla completa del dial.
  - Selector rápido **`ES` · `ES+EN` (Dual) · `EN`**.
- **Traductor híbrido especializado (`/translate` y `/api/translate`)**:
  - **Capa 1 (Glosario HeroClix offline)**: diccionario fijo de los 48 poderes estándar PAC y terminología de mesa (*casillas*, *línea de visión*, *fichas de acción*, *daño penetrante*).
  - **Capa 2 (Gemini API + Caché)**: traducción contextual para *Traits* y *Special Powers* cacheada en PostgreSQL (`translations_cache`).
- **Armador de Equipos (`/teams`)**: límite de puntos, formatos, detector automático de **Theme Team** e iniciativa, y carga directa al Asistente de Partida.
- **Asistente de Partida en vivo (`/play`)**: diales simultáneos de tus figuras, control de fichas de acción (`0 / 1 / 2`), contador de turnos, marcador de puntos de victoria, reloj de ronda de 50 min y consulta rápida de PAC.
- **Reglamento y PAC Interactiva (`/rules`)**: los 48 poderes estándar en español/inglés, Reglamento Comprensivo indexado y Team Abilities.
- **Actualización automática (`scripts/sync/` + `.github/workflows/sync.yml`)**: monitor del portal oficial de reglas de WizKids y sincronizador de expansiones hacia Supabase o modo local.

---

## Stack Tecnológico

- **Frontend / PWA:** Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Service Worker + `manifest.json`
- **Backend & Base de Datos:** Next.js Route Handlers + Supabase (PostgreSQL Full-Text Search & Storage)
- **Traducción:** Motor híbrido (Glosario HeroClix + Google Gemini API con caché persistente)
- **Automatización:** Scripts `tsx` + GitHub Actions programado

---

## Instalación y Uso Local

```bash
npm install
npm run dev
```

Abrí `http://localhost:3000` en tu navegador (o desde tu celular usando la IP local de tu PC).

### Variables de Entorno (opcionales para nube)

Copiá `.env.example` a `.env.local` si deseás conectar tu propia instancia de **Supabase** y **Gemini API**, y ejecutá `supabase/schema.sql` en el SQL Editor de Supabase.

```bash
npm run sync:all
```

---

## Derechos de Autor y Licencia

**Copyright © 2026 Tomas Godoy. Todos los derechos reservados.**

Este repositorio es público únicamente con fines de portafolio y visualización. **No está permitido copiar, clonar para uso propio o de terceros, modificar, redistribuir ni desplegar este código** sin autorización previa y por escrito de **Tomas Godoy**. Ver el archivo [LICENSE](./LICENSE) para más detalles.

*Aviso legal: HeroClix® es una marca registrada de WizKids/NECA, LLC. Los nombres, personajes e imágenes de las figuras pertenecen a sus respectivos dueños (Marvel, DC Comics, WizKids/NECA). ClixHub ES es un proyecto independiente sin afiliación oficial con WizKids.*
