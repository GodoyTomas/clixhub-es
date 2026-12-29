'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { clientFetchUnitDetail } from '@/lib/catalog-client';
import { calculateThemeTeam } from '@/lib/match-rules';
import { createDefaultMatchMapObjects } from '@/lib/map-objects';
import {
  FormatLegality,
  LanguageMode,
  MatchHistoryRecord,
  MatchLogEntry,
  MatchPlayerState,
  MatchSession,
  MatchUnitState,
  SavedTeam,
  TeamEquipment,
  TeamMember,
  Unit,
  UnitRarity,
  Universe,
} from '@/types/heroclix';

export interface ExplorerPersistedState {
  query: string;
  selectedExpansion: string;
  selectedUniverse: Universe | 'all';
  selectedFormat: FormatLegality | 'all';
  selectedRarity: UnitRarity | 'all';
  selectedPower: string;
  maxPoints: string;
  onlyOwned: boolean;
  onlyFavorites: boolean;
  onlyCustom: boolean;
  sortBy: 'name' | 'points_asc' | 'points_desc' | 'number';
  showFilters: boolean;
  visibleCount: number;
  cachedUnits: Unit[] | null;
  cachedKey: string | null;
  globalSearchActive: boolean;
  scrollY: number;
}

export const DEFAULT_EXPLORER_STATE: ExplorerPersistedState = {
  query: '',
  selectedExpansion: 'all',
  selectedUniverse: 'all',
  selectedFormat: 'all',
  selectedRarity: 'all',
  selectedPower: 'all',
  maxPoints: '',
  onlyOwned: false,
  onlyFavorites: false,
  onlyCustom: false,
  sortBy: 'number',
  showFilters: false,
  visibleCount: 36,
  cachedUnits: null,
  cachedKey: null,
  globalSearchActive: false,
  scrollY: 0,
};

export interface TwoPlayerMatchConfig {
  player1Name: string;
  player1TeamName: string;
  player1Members: TeamMember[];
  player1Sideline?: TeamMember[];
  player1Equipment?: TeamEquipment[];
  player2Name: string;
  player2TeamName: string;
  player2Members: TeamMember[];
  player2Sideline?: TeamMember[];
  player2Equipment?: TeamEquipment[];
  pointLimit: number;
  startingPlayerId: 'p1' | 'p2';
  timerMinutes?: number;
  initialLogMessage?: string;
}

