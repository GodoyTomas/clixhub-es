-- =====================================================================
-- ClixHub ES — Esquema PostgreSQL para Supabase
-- Ejecutar en Supabase SQL Editor para habilitar base de datos en la nube,
-- búsqueda full-text, caché global de traducciones y storage de fotos reales.
-- =====================================================================

create extension if not exists "pgcrypto";
create extension if not exists "pg_trgm";

-- 1. Expansiones / Sets
create table if not exists public.expansions (
  id text primary key,
  code text not null unique,
  name text not null,
  universe text not null check (universe in ('Marvel', 'DC', 'Indy', 'Other')),
  release_date date,
  formats text[] not null default '{}',
  unit_count integer not null default 0,
  accent_color text default '#38bdf8',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Unidades / Figuras
create table if not exists public.units (
  id text primary key,
  unit_code text not null unique,
  expansion_id text not null references public.expansions(id) on delete cascade,
  expansion_code text not null,
  expansion_name text not null,
  collector_number text not null,
  name text not null,
  real_name text,
  universe text not null check (universe in ('Marvel', 'DC', 'Indy', 'Other')),
  rarity text not null,
  point_values integer[] not null default '{}',
  starting_lines integer[] not null default '{1}',
  range integer not null default 0,
  targets integer not null default 1,
  base_size text not null default 'single',
  combat_symbols jsonb not null default '{}'::jsonb,
  keywords text[] not null default '{}',
  team_abilities text[] not null default '{}',
  improved_abilities jsonb not null default '[]'::jsonb,
  traits jsonb not null default '[]'::jsonb,
  special_powers jsonb not null default '[]'::jsonb,
  dial jsonb not null default '[]'::jsonb,
  formats text[] not null default '{}',
  image_url text not null default '',
  sculpt_photo_note text,
  card_image_url text,
  source_url text,
  source_hash text,
  search_vector tsvector generated always as (
    setweight(to_tsvector('spanish', coalesce(name, '')), 'A') ||
    setweight(to_tsvector('spanish', coalesce(real_name, '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(unit_code, '') || ' ' || coalesce(expansion_name, '')), 'B') ||
    setweight(to_tsvector('simple', array_to_string(keywords, ' ')), 'B')
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_units_search on public.units using gin (search_vector);
create index if not exists idx_units_expansion on public.units (expansion_id);
create index if not exists idx_units_keywords on public.units using gin (keywords);
create index if not exists idx_units_formats on public.units using gin (formats);
create index if not exists idx_units_name_trgm on public.units using gin (name gin_trgm_ops);

-- 3. PAC (Powers and Abilities Card — 48 poderes estándar)
create table if not exists public.pac_powers (
  id text primary key,
  slot text not null check (slot in ('speed', 'attack', 'defense', 'damage')),
  color text not null,
  name_en text not null,
  name_es text not null,
  action_type text,
  summary_es text not null,
  description_en text not null,
  description_es text not null,
  version text not null default '2025.1',
  updated_at timestamptz not null default now()
);

-- 4. Secciones de Reglamento Comprensivo, Keyphrases y Formatos
create table if not exists public.rules_sections (
  id text primary key,
  category text not null,
  section_number text not null,
  title_en text not null,
  title_es text not null,
  summary_es text not null,
  content_en text not null,
  content_es text not null,
  keywords text[] not null default '{}',
  version text not null default '2025.1',
  source_hash text,
  updated_at timestamptz not null default now()
);

create index if not exists idx_rules_keywords on public.rules_sections using gin (keywords);

-- 5. Caché Global de Traducciones (Híbrido IA + Revisión Comunitaria)
create table if not exists public.translations_cache (
  text_hash text primary key,
  source_text text not null,
  translated_text text not null,
  context_type text not null default 'ability', -- trait | special_power | rule
  provider text not null default 'gemini',
  is_verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. Equipos guardados en la nube (opcional si el usuario activa sync)
create table if not exists public.saved_teams (
  id uuid primary key default gen_random_uuid(),
  share_code text unique,
  name text not null,
  format text not null default 'Modern',
  point_limit integer not null default 300,
  members jsonb not null default '[]'::jsonb,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. Registro de Sincronizaciones Automáticas (Unidades, Fotos y Reglas WizKids)
create table if not exists public.sync_logs (
  id uuid primary key default gen_random_uuid(),
  job_type text not null check (job_type in ('units', 'rules', 'pac', 'images')),
  status text not null check (status in ('success', 'partial', 'failed')),
  source_url text,
  source_version text,
  source_hash text,
  items_added integer not null default 0,
  items_updated integer not null default 0,
  details jsonb not null default '{}'::jsonb,
  executed_at timestamptz not null default now()
);

-- Seguridad RLS: Lectura pública del catálogo y reglas; escritura mediante Service Role
alter table public.expansions enable row level security;
alter table public.units enable row level security;
alter table public.pac_powers enable row level security;
alter table public.rules_sections enable row level security;
alter table public.translations_cache enable row level security;
alter table public.saved_teams enable row level security;
alter table public.sync_logs enable row level security;

drop policy if exists "Lectura pública expansions" on public.expansions;
create policy "Lectura pública expansions" on public.expansions for select using (true);

drop policy if exists "Lectura pública units" on public.units;
create policy "Lectura pública units" on public.units for select using (true);

drop policy if exists "Lectura pública pac_powers" on public.pac_powers;
create policy "Lectura pública pac_powers" on public.pac_powers for select using (true);

drop policy if exists "Lectura pública rules_sections" on public.rules_sections;
create policy "Lectura pública rules_sections" on public.rules_sections for select using (true);

drop policy if exists "Lectura pública translations_cache" on public.translations_cache;
create policy "Lectura pública translations_cache" on public.translations_cache for select using (true);

drop policy if exists "Lectura pública sync_logs" on public.sync_logs;
create policy "Lectura pública sync_logs" on public.sync_logs for select using (true);

-- Bucket público para almacenar fotos reales de figuras (sculpts)
insert into storage.buckets (id, name, public)
values ('figure-photos', 'figure-photos', true)
on conflict (id) do nothing;
