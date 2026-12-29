export type PowerSlot = 'speed' | 'attack' | 'defense' | 'damage';

export type PowerColor =
  | 'red'
  | 'orange'
  | 'yellow'
  | 'lightgreen'
  | 'darkgreen'
  | 'lightblue'
  | 'darkblue'
  | 'purple'
  | 'pink'
  | 'brown'
  | 'black'
  | 'gray'
  | 'white'
  | 'none';

export type LanguageMode = 'es' | 'en' | 'dual';

export type FormatLegality = 'Modern' | 'Silver' | 'Golden' | 'Pulp';

export type UnitRarity =
  | 'Common'
  | 'Uncommon'
  | 'Rare'
  | 'Super Rare'
  | 'Chase'
  | 'Prime'
  | 'LE'
  | 'Legacy';

export type Universe = 'Marvel' | 'DC' | 'Indy' | 'Other';

export type BaseSize = 'single' | 'peanut' | '2x2' | '3x3' | 'colossal';

export interface PacPower {
  id: string;
  slot: PowerSlot;
  color: Exclude<PowerColor, 'white' | 'none'>;
  name_en: string;
  name_es: string;
  action_type?: string;
  summary_es: string;
  description_en: string;
  description_es: string;
  version: string;
}

export interface CombatStatCell {
  value: number | '★' | null;
  color: PowerColor;
  power_id?: string; // standard PAC power id or special power id
  special_power_id?: string;
}

export interface DialClick {
  click: number;
  starting_line?: 'green' | 'orange' | 'blue' | 'red';
  is_stop_click?: boolean;
  speed: CombatStatCell;
  attack: CombatStatCell;
  defense: CombatStatCell;
  damage: CombatStatCell;
}

export interface UnitTrait {
  id: string;
  name_en: string;
  name_es?: string;
  description_en: string;
  description_es?: string;
  powers?: string[];
  icon?: 'star' | 'rally' | 'location' | 'bystander';
}

export interface UnitSpecialPower {
  id: string;
  slot: PowerSlot;
  name_en: string;
  name_es?: string;
  description_en: string;
  description_es?: string;
  powers?: string[];
}

export interface ImprovedAbility {
  type: 'movement' | 'targeting';
  codes: string[];
  description_en: string;
  description_es: string;
}

export interface Expansion {
  id: string;
  code: string;
  name: string;
  universe: Universe;
  release_date: string;
  formats: FormatLegality[];
  unit_count: number;
  accent_color: string;
}

export interface Unit {
  id: string;
  unit_code: string;
  unit_type?: 'character' | 'bystander' | 'equipment';
  expansion_id: string;
  expansion_code: string;
  expansion_name: string;
  collector_number: string;
  name: string;
  real_name?: string;
  universe: Universe;
  rarity: UnitRarity;
  point_values: number[];
  starting_lines: number[]; // 1-indexed click number matching point_values
  range: number;
  targets: number;
  base_size: BaseSize;
  combat_symbols: {
    speed: 'boot' | 'wing' | 'dolphin' | 'transporter';
    attack: 'fist' | 'sharpshooter' | 'duo';
    defense: 'shield' | 'indomitable' | 'giant' | 'colossal';
    damage: 'starburst' | 'giant' | 'tiny' | 'colossal';
  };
  keywords: string[];
  team_abilities: string[];
  improved_abilities?: ImprovedAbility[];
  traits: UnitTrait[];
  special_powers: UnitSpecialPower[];
  associated_bystanders?: Unit[];
  associated_unit_ids?: string[];
  associated_cards?: Unit[];
  is_team_up_card?: boolean;
  is_legacy_card?: boolean;
  team_up_cards?: Array<{ id: string; unit_code: string; name: string; image_url: string }>;
  dial: DialClick[];
  dial_length?: number;
  powers_summary?: string[];
  formats: FormatLegality[];
  image_url: string;
  sculpt_photo_note?: string;
  card_image_url?: string;
  source_url?: string;
  is_custom?: boolean;
  updated_at: string;
}

export interface TeamAbility {
  id: string;
  name_en: string;
  name_es: string;
  universe: Universe | 'Generic';
  uncopyable?: boolean;
  description_en: string;
  description_es: string;
}

export interface RuleSection {
  id: string;
  category: 'core' | 'combat' | 'movement' | 'terrain' | 'team' | 'keyphrase' | 'formats';
  section_number: string;
  title_en: string;
  title_es: string;
  summary_es: string;
  content_en: string;
  content_es: string;
  keywords: string[];
  version: string;
  updated_at: string;
}

