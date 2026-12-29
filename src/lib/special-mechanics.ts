import { PowerSlot, Unit } from '@/types/heroclix';

export interface SidelineSwapMechanic {
  traitName: string;
  timing: 'beginning' | 'free' | 'power';
  sameClick: boolean;
  canHealAlternative: boolean;
  suggestedSetId?: string;
  suggestedNameQuery?: string;
  summaryEs: string;
}

export interface GeneratorMechanic {
  id: string;
  sourcePowerName: string;
  kind: 'unit_reference' | 'bystander' | 'custom_bystander';
  actionKind: 'POWER' | 'FREE' | 'TRIGGERED';
  oncePerTurn?: boolean;
  bonusPerTwoCounters?: string;
  name: string;
  targetUnitId?: string;
  startingClick: number;
  maxOnMap?: number; // e.g. [MAX 1]
  scoresVP: boolean;
  bystanderUnit?: Unit;
  summaryEs: string;
}

export interface KoInheritanceMechanic {
  traitName: string;
  qualifyingKeyword?: string;
  requiresUnequipped?: boolean;
  inheritablePowers: Array<{
    powerName: string;
    description: string;
    slot?: PowerSlot;
  }>;
  summaryEs: string;
}

export interface KoCounterTriggerMechanic {
  traitName: string;
  counterName: string;
  triggerKeyword?: string;
  preventsFirstKO?: boolean;
  spendForAllStatsPlusOne?: boolean;
  summaryEs: string;
}

export interface UnitSpecialMechanics {
  sidelineSwap: SidelineSwapMechanic | null;
  generators: GeneratorMechanic[];
  koInheritance: KoInheritanceMechanic | null;
  koCounterTriggers: KoCounterTriggerMechanic[];
  namedCounters: string[];
}