interface AppContextValue {
  hydrated: boolean;
  langMode: LanguageMode;
  setLangMode: (mode: LanguageMode) => void;
  explorerState: ExplorerPersistedState;
  setExplorerState: React.Dispatch<React.SetStateAction<ExplorerPersistedState>>;
  teams: SavedTeam[];
  activeTeamId: string | null;
  setActiveTeamId: (id: string | null) => void;
  createTeam: (name: string, pointLimit: number, format: FormatLegality) => SavedTeam;
  importTeam: (team: Omit<SavedTeam, 'id' | 'createdAt' | 'updatedAt'>) => SavedTeam;
  deleteTeam: (id: string) => void;
  addUnitToTeam: (teamId: string, unit: Unit, pointIndex?: number) => void;
  removeMemberFromTeam: (teamId: string, instanceId: string) => void;
  addSidelineToTeam: (teamId: string, unit: Unit, pointIndex?: number) => void;
  removeSidelineFromTeam: (teamId: string, instanceId: string) => void;
  addEquipmentToTeam: (teamId: string, item: Omit<TeamEquipment, 'id'>) => void;
  removeEquipmentFromTeam: (teamId: string, equipId: string) => void;
  toggleEquipmentFree: (teamId: string, equipId: string) => void;
  assignEquipmentToMember: (teamId: string, equipId: string, memberInstanceId?: string) => void;
  updateTeamEquipment: (teamId: string, equipId: string, patch: Partial<TeamEquipment>) => void;
  updateTeamMeta: (
    teamId: string,
    patch: Partial<Pick<SavedTeam, 'name' | 'pointLimit' | 'format' | 'notes'>>
  ) => void;
  matchSession: MatchSession | null;
  startMatchFromTeam: (team: SavedTeam) => void;
  startTwoPlayerMatch: (config: TwoPlayerMatchConfig) => void;
  updateMatchSession: (updater: (prev: MatchSession) => MatchSession) => void;
  clearMatchSession: () => void;
  matchHistory: MatchHistoryRecord[];
  addMatchHistoryRecord: (record: MatchHistoryRecord) => void;
  deleteMatchHistoryRecord: (id: string) => void;
  customPhotos: Record<string, string>;
  setUnitPhoto: (unitId: string, dataOrUrl: string) => void;
  // Custom / Emulated Figures usable across the entire app
  customUnits: Unit[];
  saveCustomUnit: (unit: Unit) => void;
  deleteCustomUnit: (unitId: string) => void;
  getLocalUnit: (unitId: string) => Unit | null;
  // Collection ("Mi Maletín") & Favorites
  ownedUnitIds: string[];
  toggleOwnedUnit: (unitId: string, unitName?: string) => void;
  favoriteUnitIds: string[];
  toggleFavoriteUnit: (unitId: string, unitName?: string) => void;
  // Side-by-side Comparator (up to 2 units)
  compareUnitIds: string[];
  toggleCompareUnit: (unitId: string, unitName?: string) => void;
  clearCompareUnits: () => void;
  // Offline Tournament Cache (full unit dials saved in localStorage with LRU cap)
  offlineUnitCache: Record<string, Unit>;
  cacheUnitOffline: (unit: Unit) => void;
  cacheTeamUnitsOffline: (team: SavedTeam) => Promise<number>;
  isTeamCachedOffline: (team: SavedTeam) => boolean;
  // Backup & Restore (JSON export/import)
  exportUserData: () => string;
  importUserData: (rawJson: string) => boolean;
  toast: string | null;
  showToast: (msg: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const STORAGE_KEYS = {
  LANG: 'clixhub_lang',
  TEAMS: 'clixhub_teams_v2',
  MATCH: 'clixhub_match_v2',
  PHOTOS: 'clixhub_custom_photos_v1',
  EXPLORER: 'clixhub_explorer_v1',
  OWNED: 'clixhub_owned_v1',
  FAVORITES: 'clixhub_favorites_v1',
  COMPARE: 'clixhub_compare_v1',
  OFFLINE_UNITS: 'clixhub_offline_units_v2',
  CUSTOM_UNITS: 'clixhub_custom_units_v1',
  MATCH_HISTORY: 'clixhub_match_history_v1',
};

const MAX_OFFLINE_CACHED_UNITS = 60;

const DEFAULT_TEAM: SavedTeam = {
  id: 'team-avengers-300',
  name: 'Vengadores AV60 (Ejemplo)',
  format: 'Modern',
  pointLimit: 300,
  members: [
    {
      instanceId: 'seed-m1',
      unitId: 'av60001',
      unitCode: 'AV60-001',
      name: 'Black Panther',
      expansionCode: 'AV60',
      imageUrl: 'https://storage.googleapis.com/static.hcunits.net/images/set/av60/001.png',
      selectedPoints: 60,
      startingClick: 1,
      keywords: ['Avengers', 'Wakanda', 'Ruler', 'Scientist', 'Martial Artist'],
      teamAbilities: ['avengers'],
      formats: ['Modern', 'Silver', 'Golden', 'Pulp'],
    },
    {
      instanceId: 'seed-m2',
      unitId: 'av60006',
      unitCode: 'AV60-006',
      name: 'Captain America',
      expansionCode: 'AV60',
      imageUrl: 'https://storage.googleapis.com/static.hcunits.net/images/set/av60/006.png',
      selectedPoints: 75,
      startingClick: 1,
      keywords: ['Avengers', 'Soldier', 'Martial Artist'],
      teamAbilities: ['avengers'],
      formats: ['Modern', 'Silver', 'Golden', 'Pulp'],
    },
    {
      instanceId: 'seed-m3',
      unitId: 'av60010',
      unitCode: 'AV60-010',
      name: 'Iron Man',
      expansionCode: 'AV60',
      imageUrl: 'https://storage.googleapis.com/static.hcunits.net/images/set/av60/010.png',
      selectedPoints: 75,
      startingClick: 1,
      keywords: ['Avengers', 'Armor', 'Scientist'],
      teamAbilities: ['avengers'],
      formats: ['Modern', 'Silver', 'Golden', 'Pulp'],
    },
    {
      instanceId: 'seed-m4',
      unitId: 'av60018',
      unitCode: 'AV60-018',
      name: 'Scarlet Witch',
      expansionCode: 'AV60',
      imageUrl: 'https://storage.googleapis.com/static.hcunits.net/images/set/av60/018.png',
      selectedPoints: 75,
      startingClick: 1,
      keywords: ['Avengers', 'Mystical'],
      teamAbilities: ['avengers', 'mystics'],
      formats: ['Modern', 'Silver', 'Golden', 'Pulp'],
    },
  ],
  notes: 'Equipo Temático Avengers con figuras reales de AV60.',
  createdAt: '2026-12-01T12:00:00Z',
  updatedAt: '2026-12-01T12:00:00Z',
};

function memberToMatchUnit(m: TeamMember, prefix: string): MatchUnitState {
  return {
    instanceId: `${prefix}-${m.instanceId}`,
    unitId: m.unitId,
    unitCode: m.unitCode,
    imageUrl: m.imageUrl,
    name: m.name,
    points: m.selectedPoints,
    startingClick: m.startingClick,
    currentClick: m.startingClick,
    actionTokens: 0,
    actedThisTurn: false,
    usedFreePowersThisTurn: [],
    isKO: false,
    keywords: m.keywords ? [...m.keywords] : [],
    isTeamUpCard: m.isTeamUpCard,
    isLegacyCard: m.isLegacyCard,
    modifiers: { speed: 0, attack: 0, defense: 0, damage: 0 },
    outwittedSlots: [],
    inHindering: false,
  };
}

function buildPlayerState(
  id: 'p1' | 'p2',
  name: string,
  teamName: string,
  members: TeamMember[],
  pointLimit: number,
  sideline: TeamMember[] = [],
  equipment: TeamEquipment[] = []
): MatchPlayerState {
  const theme = calculateThemeTeam(members, pointLimit);
  const unassignedEquipment: TeamEquipment[] = [];
  const units = members.map((m) => {
    const mu = memberToMatchUnit(m, id);
    const assigned = equipment.filter((eq) => eq.assignedToInstanceId === m.instanceId);
    if (assigned.length > 0) {
      mu.equippedItems = assigned.map((eq) => ({
        id: `eq-init-${eq.id}`,
        unitId: eq.unitId,
        unitCode: eq.unitCode,
        name: eq.name,
        effect: eq.effect,
        points: eq.freeCost ? 0 : eq.points,
        freeCost: eq.freeCost,
        imageUrl: eq.imageUrl,
        modifiers: eq.modifiers,
        grantedPowers: eq.grantedPowers,
        minRange: eq.minRange,
        giantReach: eq.giantReach,
        modes: eq.modes,
        activeModeId: eq.activeModeId ?? eq.modes?.[0]?.id,
        hasWheelRoll: eq.hasWheelRoll,
        wheelType: eq.wheelType,
        beginningTrigger: eq.beginningTrigger,
        actionEffect: eq.actionEffect,
        onHitEffect: eq.onHitEffect,
        healsOnClear: eq.healsOnClear,
        allowMultipleEquip: eq.allowMultipleEquip,
        sidelineEquipMinRoll: eq.sidelineEquipMinRoll,
        cardDeck: eq.cardDeck
          ? {
              ...eq.cardDeck,
              pool: eq.cardDeck.pool.map((c) => ({ ...c })),
              selected: eq.cardDeck.selected.map((c) => ({ ...c })),
            }
          : undefined,
        swapEquipmentOptions: eq.swapEquipmentOptions?.map((o) => ({ ...o })),
        swapEquipmentTiming: eq.swapEquipmentTiming,
        constructPool: eq.constructPool?.map((c) => ({ ...c })),
        generatedConstructIds: eq.generatedConstructIds ? [...eq.generatedConstructIds] : [],
        constructFreeWithKeyword: eq.constructFreeWithKeyword,
        powerBoostNotes: eq.powerBoostNotes ? [...eq.powerBoostNotes] : undefined,
      }));
    }
    return mu;
  });
  const memberIds = new Set(members.map((m) => m.instanceId));
  for (const eq of equipment) {
    if (!eq.assignedToInstanceId || !memberIds.has(eq.assignedToInstanceId)) {
      unassignedEquipment.push(eq);
    }
  }
  return {
    id,
    name: name.trim() || (id === 'p1' ? 'Jugador 1' : 'Jugador 2'),
    teamName: teamName.trim() || (id === 'p1' ? 'Equipo 1' : 'Equipo 2'),
    accent: id === 'p1' ? 'sky' : 'rose',
    pointLimit,
    themeKeywords: theme.sharedKeywords,
    ttpcTotal: theme.ttpcUses,
    ttpcUsed: 0,
    manualVictoryPoints: 0,
    units,
    sideline: sideline.map((s) => ({ ...s })),
    teamEquipment: unassignedEquipment,
  };
}

function migrateMatchSession(raw: MatchSession | null): MatchSession | null {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.players && Array.isArray(raw.players) && raw.players.length === 2) {
    return {
      ...raw,
      version: 3,
      sessionId: raw.sessionId ?? `sess-${raw.teamName}-${raw.timerDurationSeconds}`,
      activePlayerId: raw.activePlayerId ?? 'p1',
      phase: raw.phase ?? 'beginning',
      actionsUsedThisTurn: raw.actionsUsedThisTurn ?? 0,
      mapObjects: Array.isArray(raw.mapObjects) ? raw.mapObjects : createDefaultMatchMapObjects(),
      log: Array.isArray(raw.log) ? raw.log : [],
    };
  }

  // Migrate legacy single-player v2 session into 2-player v3 structure
  const p1: MatchPlayerState = {
    id: 'p1',
    name: 'Jugador 1',
    teamName: raw.teamName || 'Mi Equipo',
    accent: 'sky',
    pointLimit: raw.pointLimit ?? 300,
    themeKeywords: [],
    ttpcTotal: 0,
    ttpcUsed: 0,
    manualVictoryPoints: raw.myVictoryPoints ?? 0,
    units: Array.isArray(raw.units) ? raw.units : [],
  };
  const p2: MatchPlayerState = {
    id: 'p2',
    name: 'Jugador 2',
    teamName: 'Equipo Rival',
    accent: 'rose',
    pointLimit: raw.pointLimit ?? 300,
    themeKeywords: [],
    ttpcTotal: 0,
    ttpcUsed: 0,
    manualVictoryPoints: raw.opponentVictoryPoints ?? 0,
    units: [],
  };
  return {
    ...raw,
    version: 3,
    activePlayerId: 'p1',
    phase: 'actions',
    actionsUsedThisTurn: raw.actionsUsedThisTurn ?? 0,
    players: [p1, p2],
    log: [],
  };
}

function pruneOfflineCache(
  cache: Record<string, Unit>,
  protectedIds: Set<string>
): Record<string, Unit> {
  const keys = Object.keys(cache);
  if (keys.length <= MAX_OFFLINE_CACHED_UNITS) return cache;

  const next: Record<string, Unit> = {};
  const keptProtected: string[] = [];
  const others: string[] = [];

  for (const k of keys) {
    if (protectedIds.has(k.toLowerCase())) {
      keptProtected.push(k);
    } else {
      others.push(k);
    }
  }

  const remainingSlots = Math.max(0, MAX_OFFLINE_CACHED_UNITS - keptProtected.length);
  const recentOthers = others.slice(Math.max(0, others.length - remainingSlots));

  for (const k of [...keptProtected, ...recentOthers]) {
    next[k] = cache[k];
  }
  return next;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [langMode, setLangModeState] = useState<LanguageMode>('es');
  const [explorerState, setExplorerState] = useState<ExplorerPersistedState>(
    DEFAULT_EXPLORER_STATE
  );
  const [teams, setTeams] = useState<SavedTeam[]>([DEFAULT_TEAM]);
  const [activeTeamId, setActiveTeamId] = useState<string | null>(DEFAULT_TEAM.id);
  const [matchSession, setMatchSession] = useState<MatchSession | null>(null);
  const [matchHistory, setMatchHistory] = useState<MatchHistoryRecord[]>([]);
  const [customPhotos, setCustomPhotos] = useState<Record<string, string>>({});
  const [customUnits, setCustomUnits] = useState<Unit[]>([]);
  const [ownedUnitIds, setOwnedUnitIds] = useState<string[]>([]);
  const [favoriteUnitIds, setFavoriteUnitIds] = useState<string[]>([]);
  const [compareUnitIds, setCompareUnitIds] = useState<string[]>([]);
  const [offlineUnitCache, setOfflineUnitCache] = useState<Record<string, Unit>>({});
  const [toast, setToast] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const teamsRef = useRef(teams);
  teamsRef.current = teams;
  const activeTeamIdRef = useRef(activeTeamId);
  activeTeamIdRef.current = activeTeamId;
  const ownedRef = useRef(ownedUnitIds);
  ownedRef.current = ownedUnitIds;
  const favRef = useRef(favoriteUnitIds);
  favRef.current = favoriteUnitIds;
  const compareRef = useRef(compareUnitIds);
  compareRef.current = compareUnitIds;
  const matchRef = useRef(matchSession);
  matchRef.current = matchSession;
  const customUnitsRef = useRef(customUnits);
  customUnitsRef.current = customUnits;
  const offlineCacheRef = useRef(offlineUnitCache);
  offlineCacheRef.current = offlineUnitCache;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  const safePersist = useCallback(
    (key: string, value: string) => {
      try {
        localStorage.setItem(key, value);
      } catch {
        // Attempt to free space by trimming offline cache once
        try {
          localStorage.removeItem(STORAGE_KEYS.OFFLINE_UNITS);
          localStorage.setItem(key, value);
          showToast('Almacenamiento casi lleno: se liberó caché de diales antiguos.');
        } catch {
          showToast('Almacenamiento del dispositivo lleno. Exportá un backup JSON.');
        }
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // Hydrate from localStorage / sessionStorage
  useEffect(() => {
    try {
      const savedLang = localStorage.getItem(STORAGE_KEYS.LANG) as LanguageMode | null;
      if (savedLang === 'es' || savedLang === 'en' || savedLang === 'dual') {
        setLangModeState(savedLang);
      }

      const savedTeamsRaw = localStorage.getItem(STORAGE_KEYS.TEAMS);
      if (savedTeamsRaw !== null) {
        const parsed: SavedTeam[] = JSON.parse(savedTeamsRaw);
        if (Array.isArray(parsed)) {
          setTeams(parsed);
          setActiveTeamId(parsed[0]?.id ?? null);
        }
      }

      const savedMatchRaw = localStorage.getItem(STORAGE_KEYS.MATCH);
      if (savedMatchRaw) {
        setMatchSession(migrateMatchSession(JSON.parse(savedMatchRaw)));
      }

      const savedHistoryRaw = localStorage.getItem(STORAGE_KEYS.MATCH_HISTORY);
      if (savedHistoryRaw) {
        const parsed = JSON.parse(savedHistoryRaw);
        if (Array.isArray(parsed)) setMatchHistory(parsed);
      }

      const savedPhotosRaw = localStorage.getItem(STORAGE_KEYS.PHOTOS);
      if (savedPhotosRaw) {
        const parsed = JSON.parse(savedPhotosRaw);
        if (parsed && typeof parsed === 'object') setCustomPhotos(parsed);
      }

      const savedCustomUnitsRaw = localStorage.getItem(STORAGE_KEYS.CUSTOM_UNITS);
      if (savedCustomUnitsRaw) {
        const parsed = JSON.parse(savedCustomUnitsRaw);
        if (Array.isArray(parsed)) setCustomUnits(parsed);
      }

      const savedOwnedRaw = localStorage.getItem(STORAGE_KEYS.OWNED);
      if (savedOwnedRaw) {
        const parsed = JSON.parse(savedOwnedRaw);
        if (Array.isArray(parsed)) setOwnedUnitIds(parsed);
      }

      const savedFavRaw = localStorage.getItem(STORAGE_KEYS.FAVORITES);
      if (savedFavRaw) {
        const parsed = JSON.parse(savedFavRaw);
        if (Array.isArray(parsed)) setFavoriteUnitIds(parsed);
      }

      const savedCompareRaw = localStorage.getItem(STORAGE_KEYS.COMPARE);
      if (savedCompareRaw) {
        const parsed = JSON.parse(savedCompareRaw);
        if (Array.isArray(parsed)) setCompareUnitIds(parsed.slice(0, 2));
      }

      const savedOfflineRaw = localStorage.getItem(STORAGE_KEYS.OFFLINE_UNITS);
      if (savedOfflineRaw) {
        const parsed = JSON.parse(savedOfflineRaw);
        if (parsed && typeof parsed === 'object') setOfflineUnitCache(parsed);
      }

      const savedExplorerRaw = sessionStorage.getItem(STORAGE_KEYS.EXPLORER);
      if (savedExplorerRaw) {
        const parsed = JSON.parse(savedExplorerRaw);
        if (parsed && typeof parsed === 'object') {
          setExplorerState((prev) => ({
            ...prev,
            ...parsed,
            cachedUnits: prev.cachedUnits,
            cachedKey: prev.cachedKey,
          }));
        }
      }
    } catch {
      // ignore storage parse errors
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const t = setTimeout(() => {
      try {
        const { cachedUnits: _omitUnits, cachedKey: _omitKey, ...serializable } = explorerState;
        sessionStorage.setItem(STORAGE_KEYS.EXPLORER, JSON.stringify(serializable));
      } catch {}
    }, 300);
    return () => clearTimeout(t);
  }, [explorerState, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    safePersist(STORAGE_KEYS.LANG, langMode);
  }, [langMode, hydrated, safePersist]);

  useEffect(() => {
    if (!hydrated) return;
    safePersist(STORAGE_KEYS.TEAMS, JSON.stringify(teams));
  }, [teams, hydrated, safePersist]);

  useEffect(() => {
    if (!hydrated) return;
    safePersist(STORAGE_KEYS.MATCH_HISTORY, JSON.stringify(matchHistory.slice(0, 40)));
  }, [matchHistory, hydrated, safePersist]);

  const addMatchHistoryRecord = useCallback(
    (record: MatchHistoryRecord) => {
      setMatchHistory((prev) => [record, ...prev.filter((r) => r.id !== record.id)].slice(0, 40));
      showToast('🏆 Partida guardada en el Historial');
    },
    [showToast]
  );

  const deleteMatchHistoryRecord = useCallback((id: string) => {
    setMatchHistory((prev) => prev.filter((r) => r.id !== id));
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (!matchSession) {
      try {
        localStorage.removeItem(STORAGE_KEYS.MATCH);
      } catch {}
      return;
    }
    const t = setTimeout(() => {
      safePersist(STORAGE_KEYS.MATCH, JSON.stringify(matchSession));
    }, 250);
    return () => clearTimeout(t);
  }, [matchSession, hydrated, safePersist]);

  useEffect(() => {
    if (!hydrated) return;
    const t = setTimeout(() => {
      safePersist(STORAGE_KEYS.PHOTOS, JSON.stringify(customPhotos));
    }, 250);
    return () => clearTimeout(t);
  }, [customPhotos, hydrated, safePersist]);

  useEffect(() => {
    if (!hydrated) return;
    const t = setTimeout(() => {
      safePersist(STORAGE_KEYS.CUSTOM_UNITS, JSON.stringify(customUnits));
    }, 250);
    return () => clearTimeout(t);
  }, [customUnits, hydrated, safePersist]);

  useEffect(() => {
    if (!hydrated) return;
    safePersist(STORAGE_KEYS.OWNED, JSON.stringify(ownedUnitIds));
  }, [ownedUnitIds, hydrated, safePersist]);

  useEffect(() => {
    if (!hydrated) return;
    safePersist(STORAGE_KEYS.FAVORITES, JSON.stringify(favoriteUnitIds));
  }, [favoriteUnitIds, hydrated, safePersist]);

  useEffect(() => {
    if (!hydrated) return;
    safePersist(STORAGE_KEYS.COMPARE, JSON.stringify(compareUnitIds));
  }, [compareUnitIds, hydrated, safePersist]);

  useEffect(() => {
    if (!hydrated) return;
    const t = setTimeout(() => {
      safePersist(STORAGE_KEYS.OFFLINE_UNITS, JSON.stringify(offlineUnitCache));
    }, 350);
    return () => clearTimeout(t);
  }, [offlineUnitCache, hydrated, safePersist]);

  const setLangMode = useCallback((mode: LanguageMode) => {
    setLangModeState(mode);
  }, []);

  const createTeam = useCallback(
    (name: string, pointLimit: number, format: FormatLegality): SavedTeam => {
      const now = new Date().toISOString();
      const newTeam: SavedTeam = {
        id: `team-${Date.now()}`,
        name: name.trim() || 'Nuevo Equipo',
        format,
        pointLimit,
        members: [],
        createdAt: now,
        updatedAt: now,
      };
      setTeams((prev) => [newTeam, ...prev]);
      setActiveTeamId(newTeam.id);
      showToast(`Equipo "${newTeam.name}" creado`);
      return newTeam;
    },
    [showToast]
  );

  const importTeam = useCallback(
    (payload: Omit<SavedTeam, 'id' | 'createdAt' | 'updatedAt'>): SavedTeam => {
      const now = new Date().toISOString();
      const newTeam: SavedTeam = {
        ...payload,
        id: `team-imp-${Date.now()}`,
        createdAt: now,
        updatedAt: now,
      };
      setTeams((prev) => [newTeam, ...prev]);
      setActiveTeamId(newTeam.id);
      showToast(`Equipo "${newTeam.name}" importado (${newTeam.members.length} figuras)`);
      return newTeam;
    },
    [showToast]
  );

  const deleteTeam = useCallback(
    (id: string) => {
      const next = teamsRef.current.filter((t) => t.id !== id);
      setTeams(next);
      if (activeTeamIdRef.current === id) {
        setActiveTeamId(next[0]?.id ?? null);
      }
      showToast('Equipo eliminado');
    },
    [showToast]
  );

  const addUnitToTeam = useCallback(
    (teamId: string, unit: Unit, pointIndex = 0) => {
      const targetExists = teamsRef.current.some((t) => t.id === teamId);
      const effectiveTeamId = targetExists ? teamId : teamsRef.current[0]?.id;
      if (!effectiveTeamId) {
        showToast('Primero creá un equipo en la pestaña Equipos');
        return;
      }

      const safeIdx = Math.min(Math.max(0, pointIndex), Math.max(0, unit.point_values.length - 1));
      const selectedPoints = unit.point_values[safeIdx] ?? unit.point_values[0] ?? 50;
      const startingClick = unit.starting_lines[safeIdx] ?? 1;
      const member: TeamMember = {
        instanceId: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        unitId: unit.id,
        unitCode: unit.unit_code,
        name: unit.name,
        expansionCode: unit.expansion_code,
        imageUrl: unit.image_url,
        selectedPoints,
        startingClick,
        keywords: unit.keywords,
        teamAbilities: unit.team_abilities,
        formats: unit.formats,
        isTeamUpCard: unit.is_team_up_card || undefined,
        isLegacyCard: unit.is_legacy_card || undefined,
      };
      setTeams((prev) =>
        prev.map((t) =>
          t.id === effectiveTeamId
            ? { ...t, members: [...t.members, member], updatedAt: new Date().toISOString() }
            : t
        )
      );
      // Silently hydrate keywords & teamAbilities when adding from HCUnits list view (which omits them!)
      if (!unit.is_custom && (unit.keywords.length === 0 || unit.team_abilities.length === 0)) {
        void clientFetchUnitDetail(unit.id)
          .then((detail) => {
            if (!detail) return;
            setTeams((prev) =>
              prev.map((t) =>
                t.id !== effectiveTeamId
                  ? t
                  : {
                      ...t,
                      members: t.members.map((m) =>
                        m.instanceId !== member.instanceId
                          ? m
                          : {
                              ...m,
                              keywords:
                                detail.keywords.length > 0 ? detail.keywords : m.keywords,
                              teamAbilities:
                                detail.team_abilities.length > 0
                                  ? detail.team_abilities
                                  : m.teamAbilities,
                            }
                      ),
                    }
              )
            );
          })
          .catch(() => {});
      }
      showToast(
        unit.is_team_up_card
          ? `🤝 Carta Team-Up ${unit.name} (${selectedPoints} pts) agregada al equipo`
          : unit.is_legacy_card
          ? `🏛️ Legacy Card ${unit.name} (${selectedPoints} pts) agregada al equipo`
          : `${unit.name} (${selectedPoints} pts) agregado al equipo`
      );
    },
    [showToast]
  );

  const removeMemberFromTeam = useCallback((teamId: string, instanceId: string) => {
    setTeams((prev) =>
      prev.map((t) =>
        t.id === teamId
          ? {
              ...t,
              members: t.members.filter((m) => m.instanceId !== instanceId),
              equipment: (t.equipment ?? []).map((eq) =>
                eq.assignedToInstanceId === instanceId
                  ? { ...eq, assignedToInstanceId: undefined }
                  : eq
              ),
              updatedAt: new Date().toISOString(),
            }
          : t
      )
    );
  }, []);

  const addSidelineToTeam = useCallback(
    (teamId: string, unit: Unit, pointIndex = 0) => {
      const targetExists = teamsRef.current.some((t) => t.id === teamId);
      const effectiveTeamId = targetExists ? teamId : teamsRef.current[0]?.id;
      if (!effectiveTeamId) return;

      const safeIdx = Math.min(Math.max(0, pointIndex), Math.max(0, unit.point_values.length - 1));
      const selectedPoints = unit.point_values[safeIdx] ?? unit.point_values[0] ?? 50;
      const startingClick = unit.starting_lines[safeIdx] ?? 1;
      const member: TeamMember = {
        instanceId: `sl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        unitId: unit.id,
        unitCode: unit.unit_code,
        name: unit.name,
        expansionCode: unit.expansion_code,
        imageUrl: unit.image_url,
        selectedPoints,
        startingClick,
        keywords: unit.keywords,
        teamAbilities: unit.team_abilities,
        formats: unit.formats,
        isTeamUpCard: unit.is_team_up_card || undefined,
        isLegacyCard: unit.is_legacy_card || undefined,
      };
      setTeams((prev) =>
        prev.map((t) =>
          t.id === effectiveTeamId
            ? {
                ...t,
                sideline: [...(t.sideline ?? []), member],
                updatedAt: new Date().toISOString(),
              }
            : t
        )
      );
      if (!unit.is_custom && (unit.keywords.length === 0 || unit.team_abilities.length === 0)) {
        void clientFetchUnitDetail(unit.id)
          .then((detail) => {
            if (!detail) return;
            setTeams((prev) =>
              prev.map((t) =>
                t.id !== effectiveTeamId
                  ? t
                  : {
                      ...t,
                      sideline: (t.sideline ?? []).map((m) =>
                        m.instanceId !== member.instanceId
                          ? m
                          : {
                              ...m,
                              keywords:
                                detail.keywords.length > 0 ? detail.keywords : m.keywords,
                              teamAbilities:
                                detail.team_abilities.length > 0
                                  ? detail.team_abilities
                                  : m.teamAbilities,
                            }
                      ),
                    }
              )
            );
          })
          .catch(() => {});
      }
      showToast(`${unit.name} agregado a Sideline (0 pts de equipo)`);
    },
    [showToast]
  );

  const removeSidelineFromTeam = useCallback((teamId: string, instanceId: string) => {
    setTeams((prev) =>
      prev.map((t) =>
        t.id === teamId
          ? {
              ...t,
              sideline: (t.sideline ?? []).filter((m) => m.instanceId !== instanceId),
              updatedAt: new Date().toISOString(),
            }
          : t
      )
    );
  }, []);

  const addEquipmentToTeam = useCallback(
    (teamId: string, item: Omit<TeamEquipment, 'id'>) => {
      const created: TeamEquipment = {
        ...item,
        id: `teq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      setTeams((prev) =>
        prev.map((t) =>
          t.id === teamId
            ? {
                ...t,
                equipment: [...(t.equipment ?? []), created],
                updatedAt: new Date().toISOString(),
              }
            : t
        )
      );
      showToast(
        `🎒 ${item.name} agregado (${item.freeCost ? 'Gratis 0 pts' : `${item.points} pts`})`
      );
    },
    [showToast]
  );

  const removeEquipmentFromTeam = useCallback((teamId: string, equipId: string) => {
    setTeams((prev) =>
      prev.map((t) =>
        t.id === teamId
          ? {
              ...t,
              equipment: (t.equipment ?? []).filter((e) => e.id !== equipId),
              updatedAt: new Date().toISOString(),
            }
          : t
      )
    );
  }, []);

  const toggleEquipmentFree = useCallback((teamId: string, equipId: string) => {
    setTeams((prev) =>
      prev.map((t) =>
        t.id === teamId
          ? {
              ...t,
              equipment: (t.equipment ?? []).map((e) =>
                e.id === equipId ? { ...e, freeCost: !e.freeCost } : e
              ),
              updatedAt: new Date().toISOString(),
            }
          : t
      )
    );
  }, []);

  const assignEquipmentToMember = useCallback(
    (teamId: string, equipId: string, memberInstanceId?: string) => {
      setTeams((prev) =>
        prev.map((t) =>
          t.id === teamId
            ? {
                ...t,
                equipment: (t.equipment ?? []).map((e) =>
                  e.id === equipId
                    ? { ...e, assignedToInstanceId: memberInstanceId || undefined }
                    : e
                ),
                updatedAt: new Date().toISOString(),
              }
            : t
        )
      );
    },
    []
  );

  const updateTeamEquipment = useCallback(
    (teamId: string, equipId: string, patch: Partial<TeamEquipment>) => {
      setTeams((prev) =>
        prev.map((t) =>
          t.id === teamId
            ? {
                ...t,
                equipment: (t.equipment ?? []).map((e) =>
                  e.id === equipId ? { ...e, ...patch } : e
                ),
                updatedAt: new Date().toISOString(),
              }
            : t
        )
      );
    },
    []
  );

  const updateTeamMeta = useCallback(
    (
      teamId: string,
      patch: Partial<Pick<SavedTeam, 'name' | 'pointLimit' | 'format' | 'notes'>>
    ) => {
      setTeams((prev) =>
        prev.map((t) =>
          t.id === teamId ? { ...t, ...patch, updatedAt: new Date().toISOString() } : t
        )
      );
    },
    []
  );

  const startTwoPlayerMatch = useCallback(
    (config: TwoPlayerMatchConfig) => {
      const now = new Date().toISOString();
      const durationSec = Math.max(5, config.timerMinutes ?? 50) * 60;
      const p1 = buildPlayerState(
        'p1',
        config.player1Name,
        config.player1TeamName,
        config.player1Members,
        config.pointLimit,
        config.player1Sideline ?? [],
        config.player1Equipment ?? []
      );
      const p2 = buildPlayerState(
        'p2',
        config.player2Name,
        config.player2TeamName,
        config.player2Members,
        config.pointLimit,
        config.player2Sideline ?? [],
        config.player2Equipment ?? []
      );
      const startingName = config.startingPlayerId === 'p1' ? p1.name : p2.name;
      const initialLog: MatchLogEntry[] = [
        {
          id: `log-${Date.now()}`,
          timestamp: now,
          turn: 1,
          playerName: startingName,
          category: 'turn',
          message:
            config.initialLogMessage ||
            `Inicio de partida (${config.pointLimit} pts). Empieza ${startingName} · Turno 1.`,
        },
      ];

      const session: MatchSession = {
        version: 3,
        sessionId: `match-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        teamName: `${p1.teamName} vs ${p2.teamName}`,
        pointLimit: config.pointLimit,
        turnNumber: 1,
        activePlayerId: config.startingPlayerId,
        phase: 'beginning',
        actionsUsedThisTurn: 0,
        players: [p1, p2],
        mapObjects: createDefaultMatchMapObjects(),
        log: initialLog,
        myVictoryPoints: 0,
        opponentVictoryPoints: 0,
        opponentEntries: [],
        timerSecondsRemaining: durationSec,
        timerDurationSeconds: durationSec,
        units: p1.units,
        updatedAt: now,
      };
      setMatchSession(session);
      showToast(`Partida iniciada: ${p1.name} vs ${p2.name}`);
    },
    [showToast]
  );

  const startMatchFromTeam = useCallback(
    (team: SavedTeam) => {
      startTwoPlayerMatch({
        player1Name: 'Jugador 1',
        player1TeamName: team.name,
        player1Members: team.members,
        player1Sideline: team.sideline ?? [],
        player1Equipment: team.equipment ?? [],
        player2Name: 'Jugador 2',
        player2TeamName: 'Fuerza Rival',
        player2Members: [],
        pointLimit: team.pointLimit,
        startingPlayerId: 'p1',
        timerMinutes: 50,
        initialLogMessage: `Partida iniciada con "${team.name}" (${team.pointLimit} pts). Podés cargar las figuras del Jugador 2 desde el menú de mesa.`,
      });
    },
    [startTwoPlayerMatch]
  );

  const updateMatchSession = useCallback((updater: (prev: MatchSession) => MatchSession) => {
    setMatchSession((prev) => {
      if (!prev) return prev;
      return { ...updater(prev), updatedAt: new Date().toISOString() };
    });
  }, []);

  const clearMatchSession = useCallback(() => {
    setMatchSession(null);
    showToast('Partida finalizada');
  }, [showToast]);

  const setUnitPhoto = useCallback(
    (unitId: string, dataOrUrl: string) => {
      setCustomPhotos((prev) => {
        const next = { ...prev };
        if (!dataOrUrl) {
          delete next[unitId];
        } else {
          next[unitId] = dataOrUrl;
        }
        return next;
      });
      showToast(dataOrUrl ? 'Foto real guardada para esta figura' : 'Foto restaurada');
    },
    [showToast]
  );

  const saveCustomUnit = useCallback(
    (unit: Unit) => {
      const stamped: Unit = {
        ...unit,
        is_custom: true,
        updated_at: new Date().toISOString().slice(0, 10),
      };
      setCustomUnits((prev) => {
        const idx = prev.findIndex((u) => u.id === stamped.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = stamped;
          return copy;
        }
        return [stamped, ...prev];
      });
      showToast(`Figura emulada "${stamped.name}" guardada`);
    },
    [showToast]
  );

  const deleteCustomUnit = useCallback(
    (unitId: string) => {
      setCustomUnits((prev) => prev.filter((u) => u.id !== unitId));
      showToast('Figura emulada eliminada');
    },
    [showToast]
  );

  const getLocalUnit = useCallback((unitId: string): Unit | null => {
    const key = unitId.toLowerCase();
    const custom = customUnitsRef.current.find(
      (u) => u.id.toLowerCase() === key || u.unit_code.toLowerCase() === key
    );
    if (custom) return custom;

    const cache = offlineCacheRef.current;
    if (cache[unitId]) return cache[unitId];
    if (cache[key]) return cache[key];
    for (const u of Object.values(cache)) {
      if (u.id.toLowerCase() === key || u.unit_code.toLowerCase() === key) {
        return u;
      }
    }
    return null;
  }, []);

  const toggleOwnedUnit = useCallback(
    (unitId: string, unitName?: string) => {
      const exists = ownedRef.current.includes(unitId);
      setOwnedUnitIds((prev) =>
        prev.includes(unitId) ? prev.filter((id) => id !== unitId) : [...prev, unitId]
      );
      showToast(
        exists
          ? `${unitName ?? 'Figura'} quitada de Mi Maletín`
          : `${unitName ?? 'Figura'} agregada a Mi Maletín`
      );
    },
    [showToast]
  );

  const toggleFavoriteUnit = useCallback(
    (unitId: string, unitName?: string) => {
      const exists = favRef.current.includes(unitId);
      setFavoriteUnitIds((prev) =>
        prev.includes(unitId) ? prev.filter((id) => id !== unitId) : [...prev, unitId]
      );
      showToast(
        exists
          ? `${unitName ?? 'Figura'} quitada de Favoritas`
          : `${unitName ?? 'Figura'} guardada en Favoritas`
      );
    },
    [showToast]
  );

  const toggleCompareUnit = useCallback(
    (unitId: string, unitName?: string) => {
      const prev = compareRef.current;
      if (prev.includes(unitId)) {
        setCompareUnitIds(prev.filter((id) => id !== unitId));
        return;
      }
      if (prev.length >= 2) {
        setCompareUnitIds([prev[1], unitId]);
        showToast(`Comparando con ${unitName ?? unitId} (reemplazó la 1ra selección)`);
        return;
      }
      setCompareUnitIds([...prev, unitId]);
      showToast(`${unitName ?? 'Figura'} agregada al comparador (${prev.length + 1}/2)`);
    },
    [showToast]
  );

  const clearCompareUnits = useCallback(() => {
    setCompareUnitIds([]);
  }, []);

  const cacheUnitOffline = useCallback((unit: Unit) => {
    if (!unit.dial || unit.dial.length === 0 || unit.is_custom) return;
    setOfflineUnitCache((prev) => {
      const existing = prev[unit.id];
      // Prevent unnecessary state updates & infinite render loops while allowing schema upgrades
      const existingSpPowersCount = (existing?.special_powers ?? []).reduce(
        (n, sp) => n + (sp.powers?.length ?? 0),
        0
      );
      const nextSpPowersCount = (unit.special_powers ?? []).reduce(
        (n, sp) => n + (sp.powers?.length ?? 0),
        0
      );
      if (
        existing &&
        existing.dial.length === unit.dial.length &&
        existing.updated_at === unit.updated_at &&
        existing.name === unit.name &&
        existingSpPowersCount === nextSpPowersCount &&
        (existing.associated_cards?.length ?? 0) === (unit.associated_cards?.length ?? 0)
      ) {
        return prev;
      }

      const protectedIds = new Set<string>();
      for (const t of teamsRef.current) {
        for (const m of t.members) protectedIds.add(m.unitId.toLowerCase());
      }
      const m = matchRef.current;
      if (m?.players) {
        for (const p of m.players) {
          for (const u of p.units) protectedIds.add(u.unitId.toLowerCase());
        }
      }
      protectedIds.add(unit.id.toLowerCase());

      return pruneOfflineCache({ ...prev, [unit.id]: unit }, protectedIds);
    });
  }, []);

  const cacheTeamUnitsOffline = useCallback(
    async (team: SavedTeam): Promise<number> => {
      const uniqueIds = Array.from(new Set(team.members.map((m) => m.unitId)));
      if (uniqueIds.length === 0) return 0;

      const results = await Promise.all(
        uniqueIds.map((id) => {
          const localCustom = customUnitsRef.current.find((u) => u.id === id);
          if (localCustom) return Promise.resolve(localCustom);
          return clientFetchUnitDetail(id).catch(() => null);
        })
      );

      const loaded: Record<string, Unit> = {};
      let count = 0;
      for (const u of results) {
        if (u && u.dial && u.dial.length > 0) {
          if (!u.is_custom) loaded[u.id] = u;
          count++;
        }
      }

      if (Object.keys(loaded).length > 0) {
        setOfflineUnitCache((prev) => ({ ...prev, ...loaded }));
      }
      if (count > 0) {
        showToast(`Modo Torneo Offline: ${count} dial(es) listos en tu dispositivo`);
      }
      return count;
    },
    [showToast]
  );

  const isTeamCachedOffline = useCallback(
    (team: SavedTeam): boolean => {
      if (team.members.length === 0) return false;
      return team.members.every((m) => {
        if (customUnits.some((u) => u.id === m.unitId && u.dial.length > 0)) return true;
        return Boolean(offlineUnitCache[m.unitId]?.dial?.length);
      });
    },
    [offlineUnitCache, customUnits]
  );

  const exportUserData = useCallback((): string => {
    return JSON.stringify(
      {
        app: 'clixhub-es',
        version: 2,
        exportedAt: new Date().toISOString(),
        langMode,
        teams,
        customUnits,
        ownedUnitIds,
        favoriteUnitIds,
        customPhotos,
      },
      null,
      2
    );
  }, [langMode, teams, customUnits, ownedUnitIds, favoriteUnitIds, customPhotos]);

  const importUserData = useCallback(
    (rawJson: string): boolean => {
      try {
        const parsed = JSON.parse(rawJson);
        if (!parsed || typeof parsed !== 'object') return false;
        if (parsed.langMode === 'es' || parsed.langMode === 'en' || parsed.langMode === 'dual') {
          setLangModeState(parsed.langMode);
        }
        if (Array.isArray(parsed.teams)) {
          setTeams(parsed.teams);
          setActiveTeamId(parsed.teams[0]?.id ?? null);
        }
        if (Array.isArray(parsed.customUnits)) {
          setCustomUnits(parsed.customUnits);
        }
        if (Array.isArray(parsed.ownedUnitIds)) {
          setOwnedUnitIds(parsed.ownedUnitIds.map(String));
        }
        if (Array.isArray(parsed.favoriteUnitIds)) {
          setFavoriteUnitIds(parsed.favoriteUnitIds.map(String));
        }
        if (parsed.customPhotos && typeof parsed.customPhotos === 'object') {
          setCustomPhotos(parsed.customPhotos);
        }
        showToast('Backup restaurado correctamente');
        return true;
      } catch {
        showToast('El archivo de backup no es válido');
        return false;
      }
    },
    [showToast]
  );

  const contextValue = useMemo<AppContextValue>(
    () => ({
      hydrated,
      langMode,
      setLangMode,
      explorerState,
      setExplorerState,
      teams,
      activeTeamId,
      setActiveTeamId,
      createTeam,
      importTeam,
      deleteTeam,
      addUnitToTeam,
      removeMemberFromTeam,
      addSidelineToTeam,
      removeSidelineFromTeam,
      addEquipmentToTeam,
      removeEquipmentFromTeam,
      toggleEquipmentFree,
      assignEquipmentToMember,
      updateTeamEquipment,
      updateTeamMeta,
      matchSession,
      startMatchFromTeam,
      startTwoPlayerMatch,
      updateMatchSession,
      clearMatchSession,
      matchHistory,
      addMatchHistoryRecord,
      deleteMatchHistoryRecord,
      customPhotos,
      setUnitPhoto,
      customUnits,
      saveCustomUnit,
      deleteCustomUnit,
      getLocalUnit,
      ownedUnitIds,
      toggleOwnedUnit,
      favoriteUnitIds,
      toggleFavoriteUnit,
      compareUnitIds,
      toggleCompareUnit,
      clearCompareUnits,
      offlineUnitCache,
      cacheUnitOffline,
      cacheTeamUnitsOffline,
      isTeamCachedOffline,
      exportUserData,
      importUserData,
      toast,
      showToast,
    }),
    [
      hydrated,
      langMode,
      setLangMode,
      explorerState,
      setExplorerState,
      teams,
      activeTeamId,
      createTeam,
      importTeam,
      deleteTeam,
      addUnitToTeam,
      removeMemberFromTeam,
      addSidelineToTeam,
      removeSidelineFromTeam,
      addEquipmentToTeam,
      removeEquipmentFromTeam,
      toggleEquipmentFree,
      assignEquipmentToMember,
      updateTeamEquipment,
      updateTeamMeta,
      matchSession,
      startMatchFromTeam,
      startTwoPlayerMatch,
      updateMatchSession,
      clearMatchSession,
      matchHistory,
      addMatchHistoryRecord,
      deleteMatchHistoryRecord,
      customPhotos,
      setUnitPhoto,
      customUnits,
      saveCustomUnit,
      deleteCustomUnit,
      getLocalUnit,
      ownedUnitIds,
      toggleOwnedUnit,
      favoriteUnitIds,
      toggleFavoriteUnit,
      compareUnitIds,
      toggleCompareUnit,
      clearCompareUnits,
      offlineUnitCache,
      cacheUnitOffline,
      cacheTeamUnitsOffline,
      isTeamCachedOffline,
      exportUserData,
      importUserData,
      toast,
      showToast,
    ]
  );

  return <AppContext.Provider value={contextValue}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp debe usarse dentro de AppProvider');
  return ctx;
}
