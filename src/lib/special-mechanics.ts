import { MatchStatModifiers, PowerSlot, Unit } from '@/types/heroclix';
import { getReadableSpanishText } from '@/lib/translator';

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
  triggerName?: string;
  appliesToBystanders?: boolean;
  /** True when the KO'd unit/bystander ITSELF grants tokens/modifiers to surviving friendly characters */
  grantsToAlliesOnSelfKO?: boolean;
  preventsFirstKO?: boolean;
  spendForAllStatsPlusOne?: boolean;
  /** Passive stat modifiers granted automatically while the character holds this token */
  passiveStatBonus?: Partial<MatchStatModifiers>;
  /** True when passiveStatBonus multiplies by token count ("for each X token") */
  scalesWithCount?: boolean;
  summaryEs: string;
}

export interface TeamUpMechanic {
  traitName: string;
  descriptionEn: string;
  descriptionEs: string;
  requiredThemeKeywords: string[];
  /** e.g. Robin ffgc502.1: friendly characters with Young Justice/Outsiders gain Teen Titans keyword */
  keywordBridge?: {
    fromKeywords: string[];
    grantsKeyword: string;
  };
  /** e.g. Sgt. Rock mot028.01: friendly characters with Formidable Resolve start the game with 1 token */
  startsWithTokenName?: string;
}

export interface UnitSpecialMechanics {
  sidelineSwap: SidelineSwapMechanic | null;
  generators: GeneratorMechanic[];
  koInheritance: KoInheritanceMechanic | null;
  koCounterTriggers: KoCounterTriggerMechanic[];
  namedCounters: string[];
  teamUp: TeamUpMechanic | null;
}

