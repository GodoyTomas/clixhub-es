'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Camera,
  Copy,
  Cpu,
  Download,
  Edit3,
  Eye,
  Loader2,
  Plus,
  Save,
  Search,
  Sparkles,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import { PAC_POWERS, POWER_COLOR_STYLES, SLOT_LABELS_ES } from '@/data/pac-powers';
import { TEAM_ABILITIES } from '@/data/rules-data';
import { useApp } from '@/context/AppContext';
import { clientFetchUnitDetail, clientSearchGlobalUnits } from '@/lib/catalog-client';
import { buildFigureFallbackDataUri } from '@/lib/hcunits-normalize';
import {
  BaseSize,
  CombatStatCell,
  DialClick,
  PowerSlot,
  Unit,
  UnitRarity,
  UnitSpecialPower,
  UnitTrait,
  Universe,
} from '@/types/heroclix';
import { InteractiveDial } from './InteractiveDial';

const SLOTS: PowerSlot[] = ['speed', 'attack', 'defense', 'damage'];

function makeDefaultClick(clickNum: number): DialClick {
  return {
    click: clickNum,
    starting_line: clickNum === 1 ? 'green' : undefined,
    is_stop_click: false,
    speed: { value: Math.max(5, 10 - Math.floor((clickNum - 1) / 2)), color: 'none' },
    attack: { value: Math.max(8, 11 - Math.floor((clickNum - 1) / 2)), color: 'none' },
    defense: { value: Math.max(15, 18 - Math.floor((clickNum - 1) / 2)), color: 'none' },
    damage: { value: Math.max(1, 3 - Math.floor((clickNum - 1) / 3)), color: 'none' },
  };
}

