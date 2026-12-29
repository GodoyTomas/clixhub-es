# ClixHub ES — App Multiplataforma de HeroClix en Español (PWA + APK)

> **Autor:** Tomas Godoy · **Licencia:** Todos los derechos reservados (`All Rights Reserved`)

Aplicación multiplataforma (**APK Android independiente con Capacitor** + **PWA** para PC y celular) para jugar **HeroClix** en español bajo el **Reglamento Comprensivo 2026 (vigente 2027)** y la **PAC 2026**: catálogo completo de 339+ expansiones con fotos reales, **Emulador de Figuras**, **Armador de Equipos** con **Sideline (`0 pts`)** y **Equipamiento**, **Guía de Partida Momento a Momento** con mecánicas especiales (*Return of Bruce Wayne*, *Sgt. Rock*, *Morlun*, *Inherited Technique*, *Formidable Resolve*), **Juez IA** con contexto de partida, dados multi-caras + moneda y traductor EN→ES con glosario offline + IA opcional.

---

## Características Principales

### 1. Catálogo Global y Fichas (`/`, `/unit`, `/units/[id]`, `/compare`)
- **Catálogo de 339+ expansiones**: búsqueda global por nombre o código en las ~11.758 figuras históricas, selector de **"Todas las expansiones"**, filtros por universo, formato (*Modern 3 años, Silver, Golden, Pulp*), rareza, poder PAC, puntos máximos, **Mi Maletín**, **Favoritas** y **Figuras Emuladas**.
- **Rendimiento acelerado**: caché persistente en **IndexedDB**, precalentamiento en segundo plano del índice global y navegación conservando búsqueda, filtros y scroll.
- **Dial interactivo (`/unit?id=...`)**:
  - Selector de *Starting Lines*, los **12 colores oficiales de la PAC**, casilla blanca de Poder Especial y tabla completa del dial.
  - Freno automático en clics `STOP` y soporte completo para **diales con saltos de clic** (ej. *Easy Company Soldier* clics `1, 2, 3` y `5` de reserva).
  - Sección de **Bystanders impresos en carta** (ej. *Bora & Brix*, *Daemos* y *Solus* en Morlun) con foto, valores de combate y texto traducido.
  - Selector **`ES` · `ES+EN` (Dual) · `EN`**, botón **Glosario ES** y botón **IA ES** en cada Trait / Poder Especial.
- **Comparador lado a lado (`/compare`)**: enfrentá 2 figuras reales o emuladas con fotos, dial completo, keywords compartidas (*Theme Team*), Traits y Poderes Especiales.
- **Emulador de Figuras (`/emulator`)**: creá y editá tus propias figuras personalizadas (dial clic por clic, colores PAC, traits, poderes especiales, keywords y foto propia) y usalas en toda la app.

### 2. Armador de Equipos (`/teams`)
- **Fotos visibles en todas las figuras** (tanto en el buscador como en el equipo armado) con fallback automático y persistencia inmediata en navegador.
- **Sideline / Reemplazos (`0 pts`)**: agregá figuras de recambio (*Return of Bruce Wayne*, *Shifting Focus*, *Alter Ego*) **sin consumir puntos de equipo**, con botón directo **Ver Batmans MOT** cuando detecta figuras compatibles.
- **Equipamiento y Armas Oficiales o Personalizadas**: buscá equipamiento real desde HCUnits (*Batarang*, *Trick Arrow*, *Grapnel Launcher*, etc.) con su texto `EFFECT:` real traducido, o creá armas personalizadas; alterná en 1 clic entre **consumir puntos de equipo** o **Gratis (`0 pts`)**, y pre-equipalo a una figura o dejalo en reserva del mapa.
- **Theme Team, TTPC y Respaldos**: cálculo automático de keywords compartidas, bono de iniciativa, usos de TTPC, asistente de puntos sobrantes, compartir por link (`/teams?import=...`), **Modo Torneo Offline** y botones de **Respaldar / Restaurar `.json`**.

### 3. Guía de Partida Momento a Momento — Modo Mesa (`/play`)
- **Menú de Carga 2 Jugadores**:
  - Formato de `300` a `1000` pts o **Personalizado** (`50` a `5000` pts), calculando automáticamente acciones base por turno.
  - Selección y cambio de línea de puntos por figura (`+100 (C1)`, `+50 (C4)`), carga automática de equipos guardados con su **Sideline** y **Equipamiento**, e iniciativa con **`2d6 + Theme`** o **Moneda (`Cara/Cruz`)**.
