# ClixHub ES — App Multiplataforma de HeroClix en Español (PWA)

> **Autor:** Tomas Godoy · **Licencia:** Todos los derechos reservados (`All Rights Reserved`)

Aplicación multiplataforma (**APK Android 100% independiente con Capacitor** + **PWA** para PC y celular) para jugar **HeroClix** en español: catálogo completo de 339 expansiones con fotos reales de las miniaturas, dial interactivo con freno automático en `STOP`, lanzador de dados HeroClix, asistente de partida en modo mesa, Mi Maletín, comparador lado a lado, armador de equipos con modo torneo offline, traductor con glosario HeroClix 100% offline y reglamento PAC actualizable.

---

## Características Principales

- **Catálogo de 339 expansiones (`/`)**: búsqueda global por nombre o código en las ~11.758 figuras históricas, filtros por expansión, universo, formato (*Modern, Silver, Golden, Pulp*), rareza, poder PAC, puntos máximos, **Mi Maletín** y **Favoritas**, manteniendo búsqueda, filtros y scroll al navegar.
- **Mi Maletín y Favoritas**: marcá las miniaturas que tenés físicamente para filtrar el buscador y armar equipos usando únicamente tu colección.
- **Comparador lado a lado (`/compare`)**: enfrentá 2 figuras simultáneamente con fotos, costos, rango, objetivos, tabla completa de clics, keywords compartidas (compatibilidad de *Theme Team*), Traits y Poderes Especiales.
- **Fotos reales de las miniaturas + Lightbox**: visualizá el esculpido real de cada figura con zoom y opción para vincular URL o subir fotos propias desde el celular o PC (con compresión automática WebP/JPEG).
- **Dial interactivo en vivo (`/units/[id]`)**:
  - Selector de *Starting Lines* (múltiples costos en puntos).
  - Giro de clics (`Curar -1`, daño rápido `+1 / +2 / +3 / +4`, `KO`) con **freno automático en clics `STOP`**.
  - Los **12 colores exactos de la PAC** + casilla blanca de Poder Especial (con soporte para múltiples poderes especiales por slot) + tabla completa del dial.
  - Selector rápido **`ES` · `ES+EN` (Dual) · `EN`**.
- **Armador de Equipos (`/teams`)**:
  - Límite de puntos, formatos y validación automática de legalidad.
  - Detector de **Theme Team**, bono de iniciativa y contador de usos de **TTPC** (*Theme Team Probability Control*).
  - **Asistente de puntos restantes**: sugiere figuras compatibles con tu keyword temática que entren en los puntos sobrantes.
  - **Compartir / Importar equipo por link** (`/teams?import=...`) y copia lista para WhatsApp.
  - **Modo Torneo Offline**: descargá y guardá todos los diales completos del equipo en el dispositivo para jugar sin señal.
- **Asistente de Partida en Vivo — Modo Mesa (`/play`)**:
  - Diales simultáneos con Traits, Special Powers e Improved Abilities visibles sin salir de la partida.
  - **Lanzador de dados HeroClix**: `2d6` conectado al Ataque/Daño modificado (detecta Crítico doble 6 y Fallo Crítico doble 1) + accesos `1d6` (*Super Senses/Impervious/Shape Change*, *Willpower/Leadership*, *Break Away* con detección de *Plasticity*, *Blades/Claws/Fangs* y *Regeneración/Support*).
  - **Modificadores temporales en vivo**: `Perplex` (`-3` a `+3` por stat), `Outwit` por slot y cobertura de terreno difícil (*Hindering*).
  - **Control real de acciones y *Clearing***: contador de acciones por turno con detección automática de *Leadership* (`+1`) y limpieza de fichas únicamente a figuras que descansaron.
  - **Reloj de ronda de 50 min** con alertas sonoras/vibración (a los 5 min y al finalizar), **Pantalla Fija** (*Screen Wake Lock*), **Tracker de KOs del rival** y modal de **PAC Rápida**.
