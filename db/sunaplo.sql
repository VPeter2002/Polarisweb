-- ============================================================================
-- Sunaplo: fiokok es szerveroldali naplo
-- Futtatas: Supabase -> SQL Editor -> beillesztes -> Run. Ujrafuttathato.
--
-- Minden tablat CSAK a szerver er el a service_role kulccsal (a bongeszo soha).
-- Ezert RLS be van kapcsolva es NINCS egyetlen policy sem: igy ha valaha
-- kiszivarogna az anon kulcs, ezek a tablak akkor sem olvashatok.
-- ============================================================================

create extension if not exists pgcrypto;

-- --- fiok ------------------------------------------------------------------
create table if not exists suni_fiokok (
  id                uuid primary key default gen_random_uuid(),
  email             text not null unique,
  nev               text,
  avatar            text,
  celok             jsonb not null default '{"kcal":2200,"p":140,"c":250,"f":70}'::jsonb,
  beallitasok       jsonb not null default '{"remEve":true,"remStreak":true,"wHide":false}'::jsonb,
  xp                integer not null default 0,
  jelvenyek         jsonb not null default '[]'::jsonb,
  -- a leiratkozas egy kattintas a levelbol, jelszo nelkul: ezert sajat token
  leiratkozas_token text not null default encode(gen_random_bytes(16), 'hex'),
  level_kikapcsolva boolean not null default false,
  utolso_level      date,              -- naponta legfeljebb egy emlekezteto
  aktiv             boolean not null default true,
  letrehozva        timestamptz not null default now(),
  utolso_belepes    timestamptz
);

-- --- belepes e-mailre kuldott kodddal (nincs jelszo) ------------------------
create table if not exists suni_belepokodok (
  id           bigint generated always as identity primary key,
  email        text not null,
  kod          text not null,
  lejar        timestamptz not null,
  felhasznalva boolean not null default false,
  probalkozas  integer not null default 0,
  created_at   timestamptz not null default now()
);
create index if not exists suni_belepokodok_email_idx
  on suni_belepokodok (email, created_at desc);

create table if not exists suni_sessionok (
  token      text primary key,
  fiok_id    uuid not null references suni_fiokok(id) on delete cascade,
  lejar      timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists suni_sessionok_fiok_idx on suni_sessionok (fiok_id);

-- --- naplo -----------------------------------------------------------------
-- Az eid-t a telefon adja, ezert ugyanaz a bejegyzes ketszer feltoltve is egy
-- sor marad. A torles nem DELETE, hanem torolve=true, kulonben a masik eszkoz
-- a kovetkezo szinkronnal visszahozna.
create table if not exists suni_naplo (
  fiok_id   uuid not null references suni_fiokok(id) on delete cascade,
  eid       text not null,
  nap       date not null,
  etkezes   text,
  nev       text,
  gramm     numeric,
  kcal      numeric,
  p         numeric,
  c         numeric,
  f         numeric,
  forras    text,
  torolve   boolean not null default false,
  frissitve timestamptz not null default now(),
  primary key (fiok_id, eid)
);
create index if not exists suni_naplo_frissitve_idx on suni_naplo (fiok_id, frissitve desc);
create index if not exists suni_naplo_nap_idx       on suni_naplo (fiok_id, nap);

create table if not exists suni_suly (
  fiok_id   uuid not null references suni_fiokok(id) on delete cascade,
  nap       date not null,
  kg        numeric,
  torolve   boolean not null default false,
  frissitve timestamptz not null default now(),
  primary key (fiok_id, nap)
);
create index if not exists suni_suly_frissitve_idx on suni_suly (fiok_id, frissitve desc);

-- sajat etelek es receptek (a telefon state.own tombje)
create table if not exists suni_sajat_etelek (
  fiok_id   uuid not null references suni_fiokok(id) on delete cascade,
  oid       text not null,
  adat      jsonb not null,
  torolve   boolean not null default false,
  frissitve timestamptz not null default now(),
  primary key (fiok_id, oid)
);
create index if not exists suni_sajat_frissitve_idx on suni_sajat_etelek (fiok_id, frissitve desc);

-- --- a kimeno emlekezteto-levelek naploja ----------------------------------
-- Ez nem dekoracio: enelkul egy ketszer lefuto cron ketszer irna ra ugyanarra
-- a napra, es nem lehetne utolag megmondani, mi ment ki.
create table if not exists suni_levelek (
  id        bigint generated always as identity primary key,
  fiok_id   uuid not null references suni_fiokok(id) on delete cascade,
  nap       date not null,
  csoport   text not null,
  szoveg    text,
  kuldve    timestamptz not null default now()
);
create unique index if not exists suni_levelek_nap_idx on suni_levelek (fiok_id, nap);

-- --- RLS: nincs policy, csak a service_role fer hozza -----------------------
alter table suni_fiokok       enable row level security;
alter table suni_belepokodok  enable row level security;
alter table suni_sessionok    enable row level security;
alter table suni_naplo        enable row level security;
alter table suni_suly         enable row level security;
alter table suni_sajat_etelek enable row level security;
alter table suni_levelek      enable row level security;
