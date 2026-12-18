-- ============================================================================
-- Sunaplo: napi KET emlekezteto-level (reggel + este)
--
-- Eddig a suni_levelek tablan (fiok, nap) paron allt egyedi index, ezert egy
-- fiok naponta egyetlen levelet kaphatott. A sav oszloppal a nap ket reszre
-- valik, es a vedelem megmarad: egy savban tovabbra is pontosan egy level mehet
-- ki, barhanyszor fut le a kuldo.
--
-- Futtatas: Supabase -> SQL Editor -> beillesztes -> Run. Ujrafuthato.
-- ============================================================================

alter table suni_levelek add column if not exists sav text not null default 'este';

-- A regi index a (fiok, nap) part vedte: ez akadalyozna meg a masodik levelet.
drop index if exists suni_levelek_nap_idx;
create unique index if not exists suni_levelek_nap_sav_idx
  on suni_levelek (fiok_id, nap, sav);

-- ELLENORZES. Az elso lekerdezesben a suni_levelek_nap_sav_idx-nek szerepelnie
-- kell, a regi suni_levelek_nap_idx-nek pedig NEM.
select indexname from pg_indexes where tablename = 'suni_levelek' order by indexname;

-- A masodik azt mutatja, hany level ment eddig savonkent. A regi sorok mind
-- 'este' savot kapnak (ez az alapertelmezes), ami helyes: eddig este ment.
select sav, count(*) db from suni_levelek group by sav order by sav;
