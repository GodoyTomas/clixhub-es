'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  FormatLegality,
  LanguageMode,
  MatchSession,
  SavedTeam,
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
  sortBy: 'number',
  showFilters: false,
  visibleCount: 36,
  cachedUnits: null,
  cachedKey: null,
  globalSearchActive: false,
  scrollY: 0,
};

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
  deleteTeam: (id: string) => void;
  addUnitToTeam: (teamId: string, unit: Unit, pointIndex?: number) => void;
  removeMemberFromTeam: (teamId: string, instanceId: string) => void;
  updateTeamMeta: (teamId: string, patch: Partial<Pick<SavedTeam, 'name' | 'pointLimit' | 'format' | 'notes'>>) => void;
  matchSession: MatchSession | null;
  startMatchFromTeam: (team: SavedTeam) => void;
  updateMatchSession: (updater: (prev: MatchSession) => MatchSession) => void;
  clearMatchSession: () => void;
  customPhotos: Record<string, string>;
  setUnitPhoto: (unitId: string, dataOrUrl: string) => void;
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
};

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
    },
  ],
  notes: 'Equipo Temático Avengers con figuras reales de AV60.',
  createdAt: '2026-12-01T12:00:00Z',
  updatedAt: '2026-12-01T12:00:00Z',
};

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [langMode, setLangModeState] = useState<LanguageMode>('es');
  const [explorerState, setExplorerState] = useState<ExplorerPersistedState>(
    DEFAULT_EXPLORER_STATE
  );
  const [teams, setTeams] = useState<SavedTeam[]>([DEFAULT_TEAM]);
  const [activeTeamId, setActiveTeamId] = useState<string | null>(DEFAULT_TEAM.id);
  const [matchSession, setMatchSession] = useState<MatchSession | null>(null);
  const [customPhotos, setCustomPhotos] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  // Hydrate from localStorage
  useEffect(() => {
    try {
      const savedLang = localStorage.getItem(STORAGE_KEYS.LANG) as LanguageMode | null;
      if (savedLang === 'es' || savedLang === 'en' || savedLang === 'dual') {
        setLangModeState(savedLang);
      }

      const savedTeamsRaw = localStorage.getItem(STORAGE_KEYS.TEAMS);
      if (savedTeamsRaw) {
        const parsed: SavedTeam[] = JSON.parse(savedTeamsRaw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setTeams(parsed);
          setActiveTeamId(parsed[0].id);
        }
      }

      const savedMatchRaw = localStorage.getItem(STORAGE_KEYS.MATCH);
      if (savedMatchRaw) {
        setMatchSession(JSON.parse(savedMatchRaw));
      }

      const savedPhotosRaw = localStorage.getItem(STORAGE_KEYS.PHOTOS);
      if (savedPhotosRaw) {
        setCustomPhotos(JSON.parse(savedPhotosRaw));
      }

      const savedExplorerRaw = sessionStorage.getItem(STORAGE_KEYS.EXPLORER);
      if (savedExplorerRaw) {
        const parsed = JSON.parse(savedExplorerRaw);
        if (parsed && typeof parsed === 'object') {
          setExplorerState((prev) => ({
            ...prev,
            ...parsed,
            // Preserve in-memory cachedUnits if already loaded during SPA navigation
            cachedUnits: prev.cachedUnits,
            cachedKey: prev.cachedKey,
          }));
        }
      }
    } catch {
      // ignore localStorage/sessionStorage parse errors
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      const { cachedUnits: _omitUnits, cachedKey: _omitKey, ...serializable } = explorerState;
      sessionStorage.setItem(STORAGE_KEYS.EXPLORER, JSON.stringify(serializable));
    } catch {}
  }, [explorerState, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEYS.LANG, langMode);
    } catch {}
  }, [langMode, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEYS.TEAMS, JSON.stringify(teams));
    } catch {}
  }, [teams, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      if (matchSession) {
        localStorage.setItem(STORAGE_KEYS.MATCH, JSON.stringify(matchSession));
      } else {
        localStorage.removeItem(STORAGE_KEYS.MATCH);
      }
    } catch {}
  }, [matchSession, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEYS.PHOTOS, JSON.stringify(customPhotos));
    } catch {}
  }, [customPhotos, hydrated]);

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

  const deleteTeam = useCallback(
    (id: string) => {
      setTeams((prev) => {
        const next = prev.filter((t) => t.id !== id);
        if (activeTeamId === id) {
          setActiveTeamId(next[0]?.id ?? null);
        }
        return next;
      });
      showToast('Equipo eliminado');
    },
    [activeTeamId, showToast]
  );

  const addUnitToTeam = useCallback(
    (teamId: string, unit: Unit, pointIndex = 0) => {
      const selectedPoints = unit.point_values[pointIndex] ?? unit.point_values[0] ?? 50;
      const startingClick = unit.starting_lines[pointIndex] ?? 1;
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
      };
      setTeams((prev) =>
        prev.map((t) =>
          t.id === teamId
            ? { ...t, members: [...t.members, member], updatedAt: new Date().toISOString() }
            : t
        )
      );
      showToast(`${unit.name} (${selectedPoints} pts) agregado al equipo`);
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
              updatedAt: new Date().toISOString(),
            }
          : t
      )
    );
  }, []);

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

  const startMatchFromTeam = useCallback(
    (team: SavedTeam) => {
      const session: MatchSession = {
        teamName: team.name,
        turnNumber: 1,
        myVictoryPoints: 0,
        opponentVictoryPoints: 0,
        timerSecondsRemaining: 50 * 60,
        timerDurationSeconds: 50 * 60,
        units: team.members.map((m) => ({
          instanceId: m.instanceId,
          unitId: m.unitId,
          name: m.name,
          points: m.selectedPoints,
          startingClick: m.startingClick,
          currentClick: m.startingClick,
          actionTokens: 0,
          isKO: false,
        })),
        updatedAt: new Date().toISOString(),
      };
      setMatchSession(session);
      showToast(`Partida iniciada con "${team.name}"`);
    },
    [showToast]
  );

  const updateMatchSession = useCallback((updater: (prev: MatchSession) => MatchSession) => {
    setMatchSession((prev) => {
      if (!prev) return prev;
      return { ...updater(prev), updatedAt: new Date().toISOString() };
    });
  }, []);

  const clearMatchSession = useCallback(() => {
    setMatchSession(null);
    showToast('Partida reiniciada');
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

  return (
    <AppContext.Provider
      value={{
        hydrated,
        langMode,
        setLangMode,
        explorerState,
        setExplorerState,
        teams,
        activeTeamId,
        setActiveTeamId,
        createTeam,
        deleteTeam,
        addUnitToTeam,
        removeMemberFromTeam,
        updateTeamMeta,
        matchSession,
        startMatchFromTeam,
        updateMatchSession,
        clearMatchSession,
        customPhotos,
        setUnitPhoto,
        toast,
        showToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp debe usarse dentro de AppProvider');
  return ctx;
}