export interface TeamMember {
  instanceId: string;
  unitId: string;
  unitCode: string;
  name: string;
  expansionCode: string;
  imageUrl: string;
  selectedPoints: number;
  startingClick: number;
  keywords: string[];
  teamAbilities: string[];
  formats?: FormatLegality[];
  isTeamUpCard?: boolean;
  isLegacyCard?: boolean;
}

export interface EquipmentModeOption {
  id: string;
  name: string;
  description: string;
  grantedPowers: string[];
  minRange?: number;
  modifiers?: Partial<MatchStatModifiers>;
  dieNumber?: number; // e.g. 1..5 for Peacemaker's Helmet [d:1]..[d:5]
}

export interface EquipmentActionEffect {
  kind: 'FREE' | 'POWER';
  label: string;
  description: string;
  attackKind?: 'close' | 'range';
  dealsDamage?: number;
  penetrating?: boolean;
}

export interface EquipmentCardOption {
  id: string;
  name: string;
  description: string;
  imageUrl?: string;
  faceUp: boolean;
  used?: boolean;
}

export interface EquipmentCardDeck {
  kind: 'trick_arrow' | 'one_shot';
  maxCards: number;
  pool: EquipmentCardOption[];
  selected: EquipmentCardOption[];
  swapTiming: 'on_hit' | 'beginning' | 'anytime';
}

export interface EquipmentSwapOption {
  id: string;
  name: string;
  unitCode?: string;
  imageUrl?: string;
  summary?: string;
}

export interface EquipmentConstructOption {
  id: string;
  name: string;
  unitCode?: string;
  imageUrl?: string;
}

export interface TeamEquipment {
  id: string;
  unitId?: string;
  unitCode?: string;
  name: string;
  points: number;
  freeCost: boolean;
  effect: string;
  modifiers?: Partial<MatchStatModifiers>;
  grantedPowers?: string[];
  minRange?: number;
  giantReach?: number;
  modes?: EquipmentModeOption[];
  activeModeId?: string;
  hasWheelRoll?: boolean;
  wheelType?: 'clockwise' | 'd6_random' | 'dial';
  beginningTrigger?: string;
  actionEffect?: EquipmentActionEffect;
  onHitEffect?: string;
  healsOnClear?: boolean;
  allowMultipleEquip?: boolean;
  sidelineEquipMinRoll?: number;
  cardDeck?: EquipmentCardDeck;
  swapEquipmentOptions?: EquipmentSwapOption[];
  swapEquipmentTiming?: 'beginning' | 'free';
  constructPool?: EquipmentConstructOption[];
  generatedConstructIds?: string[];
  constructFreeWithKeyword?: boolean;
  powerBoostNotes?: string[];
  assignedToInstanceId?: string;
  imageUrl?: string;
}

