<div align="center">

# ⚡ ClixHub ES

### Plataforma Integral de HeroClix en Español · Reglas 2026–2027 · PWA + APK Android

[![Next.js 14](https://img.shields.io/badge/Next.js-14.2-000000?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Capacitor Android](https://img.shields.io/badge/Android_APK-Capacitor_6-3DDC84?style=for-the-badge&logo=android&logoColor=000000)](https://capacitorjs.com/)
[![Reglas HeroClix](https://img.shields.io/badge/Reglas-2026--2027_%C2%B7_PAC_2026-F59E0B?style=for-the-badge)](#)
[![Tests](https://img.shields.io/badge/Tests-38%2F38_Passing-10B981?style=for-the-badge)](#validación-y-calidad)
[![License](https://img.shields.io/badge/License-All_Rights_Reserved-EF4444?style=for-the-badge)](./LICENSE)

<br />

**Catálogo global de 339+ expansiones · Team-Up & Legacy Cards · 383+ equipamientos ejecutables · Dial Circular HeroClix · Combate 6-Pasos PAC 2026 · Doble Team Ability (`Defenders + Mystics`) · Emulador de Figuras · Guía de Partida Momento a Momento · Juez IA RAG 2026–2027**

[Características](#-características-principales) · [Motor de Combate](#-motor-de-combate-en-6-pasos-reglamento-20262027) · [Equipamiento y Objetos](#-equipamiento-ejecutable-y-objetos-del-mapa) · [Instalación](#-instalación-y-uso-local) · [APK Android](#-compilación-apk-android) · [Arquitectura](#-arquitectura-y-stack)

</div>

---

## 🎯 ¿Qué es ClixHub ES?

**ClixHub ES** es una aplicación multiplataforma (**Web PWA** para PC/celular + **APK Android nativo** con Capacitor) diseñada para acompañar partidas reales de **HeroClix** en español de principio a fin, siguiendo fielmente el **Reglamento Comprensivo 2026 (vigente 2027)** y la **PAC 2026**.

A diferencia de un visor estático de diales, ClixHub ES **calcula, valida y guía cada ventana de las reglas en vivo**: controla fases de turno, inmunidad de primer turno, límite de acciones, combate paso a paso con *Probability Control §21.3b*, auras de equipo con **Doble Team Ability** (*Defenders* + *Mystics* simultáneos), *Team-Up Cards* y *Legacy Cards*, poderes otorgados por equipamiento activo, mazos de cartas (*Trick Arrow*, *One-Shots*), objetos del mapa con *Super Fuerza*, tamaños (*Gigantes*, *Colosales* y *Diminutos*), reemplazos de Sideline, generadores de *Bystanders* con tokens pasivos al KO y herencia al KO.

---

## ✨ Características Principales

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🔎 Catálogo Global, Dial Circular & Cartas Especiales</h3>
      <ul>
        <li><b>339+ expansiones (~11.758+ figuras)</b> con búsqueda global instantánea, selector de <i>"Todas las expansiones"</i> y caché offline en <b>IndexedDB (v3)</b>.</li>
        <li><b>Soporte nativo de <code>🤝 Team-Up Cards</code> y <code>🏛️ Legacy Cards</code>:</b> filtros dedicados, insignias visuales, visualización del trait <code>TEAM-UP</code> y validación de formatos oficiales.</li>
        <li><b>Dial Circular estilo peana HeroClix + Dial Tabular:</b> <i>Starting Lines</i>, 12 colores PAC, poderes blancos especiales, freno automático en <code>STOP</code>, soporte para <b>diales con saltos de clic</b> (ej. <i>Easy Company Soldier</i> C1–C3 y C5) y <b>Bystanders impresos en carta</b>.</li>
        <li><b>Comparador lado a lado</b> (<code>/compare</code>) y <b>Emulador de Figuras</b> (<code>/emulator</code>) para crear y jugar figuras personalizadas en toda la app.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🛡️ Armador de Equipos Pro (<code>/teams</code>)</h3>
      <ul>
        <li><b>Fotos reales</b> en buscador, equipo, Sideline y equipamiento, con hidratación automática de <code>keywords</code> y <code>team_abilities</code>, persistencia local y respaldos <code>.json</code>.</li>
        <li><b>Validador de Formatos Oficiales:</b> <i>Modern Age (3 años)</i>, <i>Silver</i>, <i>Golden</i> y <i>Pulp</i> — aplica la <b>Regla de No Repetir Nombres</b> en fuerza inicial con <i>Team-Up Cards</i> (Sideline excluida) y legalidad de <i>Legacy Cards</i> (legales en Modern, prohibidas en Pulp).</li>
        <li><b>Sideline / Reemplazos (<code>0 pts</code>):</b> agregá figuras de recambio (<i>Return of Bruce Wayne</i>, <i>Shifting Focus</i>, <i>Alter Ego</i>) sin consumir puntos, con atajo directo a <b>Batmans de Masters of Time</b>.</li>
        <li><b>Equipamiento Global (383+ ítems):</b> busca en todas las expansiones (ej. <code>Utility Belt [FFGC]</code> y <code>Utility Belt [BTU]</code>), alterna costo en puntos o <b>Gratis (0 pts)</b>, y configura <b>3 Trick Arrows</b> o <b>One-Shots</b> antes de jugar.</li>
        <li><b>Theme Team Oficial (<code>+3</code> iniciativa fija, sin TTPC)</b>, sugerencias de puntos sobrantes, <b>Código QR compartible</b> y <b>Modo Torneo Offline</b>.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>⚔️ Guía de Partida Momento a Momento (<code>/play</code>)</h3>
      <ul>
        <li><b>Partidas de 300 a 1000 pts</b> (o límite personalizado <code>50–5000</code>), carga de 2 jugadores con Sideline/Equipamiento, iniciativa con <code>2d6 + Theme (+3)</code> o <b>Moneda</b>.</li>
        <li><b>Asistente estricto de Fases 1 / 2 / 3:</b> Liderazgo disponible en Fase 1 y en Fase 2 antes de la 1ra acción con costo (con chequeo oficial <code>&lt;=</code> puntos), validaciones con cita de regla y <b>Deshacer (Undo)</b> estable.</li>
        <li><b>Panel de Inteligencia Táctica & Alertas Reactivas:</b> muestra probabilidad matemática real de impacto con <code>2d6</code> y avisa antes de tirar si el rival tiene <i>Mystics</i>, <i>Defenders</i>, <i>Super Senses</i>, <i>Shape Change</i>, <i>Impervious</i> o <i>Mastermind</i>.</li>
        <li><b>Herramientas de Mesa:</b> reloj de ronda, pantalla fija (<i>Wake Lock</i>), <b>efectos de sonido Web Audio</b> opcionales, dados <code>2d6</code> + poliédricos (<code>d6, d8, d10, d12, d20, d100</code>) + <b>Moneda</b>, historial en vivo y <b>Modal de Resumen Final de Victoria</b>.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🤖 Juez IA, Reglamento & Traductor</h3>
      <ul>
        <li><b>Juez IA HeroClix (<code>/judge</code>):</b> responde consultas de reglas, combos e interacciones con <b>RAG pre-indexado 2026–2027</b> y contexto de la partida activa.</li>
        <li>Rotación automática multi-key (<b>Groq + Gemini</b>) con respaldo inteligente <b>100% offline</b>.</li>
        <li><b>Reglamento y PAC 2026–2027 (<code>/rules</code>):</b> los 48 poderes PAC vigentes (Rango mín. 4, Pulse Wave rango fijo 4, Quake destruye terreno, Smoke Cloud FREE, rotación 3 años, <i>Probability Control §21.3b</i>, <i>Theme Team +3</i>, <i>Team-Up & Legacy Cards</i>).</li>
        <li><b>Traductor EN→ES (<code>/translate</code>):</b> glosario offline que limpia markup de HCUnits (<code>[set:...]</code>, <code>[ta:...]</code>, <code>[im:...]</code>, <code>[MAX 1]</code>) + modo <b>Traducción Natural con IA</b>.</li>
      </ul>
    </td>
  </tr>
</table>

---

## ⚔️ Motor de Combate en 6 Pasos (Reglamento 2026–2027)

```mermaid
flowchart LR
    S1["1️⃣ Pre-Ataque<br/>CLOSE base (todas las figuras)<br/>RANGE · Blades · Shape Change<br/>Perplex · Outwit · Defenders/Police"]
    S2["2️⃣ Tirada 2d6<br/>Cálculo de impacto + % real<br/>Critical Hit (6-6) / Miss (1-1)<br/>Super Senses"]
    S3["3️⃣ Prob Control (§21.3b)<br/>IMPACTO → solo Defensor<br/>FALLO → solo Atacante<br/>Prob-a-Prob + SAFEGUARD"]
    S4["4️⃣ Daño & Reductores<br/>Impervious · Invincible<br/>Exploit · Incapacitate<br/>Mastermind · Editor libre"]
    S5["5️⃣ Post-Resolución<br/>Mystics (1 dmg penetrante)<br/>Steal Energy · Flurry 2do ataque<br/>STOP Click · KO & Tokens Pasivos"]

    S1 --> S2 --> S3 --> S4 --> S5
```

### Reglas Oficiales Automatizadas en Mesa
- **Ataque Melee (`CLOSE`) Universal:** toda figura puede declarar un ataque cuerpo a cuerpo básico aunque su carta no muestre poderes de ataque especiales, respetando Rango mínimo 4 para ataques a distancia (`RANGE`).
- **Probability Control Oficial 2026 (§21.3b):**
  - Si la tirada es **IMPACTO**, **únicamente el Defensor** puede forzar re-tiro; si la tirada es **FALLO**, **únicamente el Atacante** puede re-tirar. Al responder con un segundo *Prob* (*Prob-a-Prob*), el turno de respuesta alterna automáticamente de bando.
  - Respeta `SAFEGUARD: Opposing Probability Control`, *Prob* condicional solo contra oponentes (ej. *Scarlet Witch `av60018`*) y *Prob* escalable por action tokens (ej. *Doctor Strange `wkm26MVOP26-004`*: `1 + tokens` usos por turno).
- **Doble Team Ability & Auras Pasivas de Equipo (`Defenders` + `Mystics`, `Police`, `Hydra`):**
  - Analiza traits y *Team-Up Cards* cláusula por cláusula (sin que `SAFEGUARD:` oculte el aura) para otorgar Team Abilities a todo el equipo.
  - Si una pasiva convierte al equipo en **Defenders**, las figuras con **Mystics** impreso mantienen **ambas Team Abilities a la vez**: comparten la Defensa más alta (*Replace-Then-Modify* de `Defenders`) **y** devuelven 1 daño penetrante de `Mystics` al recibir daño de ataque. Si el portador del aura cae KO, la TA otorgada se apaga automáticamente.
- **Flujo de Fases 1 / 2 / 3 & Reglas Core:**
  - **Inmunidad de Primer Turno (Regla 14.1):** en Turnos 1 y 2 las figuras rivales en su zona de inicio son inmunes a ataques y efectos hasta moverse.
  - **Liderazgo Persistente Multi-Turno:** ejecutable en Fase 1 y en Fase 2 antes de la primera acción con costo (`actionsUsed === 0`), con chequeo `<=` puntos del PAC 2026 y recordatorio visual en pantalla.
  - **Límite de 1 acción no-FREE por figura**, **Veneno (*Poison* · Regla 27.2j)** bloqueado si la figura se movió este turno, **Expiración exacta de *Outwit/Perplex* (Regla 20.3)**, **Incapacitate** (1 daño penetrante bloqueable por *Invincible*) y **Flurry** (ataque consecutivo en 1 clic).
- **Tamaños Especiales (*Gigantes*, *Colosales* y *Diminutos*):** `Great Size` (LoF mutua sobre terreno y figuras menores, `Willpower 3–6` en Fase 1, `Protected: Pulse Wave`), `Giant Reach 2/3`, `Break Away` bonificado/automático, `Colossal Stamina`, `Colossal Retaliation (FREE)` y `+1 Defensa` a distancia para `Tiny`.
- **Reemplazos de Sideline Estables (Reglas 21.12 y 25.2d):** al usar *Return of Bruce Wayne* o *Shifting Focus*, el motor puro e idempotente (`match-lifecycle.ts`) transfiere únicamente fichas, estado de acción y carry, mantiene el número de clic y deja caer equipamiento/objetos a la reserva con banner de re-equipamiento rápido (`POWER · +1 ficha` o `FREE`), probado en partidas largas multi-turno sin pérdida de estado ni corrupción de IDs.
- **Generadores, Tokens Pasivos al KO & Herencia:**
  - *Sgt. Rock (`MOT #028`)* y *Sgt. Rock Team-Up (`MOT #028.01`)* → generan *Easy Company Soldier (`MOT #012`)* en Clic #5 (`0 PV`) y acumulan automáticamente tokens pasivos de *Formidable Resolve* (con modificadores aplicados en vivo al caer un Soldado).
  - *Morlun (`SPV #039`)* → genera *Bora & Brix*, *Daemos* y *Solus* (`MAX 1`, `1/turno`, herencia de keywords 2026).
  - *Fight for Gotham City (`Inherited Technique`)* → modal automático al caer KO para transferir el poder a un aliado elegible.

---

## 🎒 Equipamiento Ejecutable y Objetos del Mapa

ClixHub ES parsea los poderes PAC, modificadores, rango mínimo, `Giant Reach` y mecánicas interactivas de cada equipamiento desde HCUnits ([equipment-effects.ts](src/lib/equipment-effects.ts)):

| Mecánica | Ejemplos Oficiales | Comportamiento en ClixHub ES |
| :--- | :--- | :--- |
| **🏹 Mazo de Cartas (`ON REVEAL`)** | *Trick Arrow* (`MOT #007`, `MSNP #015`, `MVX`) | Carga las 16 cartas oficiales; elegís hasta **3 boca abajo**; al impactar revelás **1 por turno** (queda boca arriba/gastada). |
| **🎡 Rueda Multi-Modo (`1d6`)** | *Utility Belt* (`BTU #s001`) | 6 modos independientes (*Smoke Grenades*, *Handcuffs*, *Grapnel Gun*, *Batarangs* con Rango mín. 4 + RCE, *Disguise Kit*, *First Aid Kit*) + botón **`🎡 Girar (FREE · 1d6)`**. |
| **📜 Mazo *One-Shot* (Fase 1)** | *Utility Belt* (`FFGC #531`) | Vincula los 6 *Utility Belt One-Shots* oficiales (`ffgcOS001–006`); volteo boca abajo al usar y **boca arriba en Fase 1**. |
| **🔄 Equipo Intercambiable** | *Batarang* (`FFGC #026 ↔ #536 ↔ #538`) | Botones en Fase 1 y panel activo para cambiar de versión desde fuera de la partida en 1 clic sin puntuar. |
| **🎲 Tabla Aleatoria `1d6`** | *Peacemaker's Helmet* (`DCX #s001`) | Botón **`🎲 Tirar (FREE · 1d6)`**: `1–5` activa ese modo/poder automáticamente; `6` habilita elección libre. |
| **🎛️ Equipamiento con Dial** | *Batcycle* (`FFGC #523`), *Motorcycle*, *Pegasus* | Selector de clics del dial del vehículo sumando su `+Velocidad` y poderes PAC del clic elegido. |
| **💍 Generador de *Constructs*** | *Lantern Rings* (`LL #s001–010`, `BTU #s002–003`) | Genera *Constructs* oficiales (`0 PV`) al tablero sin repetir en la partida (`POWER`, o `FREE` con keyword listada) + `+1` a *Willpower* (`4–6`). |
| **💎 *Infinity Quest* & Clearing** | *Soul Gem*, *Power Gem*, *Reality Gem* (`M25A`) | Al sacar **10+** en ataque ofrece equipar la Gema desde Sideline sin ficha; *Soul Gem* cura automáticamente al limpiar; soporta multi-equipamiento. |
| **🔨 *Giant Reach* & Marcadores** | *Mjolnir* (`CLTR #s001`), *Yaka Arrow* (`CLTR #s005`) | *Mjolnir* aplica `Giant Reach 3` en cuerpo a cuerpo/Charge; *Yaka Arrow* ejecuta acción `FREE` dirigida de `1 daño penetrante`. |

### 🗺️ Objetos del Mapa, Terreno Bloqueante y Desarme ([map-objects.ts](src/lib/map-objects.ts))
- **Aviso automático tras moverse:** al usar `MOVE`, `Sidestep`, `Phasing`, `Charge`, `Running Shot` o `Hypersonic`, un banner permite marcar en 1 clic si la figura levantó un objeto del mapa.
- **Validación de *Super Fuerza* y límite de 1 objeto:** *Objetos Pesados* (`+2 CLOSE` / arrojar Rango 6 · 3 daño) y *Terreno Bloqueante* (se convierte en **Escombros / Debris** al destruirse) exigen *Super Strength*; *Objetos Ligeros* (`+1 CLOSE` / arrojar Rango 8 · 2 daño) y *Consumibles* (Botiquín / Celda de Energía) pueden ser levantados por cualquiera.
- **Destrucción al usar y caída automática:** al atacar/arrojar o consumir un objeto se destruye automáticamente; si una figura **cae KO** o **pierde *Super Strength* al recibir daño**, su objeto cae al mapa al instante.
- **Desarme y Destrucción rival:** en cualquier figura (propia o rival) podés ejecutar **`🫳 Desarmar (Drop al mapa)`** o **`💥 Destruir (KO / → Debris)`** respetando la palabra clave `Indestructible`.

---

## 🛠️ Arquitectura y Stack

| Capa | Tecnologías y Módulos Clave |
| :--- | :--- |
| **Web & UI** | Next.js 14 (App Router), React 18, TypeScript strict, Tailwind CSS, Lucide Icons, Web Audio FX (`sound-fx.ts`), Dial Circular (`CircularHeroClixDial.tsx`), QR (`TeamQrModal.tsx`) |
| **Motor de Reglas** | `match-rules.ts`, `combat-windows.ts` (6-pasos + §21.3b + Doble TA), `combat-analytics.ts`, `match-lifecycle.ts` (swaps/equip/KO puros), `special-mechanics.ts`, `equipment-effects.ts`, `map-objects.ts`, `format-validator.ts` |
| **Mobile Nativo** | Capacitor 6 Android (`CapacitorHttp`, exportación estática `output: 'export'`, APK instalable) |
| **Datos y Caché** | HCUnits API (figuras, equipamiento, Team-Up & Legacy Cards) con caché en disco + IndexedDB v3 en cliente |
| **IA (Opcional)** | Rotación multi-key Groq + Gemini con RAG del Reglamento 2026–2027 y respaldo 100% offline |
| **Persistencia** | `localStorage` + IndexedDB + Exportación/Importación `.json` (Supabase opcional por env) |
| **Testing & CI** | `tsx --test` (**38 tests unitarios y simulaciones completas**), `tsc --noEmit`, GitHub Actions (`ci.yml`, `sync.yml`, `build-apk.yml`) |

---

## 🚀 Instalación y Uso Local

```bash
# 1. Instalar dependencias
npm install

# 2. Iniciar servidor de desarrollo
npm run dev
```

1. Abrí **`http://localhost:3000`** en tu PC.
2. Para usarlo desde tu **celular en la misma red Wi-Fi**, ingresá la IP local de tu PC (ej. `http://192.168.1.X:3000`) o escaneá el **código QR** desde Ajustes (⚙️).
3. Para instalar como **PWA**, servila bajo **HTTPS** o generá el APK nativo.

### Comandos Disponibles

| Comando | Descripción |
| :--- | :--- |
| `npm run dev` | Levanta el servidor local de desarrollo (`http://localhost:3000`) |
| `npm run typecheck` | Verificación estricta de TypeScript (`tsc --noEmit`) |
| `npm test` | Ejecuta los **38 tests unitarios y simulaciones de partida** del motor de reglas |
| `npm run build` | Genera la compilación optimizada de producción |
| `npm run apk` | Compila **`dist-apk/ClixHub-ES.apk`** listo para instalar en Android |
| `npm run sync:all` | Sincronización manual de reglas y catálogo |

---

## 📱 Compilación APK Android

Con Android Studio / SDK configurado localmente (Node 22+ recomendado):

```bash
npm run apk
```

El instalador final se guarda en `dist-apk/ClixHub-ES.apk`. También podés disparar la compilación bajo demanda en GitHub Actions desde **Actions → ClixHub ES — Compilar APK Android → Run workflow** (`workflow_dispatch`).

---

## 🔐 Variables de Entorno (Opcionales)

La aplicación funciona **100% sin configuración externa**. Si querés habilitar el **Juez IA con LLM** o respaldo en nube, copiá `.env.example` a `.env.local` (ignorado por Git):

| Variable | Uso |
| :--- | :--- |
| `GROQ_API_KEYS` / `GROQ_API_KEY` | Rotación de claves Groq para Juez IA y Traducción Natural |
| `GEMINI_API_KEYS` / `GEMINI_API_KEY` | Rotación de claves Gemini como respaldo/alternativa IA |
| `NEXT_PUBLIC_SUPABASE_URL` / `ANON_KEY` | Base de datos opcional en Supabase (`supabase/schema.sql`) |

---

## ✅ Validación y Calidad

El motor central cuenta con **38 suites de pruebas automatizadas** en [tests/heroclix-core.test.ts](tests/heroclix-core.test.ts) que verifican:
- Los 48 poderes de la **PAC 2026** y reglas **2026–2027**.
- **Pipeline de Combate en 6 Pasos:** melee base universal, `Blades`, `Shape Change`, `Super Senses`, `Impervious`, `Invincible`, `Exploit`, `Incapacitate`, `Flurry`, `Mastermind`, `Mystics` y `Steal Energy`.
- **Probability Control Oficial (§21.3b):** Defensor solo sobre impacto, Atacante solo sobre fallo, contrarrespuesta *Prob-a-Prob*, `SAFEGUARD: Opposing Probability Control`, *Prob* *opposing-only* y *Prob* escalable por action tokens.
- **Doble Team Ability (`Defenders` + `Mystics`) por auras pasivas de equipo**, cláusulas con `SAFEGUARD:` y apagado automático al caer KO el portador.
- **Team-Up Cards (`alternate_card`)** con regla oficial de no repetir nombres en fuerza inicial (Sideline excluida) y **Legacy Cards (`legacy_card`)** (Modern legal / Pulp prohibida).
- **Theme Teams 2026** (`+3` iniciativa fija, sin TTPC), **Liderazgo multi-turno** (Fase 1 y Fase 2 pre-acción) y **Tokens pasivos al KO de bystanders/aliados** con keywords heredadas y modificadores pasivos automáticos.
- **Reglas de tamaño** (*Colosales*, *Gigantes*, *Diminutos*), **Equipamientos ejecutables** (*Utility Belt* BTU/FFGC, *Trick Arrow* 16 cartas, *Batarang*, *Peacemaker's Helmet*, *Batcycle*, *Lantern Rings*, *Infinity Gems*, *Mjolnir*, *Yaka Arrow*) y **Objetos del mapa**.
- **Dos simulaciones integrales de partidas completas (16 turnos + Simulación #2 de combate exhaustivo):** *Return of Bruce Wayne*, swaps repetidos, *Utility Belt* equipar/girar/desequipar/transferir, *Bystanders*, *KO Tokens*, *Prob* ofensivo/defensivo, *Perplex*, *Liderazgo*, *Defenders + Mystics*, curación, `STOP` y victoria.

---

## 📄 Derechos de Autor y Licencia

**Copyright © 2026 Tomas Godoy. Todos los derechos reservados.**

Este repositorio es público únicamente con fines de portafolio y visualización. **No está permitido copiar, clonar para uso propio o de terceros, modificar, redistribuir ni desplegar este código** sin autorización previa y por escrito de **Tomas Godoy**. Ver [LICENSE](./LICENSE) para más detalles.

> *Aviso legal: HeroClix® es una marca registrada de WizKids/NECA, LLC. Los nombres, personajes e imágenes de las figuras pertenecen a sus respectivos titulares (Marvel, DC Comics, WizKids/NECA). ClixHub ES es un proyecto independiente sin afiliación oficial con WizKids.*