- **Asistente Interactivo de Turno (Paso a Paso con Control Estricto de Fases)**:
  - **Paso 1 · Inicio de Turno:** tarjetas con foto para **Liderazgo** (con marca `✓` en aliados elegibles de menor puntaje), **Willpower** y reemplazos de inicio como **Return of Bruce Wayne**.
  - **Paso 2 · Acciones:** tira visual con foto y estado de cada figura (`🟢 Lista`, `🔵 1 ficha`, `🟠 Solo FREE`, `💀 KO`) y accesos rápidos a sus poderes del clic actual.
  - **Paso 3 · Clearing:** vista visual en dos columnas con foto de las figuras que **se limpian** (descansaron) vs las que **conservan fichas** (actuaron).
  - **Habilidades Disponibles vs Bloqueadas con Justificación de Reglas:** cada habilidad muestra por qué puede o no ejecutarse según fase, límite de acciones, 2 fichas, `Outwit`, `Battle Fury`, `Rango 0` o uso `1 vez por turno`.
- **Combate 2d6 Visual y Modificador de Daño**:
  - Dados visuales con caras reales (`HeroClixDieFace`), alertas de **Critical Hit (Doble 6)**, **Critical Miss (Doble 1)** y **Dobles modernos 2026** (sin Knockback automático).
  - Resolución guiada de *Super Senses / Shape Change*, *Impervious*, *Mastermind*, *Probability Control / TTPC*, *Blades/Claws/Fangs*, *Steal Energy* y *Mystics*.
  - **Editor manual de daño antes de aplicar**: ajuste `-1/+1`, atajos (`+1 Obj. Ligero`, `+2 Obj. Pesado`, `+1 Empower/Enh.`) y tipo de daño (**Normal** / **Penetrante** / **Inevitable**).
- **Mapa, Daño Externo, Curación y Equipamiento 2026**:
  - Daño por **Knockback**, **Terreno Destruido** o personalizado (respetando reductores y `STOP`), curación externa segura en diales dispersos, equipamiento con suma automática de modificadores al dial y devolución automática a la reserva del mapa al soltar (`Unequip`) o quedar KO.
