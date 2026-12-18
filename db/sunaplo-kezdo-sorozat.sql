-- ============================================================================
-- Sunaplo: KEZDO SOROZAT (a naplo elotti napok)
--
-- Miert: a sorozat szamolt ertek, nincs tarolva. Az app visszafele lepked a
-- napokon, amig talal bejegyzest. Aki mashol (papiron, masik appban) mar
-- gyujtott napokat, az igy nullarol indulna. Ez a ket oszlop egy HORGONYT ad:
-- a kezdo_sorozat_nap napjan a sorozat eppen kezdo_sorozat volt.
--
-- A lanc ettol nem lesz torhetetlen: ha a horgony utan kimarad egy nap, a
-- sorozat ugyanugy nullazodik, mint barki masnal. Az eltolas csak addig szamit,
-- amig a napok megszakitas nelkul kovetik egymast.
--
-- A kliens ezt az erteket SOHA nem kuldi vissza (a szinkron profil-PATCH-e nem
-- nyul hozza), tehat egy telefonon vegzett beallitas-mentes nem torli le.
--
-- Futtatas: Supabase -> SQL Editor -> beillesztes -> Run. Ujrafuthato.
-- ============================================================================

alter table suni_fiokok add column if not exists kezdo_sorozat integer not null default 0;
alter table suni_fiokok add column if not exists kezdo_sorozat_nap date;

-- ----------------------------------------------------------------------------
-- BEALLITAS. A cimet ird be az ide-a-cim helyere (ez a fajl a nyilvanos repoba
-- kerul, ezert nincs benne valodi email). Az ertek 17, a horgony a MAI nap:
-- vagyis ma a sorozat 17, holnap 18, ha holnap is naplóz.
-- ----------------------------------------------------------------------------
update suni_fiokok
   set kezdo_sorozat = 17,
       kezdo_sorozat_nap = current_date
 where lower(email) = lower('ide-a-cim');

-- ELLENORZES. Az erintett sornak 17-et es a mai datumot kell mutatnia, a
-- tobbinek 0-t es ures datumot. Ha az update 0 sort erintett, a cim nem egyezik:
-- a tabla email oszlopa pontosan azt tartalmazza, amivel regisztraltak.
select email, kezdo_sorozat, kezdo_sorozat_nap
  from suni_fiokok
 order by kezdo_sorozat desc, email;