export function detectSpecialMechanics(unit: Unit): UnitSpecialMechanics {
  const allEntries: Array<{ name: string; text: string; slot?: PowerSlot }> = [
    ...unit.traits.map((t) => ({
      name: t.name_es || t.name_en,
      text: `${t.name_en} ${t.description_en} ${t.description_es ?? ''}`,
    })),
    ...unit.special_powers.map((sp) => ({
      name: sp.name_es || sp.name_en,
      text: `${sp.name_en} ${sp.description_en} ${sp.description_es ?? ''}`,
      slot: sp.slot,
    })),
  ];

  let sidelineSwap: SidelineSwapMechanic | null = null;
  const generators: GeneratorMechanic[] = [];
  let koInheritance: KoInheritanceMechanic | null = null;
  const koCounterTriggers: KoCounterTriggerMechanic[] = [];
  const namedCounters = new Set<string>();

  // 1. Detect Sideline Swap / Shifting Focus / Return of Bruce Wayne / Alter Ego
  for (const entry of allEntries) {
    const lower = entry.text.toLowerCase();
    const isReturnOfBruce = /return of bruce wayne/i.test(entry.text);
    const isShiftingFocus = /shifting focus/i.test(entry.text);
    const isAlterEgo = /alter ego/i.test(entry.text);
    const isReplaceSameClick =
      /(replace|reemplaza|swap).*(another character|otro personaje|sideline|same click|mismo clic)/i.test(
        lower
      );

    if (isReturnOfBruce || isShiftingFocus || isAlterEgo || isReplaceSameClick) {
      const timing: SidelineSwapMechanic['timing'] = /beginning of your turn|inicio de tu turno/i.test(
        lower
      )
        ? 'beginning'
        : /\bfree\b/i.test(lower)
        ? 'free'
        : 'power';
      const sameClick = /same click|mismo clic/i.test(lower) || isReturnOfBruce || isShiftingFocus;
      const canHealAlternative = /heal.*1 click|curar.*1 clic/i.test(lower) || isReturnOfBruce;

      sidelineSwap = {
        traitName: entry.name,
        timing,
        sameClick,
        canHealAlternative,
        suggestedSetId: isReturnOfBruce ? unit.expansion_id || 'mot' : unit.expansion_id,
        suggestedNameQuery: unit.name,
        summaryEs: isReturnOfBruce
          ? 'Inicio de turno: elegí reemplazar por otro Batman con "Return of Bruce Wayne" en el mismo número de clic (desde Sideline 0 pts) o curar 1 clic.'
          : isShiftingFocus
          ? 'Shifting Focus: podés reemplazar esta figura por otra con Shifting Focus del mismo nombre en el mismo clic (Sideline 0 pts).'
          : 'Permite reemplazar esta figura por otra compatible desde la Sideline (0 pts de equipo).',
      };
      break;
    }
  }

  // 2A. Auto-detect printed card bystanders (e.g. Morlun spv039 -> Bora & Brix, Daemos, Solus!)
  const fullCardText = allEntries.map((e) => e.text).join(' ');
  const hasMaxOne = /\[max\s*1\]|max\s*1/i.test(fullCardText);
  const btOncePerTurn = /once per turn.*generate|una vez por turno.*gener/i.test(fullCardText);
  const btActionKind: GeneratorMechanic['actionKind'] = /\bpower:\s*[^.]*generate/i.test(
    fullCardText
  )
    ? 'POWER'
    : /\bfree:\s*[^.]*generate/i.test(fullCardText)
    ? 'FREE'
    : 'TRIGGERED';

  if (unit.associated_bystanders && unit.associated_bystanders.length > 0) {
    for (const bt of unit.associated_bystanders) {
      generators.push({
        id: `bt:${bt.id}`,
        sourcePowerName: 'Bystander de carta',
        kind: 'bystander',
        actionKind: btActionKind,
        oncePerTurn: btOncePerTurn,
        name: bt.name,
        targetUnitId: bt.id,
        startingClick: bt.starting_lines[0] ?? bt.dial[0]?.click ?? 1,
        maxOnMap: hasMaxOne ? 1 : undefined,
        scoresVP: false,
        bystanderUnit: bt,
        summaryEs: `Genera el bystander ${bt.name} (${
          btActionKind === 'POWER'
            ? 'acción POWER'
            : btActionKind === 'FREE'
            ? 'FREE'
            : 'efecto disparado'
        } · 0 PV al quedar KO${hasMaxOne ? ' · MAX 1 en mapa' : ''}${
          btOncePerTurn ? ' · 1 vez por turno' : ''
        }).`,
      });
    }
  }

  // 2B. Auto-detect HCUnits inline character generators:
  // e.g. "Generate a [set:mot] #012 Easy Company Soldier on click #5"
  const seenGenTargets = new Set<string>(generators.map((g) => g.targetUnitId ?? g.name));
  const refRegex =
    /generate\s+(?:a|an|up to \d+)?\s*\[set:([a-z0-9_-]+)\]\s*#([a-z0-9._-]+)\s+([^.,;(\n]+?)(?:\s+on\s+click\s*#?(\d+))?(?=\s+(?:within|adjacent|from|this|and|or)|[.,;(\n]|$)/gi;

  for (const entry of allEntries) {
    let match: RegExpExecArray | null;
    refRegex.lastIndex = 0;
    while ((match = refRegex.exec(entry.text)) !== null) {
      const setCode = match[1].toLowerCase();
      const numCode = match[2].toLowerCase();
      const targetName = match[3].trim();
      const clickNum = match[4] ? Number(match[4]) : 1;
      const targetUnitId = `${setCode}${numCode}`;
      if (seenGenTargets.has(targetUnitId)) continue;
      seenGenTargets.add(targetUnitId);

      const noScore = /aren['’]t scored|not scored|sin puntuar/i.test(entry.text);
      const genActionKind: GeneratorMechanic['actionKind'] = /\bpower:/i.test(entry.text)
        ? 'POWER'
        : /\bfree:/i.test(entry.text)
        ? 'FREE'
        : 'TRIGGERED';
      const bonusCounterMatch = entry.text.match(
        /remove any number of\s+([A-Z][A-Za-z0-9\s'-]{2,28}?)\s+tokens.*for every 2 tokens/i
      );
      generators.push({
        id: `gen:${targetUnitId}:c${clickNum}`,
        sourcePowerName: entry.name,
        kind: 'unit_reference',
        actionKind: genActionKind,
        oncePerTurn: /once per turn/i.test(entry.text),
        bonusPerTwoCounters: bonusCounterMatch ? bonusCounterMatch[1].trim() : undefined,
        name: targetName,
        targetUnitId,
        startingClick: clickNum,
        scoresVP: !noScore,
        summaryEs: `${genActionKind}: Genera a ${targetName} (${setCode.toUpperCase()}-${numCode}) en Clic #${clickNum}${
          noScore ? ' (0 PV al quedar KO)' : ''
        }.`,
      });
    }
  }

  // 2C. Generic bystander generation fallback when card mentions generating a bystander but HCUnits has no bt entries
  if (generators.length === 0) {
    for (const entry of allEntries) {
      const m = entry.text.match(/generate\s+(?:a|an)\s+([A-Za-z0-9\s'-]{2,36}?)\s+bystander/i);
      if (m) {
        const bName = m[1].trim();
        generators.push({
          id: `custom-bt:${bName.toLowerCase().replace(/\s+/g, '_')}`,
          sourcePowerName: entry.name,
          kind: 'custom_bystander',
          actionKind: /\bpower:/i.test(entry.text)
            ? 'POWER'
            : /\bfree:/i.test(entry.text)
            ? 'FREE'
            : 'TRIGGERED',
          oncePerTurn: /once per turn/i.test(entry.text),
          name: `${bName} (Bystander)`,
          startingClick: 1,
          maxOnMap: /\[max\s*1\]|max\s*1/i.test(entry.text) ? 1 : undefined,
          scoresVP: false,
          summaryEs: `Genera el bystander ${bName} (0 PV al quedar KO).`,
        });
      }
    }
  }

  // 3. Detect KO Inheritance ("INHERITED TECHNIQUE" in Fight for Gotham City, Pass the Mantle, Legacy, etc.)
  for (const entry of allEntries) {
    const lower = entry.text.toLowerCase();
    const isInheritedTechnique = /inherited technique/i.test(entry.text);
    const isKoAttach =
      /when .* is ko'?d.*(attach|can use|inherit|equip|pass)/i.test(lower) ||
      /cuando .* queda ko.*(adjunt|hered|puede usar)/i.test(lower);

    if (isInheritedTechnique || isKoAttach) {
      const kwMatch = entry.text.match(
        /with the\s+([A-Za-z0-9\s'-]+?)\s+keyword/i
      );
      const qualifyingKeyword = kwMatch ? kwMatch[1].trim() : undefined;
      const requiresUnequipped = /unequipped/i.test(lower);

      const techniquePowers = unit.special_powers
        .filter((sp) => (isInheritedTechnique ? /technique/i.test(sp.name_en) : true))
        .map((sp) => ({
          powerName: sp.name_es || sp.name_en,
          description: sp.description_es || sp.description_en,
          slot: sp.slot,
        }));

      const fallbackPowers =
        techniquePowers.length > 0
          ? techniquePowers
          : unit.special_powers.map((sp) => ({
              powerName: sp.name_es || sp.name_en,
              description: sp.description_es || sp.description_en,
              slot: sp.slot,
            }));

      koInheritance = {
        traitName: entry.name,
        qualifyingKeyword,
        requiresUnequipped,
        inheritablePowers:
          fallbackPowers.length > 0
            ? fallbackPowers
            : [
                {
                  powerName: entry.name,
                  description: entry.text,
                },
              ],
        summaryEs: isInheritedTechnique
          ? `Al caer KO, adjuntá su carta a un aliado${
              qualifyingKeyword ? ` con keyword "${qualifyingKeyword}"` : ''
            }${requiresUnequipped ? ' sin equipar' : ''}: hereda sus poderes Technique toda la partida.`
          : `Al caer KO, transfiere habilidades a un aliado sobreviviente${
              qualifyingKeyword ? ` (${qualifyingKeyword})` : ''
            }.`,
      };
      break;
    }
  }

  // 4. Detect KO Counter Triggers & Named Counters (Formidable Resolve, Slash, Vengeance, Rally, etc.)
  for (const entry of allEntries) {
    const tokenMatch = entry.text.match(
      /give\s+[^.,;]+?\s+a\s+([A-Z][A-Za-z0-9\s'-]{2,28}?)\s+(token|marker)/i
    );
    const isFormidableResolve = /formidable resolve/i.test(entry.text);
    const isSlash = /slash\s+marker/i.test(entry.text);
    const isRally = /\brally\b/i.test(entry.text);

    if (isFormidableResolve) {
      namedCounters.add('Formidable Resolve');
      const kwMatch = entry.text.match(/with the\s+([A-Za-z0-9\s'-]+?)\s+keyword/i);
      const preventsFirstKO = /first time .* would be ko/i.test(entry.text);
      const spendForAllStatsPlusOne = /modify .* combat values by \+1/i.test(entry.text);
      koCounterTriggers.push({
        traitName: entry.name,
        counterName: 'Formidable Resolve',
        triggerKeyword: kwMatch ? kwMatch[1].trim() : 'Soldier',
        preventsFirstKO,
        spendForAllStatsPlusOne,
        summaryEs: preventsFirstKO
          ? 'Cuando un aliado Soldier cae KO, gana 1 token Formidable Resolve. La primera vez que fuera a quedar KO, quita sus tokens y sobrevive curando 1 clic por token.'
          : 'Cuando un aliado Soldier cae KO, gana 1 token Formidable Resolve (FREE: quitalo para +1 a todos los valores de combate).',
      });
    } else if (tokenMatch && !/action\s+token/i.test(tokenMatch[0])) {
      const counterName = tokenMatch[1].trim();
      namedCounters.add(counterName);
      if (/when a friendly character .* is ko/i.test(entry.text)) {
        const kwMatch = entry.text.match(/with the\s+([A-Za-z0-9\s'-]+?)\s+keyword/i);
        koCounterTriggers.push({
          traitName: entry.name,
          counterName,
          triggerKeyword: kwMatch ? kwMatch[1].trim() : undefined,
          summaryEs: `Cuando cae KO un aliado${
            kwMatch ? ` (${kwMatch[1].trim()})` : ''
          }, gana 1 token ${counterName}.`,
        });
      }
    }

    if (isSlash) namedCounters.add('Slash');
    if (isRally) namedCounters.add('Rally');
  }

  return {
    sidelineSwap,
    generators,
    koInheritance,
    koCounterTriggers,
    namedCounters: Array.from(namedCounters),
  };
}