- **Mecánicas Especiales en Partida**:
  - **Sideline Swap** (*Return of Bruce Wayne*, *Shifting Focus*, *Alter Ego*): reemplaza en el mismo clic conservando fichas y equipo (incluso buscando candidatos de la expansión al vuelo).
  - **Generadores de Personajes y Bystanders (`0 PV`)**: detecta automáticamente *Sgt. Rock* → *Easy Company Soldier* en Clic #5 (`POWER` + soldado extra gastando 2 *Formidable Resolve*), *Morlun* → *Bora & Brix / Daemos / Solus* (`MAX 1`, `1 vez por turno`, herencia de keywords 2026) y permite crear bystanders personalizados.
  - **Herencia al KO (*Inherited Technique* de *Fight for Gotham City*)**: modal automático al caer KO para transferir el poder `Technique` a un aliado sobreviviente elegible.
  - **Contadores Especiales**: tracking automático y manual de *Formidable Resolve* (con botón para evitar el 1er KO de Sgt. Rock o gastar `+1` a todos los stats), *Slash*, *Rally* o contadores personalizados.
  - **Reglas de Tamaño (Gigantes, Colosales y Diminutos)**: detección automática de `Great Size` (línea de visión mutua sobre terreno y figuras más chicas, `Willpower 3–6` en Fase 1, `Protected: Pulse Wave`), `Giant Reach 2/3` en cuerpo a cuerpo, `Break Away` bonificado/automático por tamaño, `Colossal Stamina` (Legacy/en carta: actuar con 2 fichas sufriendo 1 daño inevitable), `Colossal Retaliation` (`FREE`) y `+1 Defensa` a distancia para personajes `Tiny`.
  - **Secuencia Oficial de Turno Automatizada**: **Inmunidad de Primer Turno (Regla 14.1)** en Turnos 1 y 2, límite de **1 acción no-FREE por figura por turno**, bloqueo de *Poison* tras moverse (Regla 27.2j), expiración automática de *Outwit*/*Perplex* al volver tu turno (Regla 20.3) y auto-salto de Fase 1 cuando no hay triggers pendientes.
- **Herramientas de Mesa y Fin de Partida**:
  - **Lanzador de dados**: `2d6` HeroClix + poliédricos (`d6, d8, d10, d12, d20, d100`, sin `d4`) + **Moneda (`Cara/Cruz`)**.
  - **Reloj de ronda aislado** (`MatchTimer`) con alertas sonoras/vibración, **Pantalla Fija** (*Wake Lock*), **Registro Momento a Momento**, **Resumen Final de Partida** (automático por eliminación total o manual), **PAC Rápida** y **Juez IA** en modal con contexto en vivo.

### 4. Juez IA, Reglamento 2026–2027 y Traductor (`/judge`, `/rules`, `/translate`)
- **Juez IA HeroClix (`/judge`)**: responde dudas de reglas, combos e interacciones usando RAG pre-indexado del **Reglamento Comprensivo Julio 2026 (vigente 2027)** + **PAC 2026**, con rotación automática multi-key **Groq + Gemini** y fallback offline inteligente.
- **Reglamento y PAC 2026–2027 (`/rules`)**: los 48 poderes PAC actualizados (Rango mínimo 4, Pulse Wave rango fijo 4, Quake destruye terreno, Smoke Cloud FREE), rotación Modern de 3 años, equipamiento 2026, Sideline, bystanders y herencia al KO.
- **Traductor EN→ES (`/translate`)**: glosario offline ampliado que limpia markup crudo de HCUnits (`[set:...]`, `[ta:...]`, `[MAX 1]`, `//`, `*`) + botón opcional de **Traducción Natural (IA)**, con cuadros completos sin recortes.

---

## Stack Tecnológico

- **Frontend / Mobile APK:** Next.js 14 (App Router + Static Export), Capacitor 6 Android (`CapacitorHttp`), React 18, TypeScript, Tailwind CSS
- **IA (opcional):** Rotación multi-key Groq + Gemini con RAG local de reglas 2026–2027 y respaldo 100% offline
- **Base de Datos (opcional):** Supabase (PostgreSQL + Storage) con carga diferida (sin dependencias activas si no se configura)
- **Calidad y Automatización:** `tsx --test` (`20` tests unitarios), TypeScript strict, GitHub Actions CI (`ci.yml`), sincronización semanal (`sync.yml`) y compilación manual de APK Android (`build-apk.yml` vía `workflow_dispatch` en Node 22)

---

## Instalación y Uso Local (PC y Celular en Red Local)

```bash
npm install
npm run dev
```

1. Abrí `http://localhost:3000` en tu navegador.
2. Para abrirla desde tu **celular en la misma red Wi-Fi**, usá la IP local de tu PC (ej. `http://192.168.1.X:3000`) o escaneá el **QR** desde el botón de Ajustes (⚙️).
3. Para instalarla como **PWA**, servila bajo **HTTPS** o compilá el `.apk` Android independiente con `npm run apk`.

### Comandos útiles

```bash
npm run dev          # Servidor de desarrollo web
npm run typecheck    # Validación TypeScript (tsc --noEmit)
npm test             # 20 tests unitarios (PAC 2026, Turno 1, Gigantes/Colosales/Tiny, mecánicas especiales, traductor)
npm run build        # Compilación web de producción
npm run apk          # Genera dist-apk/ClixHub-ES.apk listo para instalar en Android
npm run sync:all     # Sincronización manual de reglas y catálogo
```

### Variables de Entorno (opcionales)

La app funciona 100% independiente sin configurar variables. Copiá `.env.example` a `.env.local` (ignorado por Git) si querés habilitar:
- **Juez IA y Traducción Natural (IA):** `GROQ_API_KEYS` / `GROQ_API_KEY` y/o `GEMINI_API_KEYS` / `GEMINI_API_KEY`.
- **Supabase (opcional):** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (ejecutando `supabase/schema.sql`).

---

## Derechos de Autor y Licencia

**Copyright © 2026 Tomas Godoy. Todos los derechos reservados.**

Este repositorio es público únicamente con fines de portafolio y visualización. **No está permitido copiar, clonar para uso propio o de terceros, modificar, redistribuir ni desplegar este código** sin autorización previa y por escrito de **Tomas Godoy**. Ver el archivo [LICENSE](./LICENSE) para más detalles.

*Aviso legal: HeroClix® es una marca registrada de WizKids/NECA, LLC. Los nombres, personajes e imágenes de las figuras pertenecen a sus respectivos dueños (Marvel, DC Comics, WizKids/NECA). ClixHub ES es un proyecto independiente sin afiliación oficial con WizKids.*