function createTemplateUnit(template: 'brawler' | 'sniper' | 'leader' | 'boss'): Unit {
  const id = `custom-${Date.now()}`;
  const code = `EMU-${String(Math.floor(Math.random() * 900) + 100)}`;

  if (template === 'sniper') {
    return {
      id,
      unit_code: code,
      expansion_id: 'custom',
      expansion_code: 'EMU',
      expansion_name: 'Figuras Emuladas (Custom)',
      collector_number: code.slice(4),
      name: 'Tirador Táctico',
      real_name: 'Agente Emulado',
      universe: 'Marvel',
      rarity: 'Rare',
      point_values: [75, 45],
      starting_lines: [1, 4],
      range: 7,
      targets: 2,
      base_size: 'single',
      combat_symbols: { speed: 'boot', attack: 'sharpshooter', defense: 'shield', damage: 'starburst' },
      keywords: ['Avengers', 'S.H.I.E.L.D.', 'Spy'],
      team_abilities: ['avengers'],
      traits: [
        {
          id: `${id}-t1`,
          name_en: 'TACTICAL SIGHT',
          name_es: 'MIRA TÁCTICA',
          description_en: 'Stealth. Improved Targeting: Hindering.',
          description_es: 'Sigilo (Stealth). Puntería Mejorada: ignora terreno difícil.',
          icon: 'star',
        },
      ],
      special_powers: [],
      dial: [
        {
          click: 1,
          starting_line: 'green',
          speed: { value: 8, color: 'orange', power_id: 'running_shot' },
          attack: { value: 11, color: 'lightblue', power_id: 'penetrating_psychic_blast' },
          defense: { value: 17, color: 'lightgreen', power_id: 'energy_shield_deflection' },
          damage: { value: 3, color: 'lightblue', power_id: 'ranged_combat_expert' },
        },
        {
          click: 2,
          speed: { value: 8, color: 'orange', power_id: 'running_shot' },
          attack: { value: 10, color: 'pink', power_id: 'precision_strike' },
          defense: { value: 17, color: 'lightgreen', power_id: 'energy_shield_deflection' },
          damage: { value: 3, color: 'lightblue', power_id: 'ranged_combat_expert' },
        },
        {
          click: 3,
          speed: { value: 7, color: 'pink', power_id: 'sidestep' },
          attack: { value: 10, color: 'pink', power_id: 'precision_strike' },
          defense: { value: 16, color: 'yellow', power_id: 'super_senses' },
          damage: { value: 2, color: 'red', power_id: 'perplex' },
        },
        {
          click: 4,
          starting_line: 'green',
          speed: { value: 7, color: 'pink', power_id: 'sidestep' },
          attack: { value: 10, color: 'none' },
          defense: { value: 16, color: 'yellow', power_id: 'super_senses' },
          damage: { value: 2, color: 'black', power_id: 'outwit' },
        },
        {
          click: 5,
          speed: { value: 6, color: 'none' },
          attack: { value: 9, color: 'none' },
          defense: { value: 15, color: 'orange', power_id: 'toughness' },
          damage: { value: 2, color: 'black', power_id: 'outwit' },
        },
      ],
      formats: ['Modern', 'Silver', 'Golden', 'Pulp'],
      image_url: buildFigureFallbackDataUri('Tirador Táctico', code),
      is_custom: true,
      updated_at: new Date().toISOString().slice(0, 10),
    };
  }

  if (template === 'leader') {
    return {
      id,
      unit_code: code,
      expansion_id: 'custom',
      expansion_code: 'EMU',
      expansion_name: 'Figuras Emuladas (Custom)',
      collector_number: code.slice(4),
      name: 'Comandante Estratega',
      real_name: 'Líder de Escuadra',
      universe: 'DC',
      rarity: 'Super Rare',
      point_values: [60],
      starting_lines: [1],
      range: 5,
      targets: 1,
      base_size: 'single',
      combat_symbols: { speed: 'boot', attack: 'fist', defense: 'indomitable', damage: 'starburst' },
      keywords: ['Justice League', 'Soldier', 'Detective'],
      team_abilities: ['justice-league'],
      traits: [],
      special_powers: [],
      dial: [
        {
          click: 1,
          starting_line: 'green',
          speed: { value: 8, color: 'pink', power_id: 'sidestep' },
          attack: { value: 10, color: 'yellow', power_id: 'incapacitate' },
          defense: { value: 18, color: 'pink', power_id: 'defend' },
          damage: { value: 2, color: 'darkgreen', power_id: 'leadership' },
        },
        {
          click: 2,
          speed: { value: 7, color: 'pink', power_id: 'sidestep' },
          attack: { value: 10, color: 'none' },
          defense: { value: 17, color: 'brown', power_id: 'willpower' },
          damage: { value: 2, color: 'darkgreen', power_id: 'leadership' },
        },
        {
          click: 3,
          speed: { value: 7, color: 'none' },
          attack: { value: 9, color: 'none' },
          defense: { value: 17, color: 'brown', power_id: 'willpower' },
          damage: { value: 2, color: 'red', power_id: 'perplex' },
        },
        {
          click: 4,
          speed: { value: 6, color: 'none' },
          attack: { value: 9, color: 'none' },
          defense: { value: 16, color: 'orange', power_id: 'toughness' },
          damage: { value: 2, color: 'gray', power_id: 'probability_control' },
        },
      ],
      formats: ['Modern', 'Silver', 'Golden', 'Pulp'],
      image_url: buildFigureFallbackDataUri('Comandante Estratega', code),
      is_custom: true,
      updated_at: new Date().toISOString().slice(0, 10),
    };
  }

  if (template === 'boss') {
    const stopSpId = `${id}-sp-stop`;
    return {
      id,
      unit_code: code,
      expansion_id: 'custom',
      expansion_code: 'EMU',
      expansion_name: 'Figuras Emuladas (Custom)',
      collector_number: code.slice(4),
      name: 'Titán Imparable',
      real_name: 'Jefe Colosal',
      universe: 'Marvel',
      rarity: 'Chase',
      point_values: [150, 100],
      starting_lines: [1, 4],
      range: 6,
      targets: 2,
      base_size: '2x2',
      combat_symbols: { speed: 'wing', attack: 'fist', defense: 'colossal', damage: 'colossal' },
      keywords: ['Cosmic', 'Ruler', 'Deity'],
      team_abilities: ['power-cosmic'],
      traits: [],
      special_powers: [
        {
          id: stopSpId,
          slot: 'defense',
          name_en: 'UNBREAKABLE WILL',
          name_es: 'VOLUNTAD INQUEBRANTABLE',
          description_en: 'STOP. Invincible, Regeneration. When this click is revealed, heal 1 click after resolutions.',
          description_es: 'STOP. Invencible y Regeneración. Al revelarse este clic, detiene el daño.',
        },
      ],
      dial: [
        {
          click: 1,
          starting_line: 'green',
          speed: { value: 10, color: 'lightblue', power_id: 'hypersonic_speed' },
          attack: { value: 12, color: 'darkblue', power_id: 'super_strength' },
          defense: { value: 19, color: 'gray', power_id: 'invincible' },
          damage: { value: 4, color: 'darkgreen', power_id: 'leadership' },
        },
        {
          click: 2,
          speed: { value: 10, color: 'darkgreen', power_id: 'charge' },
          attack: { value: 11, color: 'darkblue', power_id: 'super_strength' },
          defense: { value: 18, color: 'purple', power_id: 'impervious' },
          damage: { value: 4, color: 'brown', power_id: 'exploit_weakness' },
        },
        {
          click: 3,
          speed: { value: 9, color: 'darkgreen', power_id: 'charge' },
          attack: { value: 11, color: 'darkgreen', power_id: 'quake' },
          defense: { value: 18, color: 'darkblue', power_id: 'invulnerability' },
          damage: { value: 3, color: 'black', power_id: 'outwit' },
        },
        {
          click: 4,
          starting_line: 'orange',
          is_stop_click: true,
          speed: { value: 8, color: 'red', power_id: 'flurry' },
          attack: { value: 11, color: 'brown', power_id: 'steal_energy' },
          defense: { value: 18, color: 'white', special_power_id: stopSpId },
          damage: { value: 3, color: 'gray', power_id: 'probability_control' },
        },
        {
          click: 5,
          speed: { value: 8, color: 'darkgreen', power_id: 'charge' },
          attack: { value: 10, color: 'red', power_id: 'blades_claws_fangs' },
          defense: { value: 17, color: 'black', power_id: 'regeneration' },
          damage: { value: 3, color: 'purple', power_id: 'close_combat_expert' },
        },
        {
          click: 6,
          speed: { value: 7, color: 'pink', power_id: 'sidestep' },
          attack: { value: 10, color: 'red', power_id: 'blades_claws_fangs' },
          defense: { value: 17, color: 'orange', power_id: 'toughness' },
          damage: { value: 2, color: 'purple', power_id: 'close_combat_expert' },
        },
      ],
      formats: ['Modern', 'Silver', 'Golden'],
      image_url: buildFigureFallbackDataUri('Titán Imparable', code),
      is_custom: true,
      updated_at: new Date().toISOString().slice(0, 10),
    };
  }

  // Default: Brawler 75 pts
  return {
    id,
    unit_code: code,
    expansion_id: 'custom',
    expansion_code: 'EMU',
    expansion_name: 'Figuras Emuladas (Custom)',
    collector_number: code.slice(4),
    name: 'Luchador Emulado',
    real_name: 'Héroe Personalizado',
    universe: 'Marvel',
    rarity: 'Uncommon',
    point_values: [75],
    starting_lines: [1],
    range: 0,
    targets: 1,
    base_size: 'single',
    combat_symbols: { speed: 'boot', attack: 'fist', defense: 'indomitable', damage: 'starburst' },
    keywords: ['Avengers', 'Martial Artist', 'Warrior'],
    team_abilities: ['avengers'],
    traits: [],
    special_powers: [],
    dial: [
      {
        click: 1,
        starting_line: 'green',
        speed: { value: 9, color: 'darkgreen', power_id: 'charge' },
        attack: { value: 11, color: 'red', power_id: 'blades_claws_fangs' },
        defense: { value: 18, color: 'darkblue', power_id: 'invulnerability' },
        damage: { value: 3, color: 'purple', power_id: 'close_combat_expert' },
      },
      {
        click: 2,
        speed: { value: 8, color: 'darkgreen', power_id: 'charge' },
        attack: { value: 11, color: 'red', power_id: 'blades_claws_fangs' },
        defense: { value: 17, color: 'orange', power_id: 'toughness' },
        damage: { value: 3, color: 'brown', power_id: 'exploit_weakness' },
      },
      {
        click: 3,
        speed: { value: 8, color: 'red', power_id: 'flurry' },
        attack: { value: 10, color: 'brown', power_id: 'steal_energy' },
        defense: { value: 17, color: 'lightgreen', power_id: 'combat_reflexes' },
        damage: { value: 2, color: 'none' },
      },
      {
        click: 4,
        speed: { value: 7, color: 'pink', power_id: 'sidestep' },
        attack: { value: 10, color: 'none' },
        defense: { value: 16, color: 'brown', power_id: 'willpower' },
        damage: { value: 2, color: 'none' },
      },
      {
        click: 5,
        speed: { value: 6, color: 'none' },
        attack: { value: 9, color: 'none' },
        defense: { value: 16, color: 'black', power_id: 'regeneration' },
        damage: { value: 2, color: 'none' },
      },
    ],
    formats: ['Modern', 'Silver', 'Golden', 'Pulp'],
    image_url: buildFigureFallbackDataUri('Luchador Emulado', code),
    is_custom: true,
    updated_at: new Date().toISOString().slice(0, 10),
  };
}