- **Reglamento y PAC Interactiva (`/rules`)**: los 48 poderes estándar en español/inglés, Reglamento Comprensivo indexado y Team Abilities.
- **Traductor Glosario HeroClix 100% Offline (`/translate`)**: diccionario integrado sin APIs externas con los 48 poderes PAC y la terminología oficial de mesa (*casillas*, *línea de visión*, *fichas de acción*, *daño penetrante*, *terreno difícil/bloqueante/elevado*), funciona instantáneamente incluso sin señal.
- **APK Android Independiente (Capacitor) + PWA**:
  - Empaquetada como archivo **`ClixHub-ES.apk`** instalable en cualquier Android sin necesitar servidor propio (usa `CapacitorHttp` nativo para consultar el catálogo de `hcunits.net` sin CORS y funciona offline con tus equipos y PAC).
  - Workflow automático `.github/workflows/build-apk.yml` que genera el `.apk` descargable en GitHub Actions.
  - Íconos PNG HD (`192×192`, `512×512`, `maskable`, `apple-touch-icon`), página `/offline`, banner inteligente de instalación e indicador de conexión.
  - **Ajustes (⚙️)**: Exportar / Restaurar respaldo completo en `.json` y **Código QR** para abrirla en red local.
- **Automatización y CI**: sincronizador semanal (`scripts/sync/` + `.github/workflows/sync.yml`), tests unitarios (`npm test`) y CI automático (`.github/workflows/ci.yml`).

---

## Stack Tecnológico

- **Frontend / Mobile APK:** Next.js 14 (App Router + Static Export), Capacitor 6 Android (`CapacitorHttp`), React 18, TypeScript, Tailwind CSS
- **Backend & Base de Datos (opcional):** Next.js Route Handlers + Supabase (PostgreSQL + índices GIN/trigram & Storage)
- **Traducción:** Motor determinista 100% offline con Glosario HeroClix (48 poderes PAC + reglas oficiales)
- **Calidad y Automatización:** `tsx --test`, TypeScript strict, GitHub Actions CI, Sync & APK Build

---

## Instalación y Uso Local (PC y Celular en Red Local)

```bash
npm install
npm run dev
```

1. Abrí `http://localhost:3000` en tu navegador.
2. Para abrirla desde tu **celular en la misma red Wi-Fi**, usá la IP local de tu PC (ej. `http://192.168.1.X:3000`) o escaneá el **QR** desde el botón de Ajustes (⚙️).
3. Para instalarla como **PWA nativa** en Android/iOS, servila bajo tu propio dominio **HTTPS** (por ejemplo detrás de tu servidor o túnel HTTPS).

### Comandos útiles

```bash
npm run dev          # Servidor de desarrollo web
npm run typecheck    # Validación TypeScript
npm test             # Tests unitarios (PAC, STOP, Clearing, Theme Team, compartir, glosario)
npm run build        # Compilación web de producción
npm run apk          # Genera dist-apk/ClixHub-ES.apk listo para pasar por WhatsApp e instalar en Android
npm run sync:all     # Sincronización manual de reglas y catálogo
```

### Variables de Entorno (opcionales)

La app funciona 100% independiente sin configurar variables. Si deseás conectar opcionalmente una base de datos **Supabase**, copiá `.env.example` a `.env.local` y ejecutá `supabase/schema.sql` en el SQL Editor de Supabase.

---

## Derechos de Autor y Licencia

**Copyright © 2026 Tomas Godoy. Todos los derechos reservados.**

Este repositorio es público únicamente con fines de portafolio y visualización. **No está permitido copiar, clonar para uso propio o de terceros, modificar, redistribuir ni desplegar este código** sin autorización previa y por escrito de **Tomas Godoy**. Ver el archivo [LICENSE](./LICENSE) para más detalles.

*Aviso legal: HeroClix® es una marca registrada de WizKids/NECA, LLC. Los nombres, personajes e imágenes de las figuras pertenecen a sus respectivos dueños (Marvel, DC Comics, WizKids/NECA). ClixHub ES es un proyecto independiente sin afiliación oficial con WizKids.*