export interface SavedTeam {
  id: string;
  name: string;
  format: FormatLegality;
  pointLimit: number;
  members: TeamMember[];
  sideline?: TeamMember[];
  equipment?: TeamEquipment[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MatchStatModifiers {
  speed: number;
  attack: number;
  defense: number;
  damage: number;
}

export type MatchPhase = 'beginning' | 'actions' | 'clearing';

export interface EquippedItem {
  id: string;
  unitId?: string;
  unitCode?: string;
  name: string;
  effect: string;
  points?: number;
  freeCost?: boolean;
  imageUrl?: string;
  modifiers?: Partial<MatchStatModifiers>;
  grantedPowers?: string[];
  minRange?: number;
  giantReach?: number;
  modes?: EquipmentModeOption[];
  activeModeId?: string;
  hasWheelRoll?: boolean;
  wheelType?: 'clockwise' | 'd6_random' | 'dial';
  beginningTrigger?: string;
  actionEffect?: EquipmentActionEffect;
  onHitEffect?: string;
  healsOnClear?: boolean;
  allowMultipleEquip?: boolean;
  sidelineEquipMinRoll?: number;
  cardDeck?: EquipmentCardDeck;
  swapEquipmentOptions?: EquipmentSwapOption[];
  swapEquipmentTiming?: 'beginning' | 'free';
  constructPool?: EquipmentConstructOption[];
  generatedConstructIds?: string[];
  constructFreeWithKeyword?: boolean;
  powerBoostNotes?: string[];
}

export interface InheritedAbility {
  id: string;
  sourceName: string;
  sourceUnitId?: string;
  powerName: string;
  description: string;
  slot?: PowerSlot;
  statBonus?: Partial<MatchStatModifiers>;
}

export interface SpecialCounter {
  name: string;
  count: number;
  passiveStatBonus?: Partial<MatchStatModifiers>;
  scalesWithCount?: boolean;
  spendablePlusAll?: boolean;
  preventsFirstKO?: boolean;
}

export interface TimedUnitEffect {
  id: string;
  kind: 'outwit' | 'perplex';
  slot: PowerSlot;
  delta?: number;
  expiresOnPlayerId: 'p1' | 'p2';
}

export type MapObjectKind = 'light' | 'heavy' | 'terrain_marker' | 'consumable';

export interface MapObject {
  id: string;
  kind: MapObjectKind;
  name: string;
  description: string;
  requiresSuperStrength: boolean;
  closeDamageBonus: number;
  throwRange: number;
  throwDamage: number;
  destroyOnUse: boolean;
  turnsIntoDebris?: boolean;
  indestructible?: boolean;
  consumeHealClicks?: number;
  consumeBuffNote?: string;
  status: 'on_map' | 'held' | 'destroyed' | 'debris';
  heldByInstanceId?: string;
}

export interface MatchUnitState {
  instanceId: string;
  unitId: string;
  unitCode?: string;
  imageUrl?: string;
  name: string;
  points: number;
  startingClick: number;
  currentClick: number; // not present in dial means KO
  actionTokens: 0 | 1 | 2;
  actedThisTurn?: boolean;
  movedThisTurn?: boolean;
  leftStartingArea?: boolean;
  colossalStaminaActive?: boolean;
  usedFreePowersThisTurn?: string[];
  isKO: boolean;
  isGenerated?: boolean;
  isBystander?: boolean;
  generatedBy?: string;
  keywords?: string[];
  isTeamUpCard?: boolean;
  isLegacyCard?: boolean;
  modifiers?: MatchStatModifiers;
  outwittedSlots?: PowerSlot[];
  timedEffects?: TimedUnitEffect[];
  inHindering?: boolean;
  equippedItems?: EquippedItem[];
  heldObject?: MapObject | null;
  inheritedAbilities?: InheritedAbility[];
  counters?: SpecialCounter[];
  notes?: string;
}

export interface OpponentEntry {
  id: string;
  name: string;
  points: number;
  isKO: boolean;
}

export interface MatchLogEntry {
  id: string;
  timestamp: string;
  turn: number;
  playerName: string;
  category: 'turn' | 'action' | 'dice' | 'damage' | 'power' | 'token' | 'ko' | 'system';
  message: string;
}

export interface MatchPlayerState {
  id: 'p1' | 'p2';
  name: string;
  teamName: string;
  accent: 'sky' | 'rose';
  pointLimit: number;
  themeKeywords: string[];
  ttpcTotal: number;
  ttpcUsed: number;
  manualVictoryPoints: number;
  units: MatchUnitState[];
  sideline?: TeamMember[];
  teamEquipment?: TeamEquipment[];
}

export type TerrainMarkerKind = 'barrier' | 'smoke' | 'water' | 'debris' | 'hindering';

export interface TerrainMarker {
  id: string;
  kind: TerrainMarkerKind;
  label: string;
  count: number;
  ownerPlayerId: 'p1' | 'p2';
  /** If set, marker auto-clears at the start of that player's next turn (Barrier & Smoke Cloud per PAC 2026!) */
  expiresOnPlayerId?: 'p1' | 'p2';
  note?: string;
}

export interface MatchHistoryRecord {
  id: string;
  dateIso: string;
  p1Name: string;
  p1TeamName: string;
  p1VP: number;
  p2Name: string;
  p2TeamName: string;
  p2VP: number;
  pointLimit: number;
  turnsPlayed: number;
  winnerLabel: string;
  mvpName?: string;
  mvpReason?: string;
  critHits: number;
  critMisses: number;
  totalKOs: number;
}

export interface MatchSession {
  version?: 3;
  sessionId?: string;
  teamName: string;
  pointLimit?: number;
  turnNumber: number;
  activePlayerId?: 'p1' | 'p2';
  phase?: MatchPhase;
  actionsUsedThisTurn?: number;
  players?: [MatchPlayerState, MatchPlayerState];
  mapObjects?: MapObject[];
  terrainMarkers?: TerrainMarker[];
  log?: MatchLogEntry[];
  finished?: boolean;
  winnerSummary?: string;
  myVictoryPoints: number;
  opponentVictoryPoints: number;
  opponentEntries?: OpponentEntry[];
  timerSecondsRemaining: number;
  timerDurationSeconds: number;
  units: MatchUnitState[];
  updatedAt: string;
}

export interface SyncStatusInfo {
  mode: 'supabase' | 'local';
  lastRulesSync: string;
  rulesVersion: string;
  lastUnitsSync: string;
  totalExpansions: number;
  totalUnits: number;
  translatorMode: 'glossary-offline';
}