export function FigureEmulator() {
  const {
    customUnits,
    saveCustomUnit,
    deleteCustomUnit,
    teams,
    activeTeamId,
    addUnitToTeam,
    showToast,
  } = useApp();

  const [draft, setDraft] = useState<Unit>(() => createTemplateUnit('brawler'));
  const [keywordsText, setKeywordsText] = useState<string>(draft.keywords.join(', '));
  const [cloneQuery, setCloneQuery] = useState('');
  const [cloneResults, setCloneResults] = useState<Unit[]>([]);
  const [cloning, setCloning] = useState(false);

  const pacBySlot = useMemo(() => {
    return {
      speed: PAC_POWERS.filter((p) => p.slot === 'speed'),
      attack: PAC_POWERS.filter((p) => p.slot === 'attack'),
      defense: PAC_POWERS.filter((p) => p.slot === 'defense'),
      damage: PAC_POWERS.filter((p) => p.slot === 'damage'),
    };
  }, []);

  const loadIntoEditor = (unit: Unit, asCopy = false) => {
    const copyId = asCopy ? `custom-${Date.now()}` : unit.id;
    const copyCode = asCopy ? `EMU-${String(Math.floor(Math.random() * 900) + 100)}` : unit.unit_code;
    const next: Unit = {
      ...unit,
      id: copyId,
      unit_code: copyCode,
      name: asCopy ? `${unit.name} (Emulada)` : unit.name,
      expansion_id: 'custom',
      expansion_code: 'EMU',
      expansion_name: 'Figuras Emuladas (Custom)',
      dial: unit.dial.length > 0 ? unit.dial.map((c) => ({ ...c })) : [makeDefaultClick(1)],
      traits: unit.traits.map((t) => ({ ...t })),
      special_powers: unit.special_powers.map((s) => ({ ...s })),
      is_custom: true,
    };
    setDraft(next);
    setKeywordsText(next.keywords.join(', '));
  };

  const handleSearchClone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cloneQuery.trim().length < 2) return;
    setCloning(true);
    try {
      const res = await clientSearchGlobalUnits({ q: cloneQuery.trim() });
      setCloneResults(res.units.slice(0, 8));
    } finally {
      setCloning(false);
    }
  };

  const handleCloneUnit = async (unitId: string) => {
    setCloning(true);
    try {
      const detail = await clientFetchUnitDetail(unitId);
      if (detail) {
        loadIntoEditor(detail, true);
        setCloneResults([]);
        setCloneQuery('');
        showToast(`Dial de "${detail.name}" clonado en el emulador`);
      }
    } finally {
      setCloning(false);
    }
  };

  const updateClickCell = (
    clickIdx: number,
    slot: PowerSlot,
    patch: Partial<CombatStatCell>
  ) => {
    setDraft((prev) => ({
      ...prev,
      dial: prev.dial.map((c, idx) =>
        idx === clickIdx ? { ...c, [slot]: { ...c[slot], ...patch } } : c
      ),
    }));
  };

  const handlePowerSelect = (clickIdx: number, slot: PowerSlot, value: string) => {
    if (value === 'none') {
      updateClickCell(clickIdx, slot, {
        color: 'none',
        power_id: undefined,
        special_power_id: undefined,
      });
      return;
    }
    if (value.startsWith('special:')) {
      const spId = value.slice('special:'.length);
      updateClickCell(clickIdx, slot, {
        color: 'white',
        power_id: undefined,
        special_power_id: spId || undefined,
      });
      return;
    }
    const pac = pacBySlot[slot].find((p) => p.id === value);
    if (pac) {
      updateClickCell(clickIdx, slot, {
        color: pac.color,
        power_id: pac.id,
        special_power_id: undefined,
      });
    }
  };

  const addDialClick = () => {
    if (draft.dial.length >= 18) return;
    setDraft((prev) => ({
      ...prev,
      dial: [...prev.dial, makeDefaultClick(prev.dial.length + 1)],
    }));
  };

  const removeLastDialClick = () => {
    if (draft.dial.length <= 1) return;
    setDraft((prev) => {
      const nextDial = prev.dial.slice(0, -1);
      const maxC = nextDial.length;
      return {
        ...prev,
        dial: nextDial,
        starting_lines: prev.starting_lines.map((s) => Math.min(s, maxC)),
      };
    });
  };

  const toggleStopClick = (clickIdx: number) => {
    setDraft((prev) => ({
      ...prev,
      dial: prev.dial.map((c, idx) =>
        idx === clickIdx ? { ...c, is_stop_click: !c.is_stop_click } : c
      ),
    }));
  };

  const addPointLine = () => {
    setDraft((prev) => ({
      ...prev,
      point_values: [...prev.point_values, 50],
      starting_lines: [...prev.starting_lines, Math.min(prev.dial.length, 1)],
    }));
  };

  const updatePointLine = (idx: number, pts: number, startClick: number) => {
    setDraft((prev) => ({
      ...prev,
      point_values: prev.point_values.map((v, i) => (i === idx ? Math.max(5, pts) : v)),
      starting_lines: prev.starting_lines.map((v, i) =>
        i === idx ? Math.max(1, Math.min(prev.dial.length, startClick)) : v
      ),
    }));
  };

  const removePointLine = (idx: number) => {
    if (draft.point_values.length <= 1) return;
    setDraft((prev) => ({
      ...prev,
      point_values: prev.point_values.filter((_, i) => i !== idx),
      starting_lines: prev.starting_lines.filter((_, i) => i !== idx),
    }));
  };

  const addTrait = () => {
    const newTrait: UnitTrait = {
      id: `${draft.id}-trait-${Date.now()}`,
      name_en: 'NUEVO TRAIT',
      name_es: 'NUEVO TRAIT',
      description_en: '',
      description_es: 'Describe el efecto permanente de este rasgo.',
      icon: 'star',
    };
    setDraft((prev) => ({ ...prev, traits: [...prev.traits, newTrait] }));
  };

  const addSpecialPower = () => {
    const newSp: UnitSpecialPower = {
      id: `${draft.id}-sp-${Date.now()}`,
      slot: 'defense',
      name_en: 'PODER ESPECIAL',
      name_es: 'PODER ESPECIAL',
      description_en: '',
      description_es: 'Describe el efecto de esta casilla blanca.',
    };
    setDraft((prev) => ({ ...prev, special_powers: [...prev.special_powers, newSp] }));
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const MAX = 480;
        let { width, height } = img;
        if (width > MAX || height > MAX) {
          const r = Math.min(MAX / width, MAX / height);
          width = Math.max(1, Math.round(width * r));
          height = Math.max(1, Math.round(height * r));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/webp', 0.8);
        setDraft((prev) => ({ ...prev, image_url: dataUrl }));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = () => {
    const cleanName = draft.name.trim() || 'Figura Emulada';
    const cleanCode = draft.unit_code.trim() || `EMU-${Date.now().toString().slice(-3)}`;
    const parsedKeywords = keywordsText
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);

    const powersSummary = Array.from(
      new Set(
        draft.dial.flatMap((c) =>
          [c.speed.power_id, c.attack.power_id, c.defense.power_id, c.damage.power_id].filter(
            (id): id is string => Boolean(id)
          )
        )
      )
    );

    const finalUnit: Unit = {
      ...draft,
      name: cleanName,
      unit_code: cleanCode,
      keywords: parsedKeywords.length > 0 ? parsedKeywords : ['Custom'],
      dial_length: draft.dial.length,
      powers_summary: powersSummary,
      image_url:
        draft.image_url && !draft.image_url.startsWith('data:image/svg+xml')
          ? draft.image_url
          : buildFigureFallbackDataUri(cleanName, cleanCode),
      is_custom: true,
    };

    saveCustomUnit(finalUnit);
    setDraft(finalUnit);
  };

  const targetTeamId = activeTeamId ?? teams[0]?.id;

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-2xl bg-gradient-to-br from-surface-900 via-surface-900 to-purple-950/40 border border-purple-500/30 p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-purple-300">
              <Cpu className="w-3.5 h-3.5" /> Emulador de Figuras · 100% Jugables en toda la App
            </span>
            <h1 className="text-2xl sm:text-3xl font-black text-white">
              Creador y Emulador de Miniaturas HeroClix
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 max-w-2xl">
              Creá tus propias figuras, proxies o cloná cualquier figura del catálogo para editar su
              dial clic por clic. Las figuras emuladas se pueden usar en Equipos, Comparador y
              Partidas en Vivo.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['brawler', 'Luchador (75)'],
                ['sniper', 'Tirador (75/45)'],
                ['leader', 'Líder (60)'],
                ['boss', 'Jefe STOP (150)'],
              ] as const
            ).map(([tpl, label]) => (
              <button
                key={tpl}
                type="button"
                onClick={() => {
                  const u = createTemplateUnit(tpl);
                  setDraft(u);
                  setKeywordsText(u.keywords.join(', '));
                }}
                className="px-3 py-1.5 rounded-xl bg-surface-950 hover:bg-surface-800 border border-surface-700 text-xs font-bold text-slate-200 transition"
              >
                + {label}
              </button>
            ))}
          </div>
        </div>

        {/* Clone from Real Catalog */}
        <form onSubmit={handleSearchClone} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={cloneQuery}
              onChange={(e) => setCloneQuery(e.target.value)}
              placeholder="Clonar una figura real del catálogo para editarla (ej. Spider-Man, Batman, Thanos)..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-surface-950 border border-surface-700 text-xs text-white focus:outline-none focus:border-purple-400"
            />
          </div>
          <button
            type="submit"
            disabled={cloning || cloneQuery.trim().length < 2}
            className="px-4 py-2.5 rounded-xl bg-purple-500/20 hover:bg-purple-500/35 disabled:opacity-40 border border-purple-400/50 text-purple-200 text-xs font-bold flex items-center justify-center gap-1.5"
          >
            {cloning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            Buscar y Clonar
          </button>
        </form>

        {cloneResults.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {cloneResults.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => handleCloneUnit(u.id)}
                className="p-2.5 rounded-xl bg-surface-950 hover:border-purple-400 border border-surface-700 text-left flex items-center justify-between gap-2 transition"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">{u.name}</p>
                  <p className="text-[10px] text-slate-400 truncate">
                    {u.unit_code} · {u.point_values.join('/')} pts
                  </p>
                </div>
                <span className="text-[10px] font-black text-purple-300 shrink-0">Clonar</span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Saved Emulated Figures Library */}
      {customUnits.length > 0 && (
        <section className="rounded-2xl bg-surface-900 border border-surface-700/80 p-4 space-y-3">
          <h2 className="text-xs font-black uppercase tracking-wider text-purple-300">
            Mis Figuras Emuladas ({customUnits.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {customUnits.map((u) => (
              <div
                key={u.id}
                className="p-3 rounded-xl bg-surface-950 border border-surface-800 flex items-center gap-3"
              >
                <img
                  src={u.image_url}
                  alt={u.name}
                  className="w-12 h-12 rounded-lg object-contain bg-surface-900 border border-surface-700 shrink-0 p-0.5"
                />
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-sm text-white truncate">{u.name}</p>
                  <p className="text-[11px] text-slate-400 font-mono truncate">
                    {u.unit_code} · {u.point_values.join('/')} pts · {u.dial.length} clics
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => loadIntoEditor(u, false)}
                    className="p-1.5 rounded-lg bg-surface-800 hover:bg-purple-600/30 text-slate-200"
                    title="Editar"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => loadIntoEditor(u, true)}
                    className="p-1.5 rounded-lg bg-surface-800 hover:bg-sky-600/30 text-slate-200"
                    title="Duplicar"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <Link
                    href={`/unit?id=${encodeURIComponent(u.id)}`}
                    className="p-1.5 rounded-lg bg-surface-800 hover:bg-sky-600/30 text-sky-300"
                    title="Ver Ficha"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </Link>
                  {targetTeamId && (
                    <button
                      type="button"
                      onClick={() => addUnitToTeam(targetTeamId, u, 0)}
                      className="p-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300"
                      title="Agregar al equipo activo"
                    >
                      <Users className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteCustomUnit(u.id)}
                    className="p-1.5 rounded-lg bg-surface-800 hover:bg-rose-950 text-slate-400 hover:text-rose-400"
                    title="Eliminar"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Editor + Live Preview Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: General Identity + Traits/Specials */}
        <section className="lg:col-span-5 bg-surface-900 border border-surface-700/80 rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black uppercase tracking-wider text-sky-400">
              1. Datos de la Figura
            </h2>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-lg shadow-emerald-500/20"
            >
              <Save className="w-4 h-4" /> Guardar Figura
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="col-span-2">
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                Nombre de la figura
              </label>
              <input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
                className="w-full bg-surface-950 border border-surface-700 rounded-lg px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                Código
              </label>
              <input
                type="text"
                value={draft.unit_code}
                onChange={(e) => setDraft((p) => ({ ...p, unit_code: e.target.value }))}
                className="w-full bg-surface-950 border border-surface-700 rounded-lg px-2.5 py-2 text-xs text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                Universo
              </label>
              <select
                value={draft.universe}
                onChange={(e) => setDraft((p) => ({ ...p, universe: e.target.value as Universe }))}
                className="w-full bg-surface-950 border border-surface-700 rounded-lg px-2.5 py-2 text-xs text-white"
              >
                <option value="Marvel">Marvel</option>
                <option value="DC">DC</option>
                <option value="Indy">Indy</option>
                <option value="Other">Otro</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                Rareza
              </label>
              <select
                value={draft.rarity}
                onChange={(e) => setDraft((p) => ({ ...p, rarity: e.target.value as UnitRarity }))}
                className="w-full bg-surface-950 border border-surface-700 rounded-lg px-2.5 py-2 text-xs text-white"
              >
                {(['Common', 'Uncommon', 'Rare', 'Super Rare', 'Chase', 'Prime', 'LE', 'Legacy'] as UnitRarity[]).map(
                  (r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                Base
              </label>
              <select
                value={draft.base_size}
                onChange={(e) => setDraft((p) => ({ ...p, base_size: e.target.value as BaseSize }))}
                className="w-full bg-surface-950 border border-surface-700 rounded-lg px-2.5 py-2 text-xs text-white"
              >
                <option value="single">Simple (1x1)</option>
                <option value="peanut">Peanut (1x2)</option>
                <option value="2x2">Gigante (2x2)</option>
                <option value="3x3">Colosal (3x3)</option>
                <option value="colossal">Mega Colosal</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                Rango (0 = Cuerpo a cuerpo)
              </label>
              <input
                type="number"
                min={0}
                max={12}
                value={draft.range}
                onChange={(e) => setDraft((p) => ({ ...p, range: Math.max(0, Number(e.target.value) || 0) }))}
                className="w-full bg-surface-950 border border-surface-700 rounded-lg px-2.5 py-2 text-xs text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                Objetivos (⚡)
              </label>
              <input
                type="number"
                min={1}
                max={4}
                value={draft.targets}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    targets: Math.max(1, Math.min(4, Number(e.target.value) || 1)),
                  }))
                }
                className="w-full bg-surface-950 border border-surface-700 rounded-lg px-2.5 py-2 text-xs text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                Movimiento
              </label>
              <select
                value={draft.combat_symbols.speed}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    combat_symbols: {
                      ...p.combat_symbols,
                      speed: e.target.value as Unit['combat_symbols']['speed'],
                    },
                  }))
                }
                className="w-full bg-surface-950 border border-surface-700 rounded-lg px-2.5 py-2 text-xs text-white"
              >
                <option value="boot">Bota (Normal)</option>
                <option value="wing">Alas (Vuelo)</option>
                <option value="dolphin">Delfín (Agua)</option>
                <option value="transporter">Transporter</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                Imagen / Foto
              </label>
              <label className="cursor-pointer w-full py-2 px-2.5 rounded-lg bg-surface-800 hover:bg-surface-700 border border-surface-700 text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5">
                <Camera className="w-3.5 h-3.5" /> Subir foto
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
              </label>
            </div>

            <div className="col-span-2">
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                Keywords (separadas por coma)
              </label>
              <input
                type="text"
                value={keywordsText}
                onChange={(e) => setKeywordsText(e.target.value)}
                placeholder="Avengers, Soldier, Martial Artist"
                className="w-full bg-surface-950 border border-surface-700 rounded-lg px-3 py-2 text-xs text-white"
              />
            </div>
          </div>

          {/* Starting Lines / Point Values */}
          <div className="pt-3 border-t border-surface-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-emerald-400">
                Líneas de Puntos (Starting Lines)
              </span>
              <button
                type="button"
                onClick={addPointLine}
                className="text-[11px] font-bold text-sky-400 hover:underline flex items-center gap-1"
              >
                <Plus className="w-3 h-3" /> Agregar línea
              </button>
            </div>
            <div className="space-y-1.5">
              {draft.point_values.map((pts, idx) => (
                <div key={idx} className="flex items-center gap-2 text-xs">
                  <span className="text-slate-400">Puntos:</span>
                  <input
                    type="number"
                    min={5}
                    step={5}
                    value={pts}
                    onChange={(e) =>
                      updatePointLine(idx, Number(e.target.value) || 50, draft.starting_lines[idx] ?? 1)
                    }
                    className="w-20 bg-surface-950 border border-surface-700 rounded-lg px-2 py-1 text-white font-mono"
                  />
                  <span className="text-slate-400">Clic inicial:</span>
                  <input
                    type="number"
                    min={1}
                    max={draft.dial.length}
                    value={draft.starting_lines[idx] ?? 1}
                    onChange={(e) =>
                      updatePointLine(idx, pts, Number(e.target.value) || 1)
                    }
                    className="w-16 bg-surface-950 border border-surface-700 rounded-lg px-2 py-1 text-white font-mono"
                  />
                  {draft.point_values.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removePointLine(idx)}
                      className="text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Team Abilities */}
          <div className="pt-3 border-t border-surface-800 space-y-2">
            <span className="text-xs font-bold uppercase text-indigo-400">Team Abilities</span>
            <div className="flex flex-wrap gap-1.5">
              {TEAM_ABILITIES.slice(0, 12).map((ta) => {
                const active = draft.team_abilities.includes(ta.id);
                return (
                  <button
                    key={ta.id}
                    type="button"
                    onClick={() =>
                      setDraft((p) => ({
                        ...p,
                        team_abilities: active
                          ? p.team_abilities.filter((id) => id !== ta.id)
                          : [...p.team_abilities, ta.id],
                      }))
                    }
                    className={`px-2 py-1 rounded-lg border text-[11px] font-bold transition ${
                      active
                        ? 'bg-indigo-500/25 border-indigo-400 text-indigo-200'
                        : 'bg-surface-950 border-surface-700 text-slate-400 hover:text-white'
                    }`}
                  >
                    {ta.name_es}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Traits */}
          <div className="pt-3 border-t border-surface-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-amber-400 flex items-center gap-1">
                <Star className="w-3.5 h-3.5" /> Traits ({draft.traits.length})
              </span>
              <button
                type="button"
                onClick={addTrait}
                className="text-[11px] font-bold text-sky-400 hover:underline flex items-center gap-1"
              >
                <Plus className="w-3 h-3" /> Añadir Trait
              </button>
            </div>
            {draft.traits.map((t, idx) => (
              <div key={t.id} className="p-2.5 rounded-xl bg-surface-950 border border-surface-800 space-y-1.5">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={t.name_es ?? t.name_en}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        traits: p.traits.map((x, i) =>
                          i === idx ? { ...x, name_es: e.target.value, name_en: e.target.value } : x
                        ),
                      }))
                    }
                    className="flex-1 bg-surface-900 border border-surface-700 rounded-lg px-2 py-1 text-xs font-bold text-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((p) => ({ ...p, traits: p.traits.filter((_, i) => i !== idx) }))
                    }
                    className="text-slate-500 hover:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={t.description_es ?? t.description_en}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      traits: p.traits.map((x, i) =>
                        i === idx
                          ? { ...x, description_es: e.target.value, description_en: e.target.value }
                          : x
                      ),
                    }))
                  }
                  className="w-full bg-surface-900 border border-surface-700 rounded-lg px-2 py-1 text-xs text-slate-200"
                />
              </div>
            ))}
          </div>

          {/* Special Powers (White Box) */}
          <div className="pt-3 border-t border-surface-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-sky-300 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" /> Poderes Especiales ({draft.special_powers.length})
              </span>
              <button
                type="button"
                onClick={addSpecialPower}
                className="text-[11px] font-bold text-sky-400 hover:underline flex items-center gap-1"
              >
                <Plus className="w-3 h-3" /> Añadir Especial
              </button>
            </div>
            {draft.special_powers.map((sp, idx) => (
              <div key={sp.id} className="p-2.5 rounded-xl bg-surface-950 border border-sky-500/30 space-y-1.5">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={sp.name_es ?? sp.name_en}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        special_powers: p.special_powers.map((x, i) =>
                          i === idx ? { ...x, name_es: e.target.value, name_en: e.target.value } : x
                        ),
                      }))
                    }
                    className="flex-1 bg-surface-900 border border-surface-700 rounded-lg px-2 py-1 text-xs font-bold text-white"
                  />
                  <select
                    value={sp.slot}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        special_powers: p.special_powers.map((x, i) =>
                          i === idx ? { ...x, slot: e.target.value as PowerSlot } : x
                        ),
                      }))
                    }
                    className="bg-surface-900 border border-surface-700 rounded-lg px-2 py-1 text-xs text-white"
                  >
                    {SLOTS.map((s) => (
                      <option key={s} value={s}>
                        {SLOT_LABELS_ES[s]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((p) => ({
                        ...p,
                        special_powers: p.special_powers.filter((_, i) => i !== idx),
                      }))
                    }
                    className="text-slate-500 hover:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={sp.description_es ?? sp.description_en}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      special_powers: p.special_powers.map((x, i) =>
                        i === idx
                          ? { ...x, description_es: e.target.value, description_en: e.target.value }
                          : x
                      ),
                    }))
                  }
                  className="w-full bg-surface-900 border border-surface-700 rounded-lg px-2 py-1 text-xs text-slate-200"
                />
              </div>
            ))}
          </div>
        </section>

        {/* Right: Dial Builder + Live Interactive Preview */}
        <section className="lg:col-span-7 space-y-5">
          {/* Live Preview */}
          <InteractiveDial unit={draft} />

          {/* Click-by-Click Dial Editor */}
          <div className="bg-surface-900 border border-surface-700/80 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-black uppercase tracking-wider text-sky-400">
                2. Editor del Dial ({draft.dial.length} clics)
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={removeLastDialClick}
                  disabled={draft.dial.length <= 1}
                  className="px-2.5 py-1.5 rounded-lg bg-surface-800 hover:bg-rose-950 disabled:opacity-40 border border-surface-700 text-xs font-bold text-slate-200"
                >
                  - Quitar clic
                </button>
                <button
                  type="button"
                  onClick={addDialClick}
                  disabled={draft.dial.length >= 18}
                  className="px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 disabled:opacity-40 border border-sky-500/40 text-xs font-bold text-sky-200"
                >
                  + Agregar clic
                </button>
              </div>
            </div>

            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {draft.dial.map((c, idx) => (
                <div
                  key={c.click}
                  className="p-2.5 rounded-xl bg-surface-950 border border-surface-800 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-black text-xs text-sky-300">
                      Clic #{c.click}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleStopClick(idx)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-black border transition ${
                        c.is_stop_click
                          ? 'bg-red-600/30 border-red-500 text-red-200'
                          : 'bg-surface-900 border-surface-700 text-slate-400 hover:text-white'
                      }`}
                    >
                      {c.is_stop_click ? '🛑 STOP ACTIVO' : 'Marcar STOP'}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {SLOTS.map((slot) => {
                      const cell = c[slot];
                      const style = POWER_COLOR_STYLES[cell.color];
                      const currentSelectValue =
                        cell.color === 'white'
                          ? `special:${cell.special_power_id ?? ''}`
                          : cell.power_id ?? 'none';
                      const slotSpecials = draft.special_powers.filter((sp) => sp.slot === slot);

                      return (
                        <div key={slot} className="space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-bold text-slate-400">
                            <span>{SLOT_LABELS_ES[slot]}</span>
                            <span
                              className={`w-2.5 h-2.5 rounded-sm ${style.bg} border ${style.border}`}
                            />
                          </div>
                          <input
                            type="number"
                            min={0}
                            max={25}
                            value={typeof cell.value === 'number' ? cell.value : 0}
                            onChange={(e) =>
                              updateClickCell(idx, slot, {
                                value: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-full bg-surface-900 border border-surface-700 rounded-lg px-2 py-1 text-xs font-mono font-black text-white text-center"
                          />
                          <select
                            value={currentSelectValue}
                            onChange={(e) => handlePowerSelect(idx, slot, e.target.value)}
                            className="w-full bg-surface-900 border border-surface-700 rounded-lg px-1.5 py-1 text-[10px] text-slate-200"
                          >
                            <option value="none">Sin poder</option>
                            {pacBySlot[slot].map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name_es.split(' (')[0]}
                              </option>
                            ))}
                            {slotSpecials.map((sp) => (
                              <option key={sp.id} value={`special:${sp.id}`}>
                                ★ {sp.name_es ?? sp.name_en}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={handleSave}
                className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5"
              >
                <Save className="w-4 h-4" /> Guardar y Usar en Toda la App
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