function parseCounterPassiveStatBonus(
  text: string,
  counterName: string
): { bonus?: Partial<MatchStatModifiers>; scalesWithCount?: boolean } {
  const lower = text.toLowerCase();
  const escaped = counterName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const clauses = text.split(/\/\/|\.|;|\n/);
  const bonus: Partial<MatchStatModifiers> = {};
  let scalesWithCount = false;

  for (const rawClause of clauses) {
    const c = rawClause.trim();
    if (!c) continue;
    // Skip FREE/POWER spend clauses — those are activated, not passive!
    if (/\b(FREE|POWER)\s*:|\bremove\b.*\btoken/i.test(c)) continue;
    const mentionsToken =
      new RegExp(escaped, 'i').test(c) ||
      /\bfor each (?:of its |of those )?(?:[a-z]+\s+)?tokens?\b/i.test(c) ||
      /\bhas (?:a|one or more) (?:[a-z]+\s+)?tokens?\b/i.test(c);
    if (!mentionsToken) continue;

    if (/\bfor each\b|\bper\b/i.test(c)) {
      scalesWithCount = true;
    }

    const allMatch = c.match(/modify\s+(?:[\w'’]+\s+)?(?:all\s+)?combat values\s+(?:by\s+)?([+-]\d+)/i);
    if (allMatch) {
      const d = Number(allMatch[1]);
      if (!Number.isNaN(d) && d !== 0) {
        bonus.speed = (bonus.speed ?? 0) + d;
        bonus.attack = (bonus.attack ?? 0) + d;
        bonus.defense = (bonus.defense ?? 0) + d;
        bonus.damage = (bonus.damage ?? 0) + d;
      }
      continue;
    }

    const slots: Array<[keyof MatchStatModifiers, RegExp]> = [
      ['speed', /modify\s+(?:[^.,;]*?\b)?speed\s+(?:by\s+)?([+-]\d+)|([+-]\d+)\s+(?:to\s+)?speed\b/i],
      ['attack', /modify\s+(?:[^.,;]*?\b)?attack\s+(?:by\s+)?([+-]\d+)|([+-]\d+)\s+(?:to\s+)?attack\b/i],
      ['defense', /modify\s+(?:[^.,;]*?\b)?defense\s+(?:by\s+)?([+-]\d+)|([+-]\d+)\s+(?:to\s+)?defense\b/i],
      ['damage', /modify\s+(?:[^.,;]*?\b)?damage\s+(?:by\s+)?([+-]\d+)|([+-]\d+)\s+(?:to\s+)?damage\b/i],
    ];
    for (const [slot, rx] of slots) {
      const m = c.match(rx);
      if (m) {
        const d = Number(m[1] ?? m[2]);
        if (!Number.isNaN(d) && d !== 0) {
          bonus[slot] = (bonus[slot] ?? 0) + d;
        }
      }
    }
  }

  // Also check "when [this] is KO'd, friendly characters modify ... +1" (bystander death buff!)
  if (Object.keys(bonus).length === 0 && /is ko'?d/i.test(lower)) {
    const deathBuff = text.match(/is ko'?d[^.]*?modify\s+(?:[^.,;]*?\b)?(combat values|speed|attack|defense|damage)\s+(?:by\s+)?([+-]\d+)/i);
    if (deathBuff) {
      const target = deathBuff[1].toLowerCase();
      const d = Number(deathBuff[2]);
      if (!Number.isNaN(d) && d !== 0) {
        if (target === 'combat values') {
          bonus.speed = d;
          bonus.attack = d;
          bonus.defense = d;
          bonus.damage = d;
        } else {
          bonus[target as keyof MatchStatModifiers] = d;
        }
      }
    }
  }

  return Object.keys(bonus).length > 0 ? { bonus, scalesWithCount } : {};
}

export function detectTeamUpMechanic(unit: Unit): TeamUpMechanic | null {
  const tuTrait = (unit.traits ?? []).find((t) =>
    /^team[-\s]?up\b/i.test(t.name_en.trim())
  );
  if (!tuTrait) return null;

  const titleAfterColon = tuTrait.name_en.replace(/^team[-\s]?up\s*:\s*/i, '').trim();
  const descEn = tuTrait.description_en ?? '';
  const descEs = getReadableSpanishText(descEn, tuTrait.description_es, true);

  const reqKeywords = new Set<string>();
  // Match "on a <Keyword> themed team" or "part of a <Keyword> themed team"
  const themeRx =
    /(?:on|part of)\s+a(?:n)?\s+([A-Z][A-Za-z0-9\s'-]{2,40}?)\s+themed\s+team/gi;
  let tm: RegExpExecArray | null;
  while ((tm = themeRx.exec(descEn)) !== null) {
    const kw = tm[1].trim();
    if (!/^listed$/i.test(kw)) reqKeywords.add(kw);
  }
  // If description says "listed themed team", pull keywords from trait title (e.g. "HYDRA, MASTERS OF EVIL" or "ARKHAM ASYLUM OR SUICIDE SQUAD THEMED TEAM")
  if (reqKeywords.size === 0 && /listed\s+themed\s+team/i.test(descEn) && titleAfterColon) {
    const cleanedTitle = titleAfterColon.replace(/\s+themed\s+team$/i, '').trim();
    for (const part of cleanedTitle.split(/,|\bor\b/i)) {
      const k = part.trim();
      if (k.length >= 2) reqKeywords.add(k);
    }
  }

  let keywordBridge: TeamUpMechanic['keywordBridge'];
  const bridgeMatch = descEn.match(
    /when establishing themed teams,\s*friendly characters with the\s+([A-Za-z0-9\s,'-]+?)\s+keywords?\s+gain the\s+([A-Za-z0-9\s'-]+?)\s+keyword/i
  );
  if (bridgeMatch) {
    const fromKeywords = bridgeMatch[1]
      .split(/,|\bor\b|\band\b/i)
      .map((s) => s.trim())
      .filter(Boolean);
    const grantsKeyword = bridgeMatch[2].trim();
    if (fromKeywords.length > 0 && grantsKeyword) {
      keywordBridge = { fromKeywords, grantsKeyword };
      reqKeywords.add(grantsKeyword);
    }
  }

  let startsWithTokenName: string | undefined;
  const startTokMatch = descEn.match(
    /starts?\s+the\s+game\s+with\s+(?:a|an|1)\s+([A-Z][A-Za-z0-9\s'-]{2,32}?)\s+token/i
  );
  if (startTokMatch) {
    startsWithTokenName = startTokMatch[1].trim();
  }

  return {
    traitName: tuTrait.name_es || tuTrait.name_en,
    descriptionEn: descEn,
    descriptionEs: descEs,
    requiredThemeKeywords: Array.from(reqKeywords),
    keywordBridge,
    startsWithTokenName,
  };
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

  // 4. Detect KO Counter Triggers & Named Counters (Formidable Resolve, Bystander KO tokens, Vengeance, Slash, Rally, etc.)
  const seenTriggers = new Set<string>();
  for (const entry of allEntries) {
    const tokenMatch = entry.text.match(
      /(?:give|place|put|add|gains?|receives?)\s+(?:[^.,;]{0,50}?\s+)?(?:a|an|1)\s+([A-Z][A-Za-z0-9\s'-]{2,28}?)\s+(token|marker)/i
    );
    const isFormidableResolve = /formidable resolve/i.test(entry.text);
    const isSlash = /slash\s+marker/i.test(entry.text);
    const isRally = /\brally\b/i.test(entry.text);

    if (isFormidableResolve) {
      namedCounters.add('Formidable Resolve');
      if (/is\s+ko'?d|ko'?d/i.test(entry.text)) {
        const kwMatch = entry.text.match(/with the\s+([A-Za-z0-9\s'-]+?)\s+keyword/i);
        const preventsFirstKO = /first time .* would be ko/i.test(entry.text);
        const spendForAllStatsPlusOne = /modify .* combat values by \+1/i.test(entry.text);
        const trigKey = 'fr:formidable_resolve';
        if (!seenTriggers.has(trigKey)) {
          seenTriggers.add(trigKey);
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
        }
      }
    } else if (tokenMatch && !/action\s+token/i.test(tokenMatch[0])) {
      const counterName = tokenMatch[1].trim();
      namedCounters.add(counterName);

      const isFriendlyKoTrigger =
        /when\s+(?:a|an|another|one or more|any)?\s*(?:adjacent\s+)?friendly\s+(?:character|bystander|character or bystander|[A-Za-z0-9\s'-]{2,32}?)\s+(?:with [^.,;]+?\s+)?is\s+ko'?d/i.test(
          entry.text
        ) ||
        /when\s+(?:a|an|another)?\s*(?:friendly\s+)?bystander[^.,;]*?is\s+ko'?d/i.test(entry.text);

      const unitNameEsc = unit.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const isSelfKoGrantsAllies =
        (new RegExp(`when\\s+(?:this\\s+(?:character|bystander)|${unitNameEsc})\\s+is\\s+ko'?d`, 'i').test(
          entry.text
        ) ||
          /when\s+ko'?d,\s*give\s+friendly/i.test(entry.text)) &&
        /friendly|allied|adjacent/i.test(entry.text);

      if (isFriendlyKoTrigger || isSelfKoGrantsAllies) {
        const kwMatch = entry.text.match(/with the\s+([A-Za-z0-9\s'-]+?)\s+keyword/i);
        const appliesToBystanders = /\bbystander/i.test(entry.text);
        const passive = parseCounterPassiveStatBonus(entry.text, counterName);
        const spendForAllStatsPlusOne =
          /\b(?:FREE|POWER)\s*:[^.]*remove[^.]*token[^.]*modify[^.]*combat values/i.test(entry.text);
        const trigKey = `${counterName.toLowerCase()}:${isSelfKoGrantsAllies ? 'self' : 'ally'}`;
        if (!seenTriggers.has(trigKey)) {
          seenTriggers.add(trigKey);
          koCounterTriggers.push({
            traitName: entry.name,
            counterName,
            triggerKeyword: kwMatch ? kwMatch[1].trim() : undefined,
            appliesToBystanders,
            grantsToAlliesOnSelfKO: isSelfKoGrantsAllies || undefined,
            passiveStatBonus: passive.bonus,
            scalesWithCount: passive.scalesWithCount,
            spendForAllStatsPlusOne,
            summaryEs: isSelfKoGrantsAllies
              ? `Cuando ${unit.name} cae KO, otorga 1 token ${counterName} a los aliados sobrevivientes.`
              : `Cuando cae KO un ${appliesToBystanders ? 'bystander/aliado' : 'aliado'}${
                  kwMatch ? ` (${kwMatch[1].trim()})` : ''
                }, gana 1 token ${counterName}.`,
          });
        }
      }
    } else if (
      unit.unit_type === 'bystander' &&
      /when\s+[^.,;]*?is\s+ko'?d/i.test(entry.text) &&
      /modify\s+(?:[^.,;]*?\b)?(combat values|speed|attack|defense|damage)\s+(?:by\s+)?[+-]\d+/i.test(
        entry.text
      )
    ) {
      // Bystander whose KO directly grants a passive buff token to friendly characters!
      const counterName = entry.name || `${unit.name} KO`;
      const passive = parseCounterPassiveStatBonus(entry.text, counterName);
      if (passive.bonus) {
        namedCounters.add(counterName);
        koCounterTriggers.push({
          traitName: entry.name,
          counterName,
          grantsToAlliesOnSelfKO: true,
          passiveStatBonus: passive.bonus,
          scalesWithCount: false,
          summaryEs: `Al caer KO ${unit.name}, otorga modificador pasivo a aliados.`,
        });
      }
    }

    if (isSlash) namedCounters.add('Slash');
    if (isRally) namedCounters.add('Rally');
  }

  const teamUp = detectTeamUpMechanic(unit);

  return {
    sidelineSwap,
    generators,
    koInheritance,
    koCounterTriggers,
    namedCounters: Array.from(namedCounters),
    teamUp,
  };
}
