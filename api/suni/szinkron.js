// POST { token, ota, napok?, suly?, sajat?, profil? } -> a szerver valtozasai.
//
// A naplo szinkronja NAP-granularitasu, nem tetel-granularitasu: a telefon egy
// egesz napot kuld fel, a szerver pedig azt a napot cserelí le. Igy a TORLES is
// atmegy (ami nincs a listaban, az torolve=true lesz), anelkul hogy a kliensnek
// sirkoveket kellene nyilvantartania.
//
// Utkozes: ha a szerveren frissebb az adott nap, mint amire a kliens epitett,
// akkor a feltoltest ELDOBJUK arra a napra, es a lehuzas irja felul a klienst.
// Ket eszkoz ugyanazt a napot egy percen belul szerkesztve veszithet egy edicíót:
// ket felhasznalonal ez elfogadhato, es a naplo nem veszik el, csak visszaall.
const { sb, fiokFromToken, json, fail, cors } = require('../_lib/suni');

const MAX_NAP_EGY_KERESBEN = 60;
const MAX_TETEL_NAPONTA = 80;

function szam(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}
function szoveg(v, max) {
  return String(v == null ? '' : v).slice(0, max);
}
function napKulcsOk(k) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(k));
}
// A PostgREST `in.(a,b)` listajaban a vesszo ELVALASZTO, tehat az ertekeket nem
// szabad vakon URL-kodolni. Helyette szuk karakterkeszletre szurunk: ami nem fer
// bele, az ki sem kerul a lekerdezesbe.
function eidOk(e) {
  return /^[A-Za-z0-9_-]{1,40}$/.test(String(e));
}

module.exports = async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
  try {
    const body = req.body || {};
    const fiok = await fiokFromToken(body.token);
    if (!fiok) return json(res, 401, { error: 'Lejart a belepes, jelentkezz be ujra.' });

    const most = new Date().toISOString();
    const ota = body.ota && !Number.isNaN(Date.parse(body.ota)) ? new Date(body.ota).toISOString() : '1970-01-01T00:00:00Z';
    const eldobott = [];

    /* ---- 1. feltoltes: napok ---- */
    const napok = body.napok && typeof body.napok === 'object' ? body.napok : {};
    const kulcsok = Object.keys(napok).filter(napKulcsOk).slice(0, MAX_NAP_EGY_KERESBEN);
    for (const kulcs of kulcsok) {
      const nap = napok[kulcs] || {};
      const tetelek = Array.isArray(nap.tetelek) ? nap.tetelek.slice(0, MAX_TETEL_NAPONTA) : [];

      // a szerver allapota ezen a napon
      const meglevo = await sb(
        `suni_naplo?fiok_id=eq.${fiok.id}&nap=eq.${kulcs}&select=eid,frissitve`
      );
      const szerverLeg = (meglevo || []).reduce(
        (m, r) => Math.max(m, Date.parse(r.frissitve) || 0), 0
      );
      const kliensAlap = Date.parse(nap.alap || nap.frissitve || 0) || 0;
      if (szerverLeg && kliensAlap && szerverLeg > kliensAlap) {
        eldobott.push(kulcs);          // a szerver frissebb: a lehuzas dont
        continue;
      }

      const tisztaTetelek = tetelek.filter((t) => eidOk(t && t.eid));
      const ujEidk = new Set(tisztaTetelek.map((t) => String(t.eid)));
      const torlendo = (meglevo || []).map((r) => r.eid).filter((e) => eidOk(e) && !ujEidk.has(e));
      if (torlendo.length) {
        await sb(`suni_naplo?fiok_id=eq.${fiok.id}&nap=eq.${kulcs}&eid=in.(${torlendo.join(',')})`, {
          method: 'PATCH', body: { torolve: true, frissitve: most },
        });
      }
      if (tisztaTetelek.length) {
        await sb('suni_naplo?on_conflict=fiok_id,eid', {
          method: 'POST',
          prefer: 'resolution=merge-duplicates',
          body: tisztaTetelek.map((t) => ({
            fiok_id: fiok.id,
            eid: String(t.eid),
            nap: kulcs,
            etkezes: szoveg(t.meal, 20),
            nev: szoveg(t.name, 120),
            gramm: szam(t.grams),
            kcal: szam(t.kcal),
            p: szam(t.p),
            c: szam(t.c),
            f: szam(t.f),
            forras: szoveg(t.foodId, 40),
            torolve: false,
            frissitve: most,
          })),
        });
      }
    }

    /* ---- 2. feltoltes: suly ---- */
    const suly = body.suly && typeof body.suly === 'object' ? body.suly : null;
    if (suly && suly.ertekek && typeof suly.ertekek === 'object') {
      const sorok = Object.keys(suly.ertekek).filter(napKulcsOk).slice(0, 400).map((k) => ({
        fiok_id: fiok.id, nap: k, kg: szam(suly.ertekek[k]), torolve: false, frissitve: most,
      }));
      if (sorok.length) {
        await sb('suni_suly?on_conflict=fiok_id,nap', {
          method: 'POST', prefer: 'resolution=merge-duplicates', body: sorok,
        });
      }
    }

    /* ---- 3. feltoltes: sajat etelek es receptek ---- */
    const sajat = body.sajat && Array.isArray(body.sajat.lista) ? body.sajat.lista.slice(0, 300) : null;
    /* Torles: a kliens KIFEJEZETTEN megnevezi, mit vett ki. Szandekosan nem a naplo
       mintajat kovetjuk (ott a hianyzo eid torlest jelent), mert a sajat etelek listaja
       nem napra bontott: egy elavult keszulek rovidebb listaja igy az egesz keszletet
       kiuritene. A `torolve=true` sor marad a tablaban, a lehuzas szuri. */
    const sajatTorolt = body.sajat && Array.isArray(body.sajat.torolt)
      ? body.sajat.torolt.map((x) => String(x || '')).filter(eidOk).slice(0, 300)
      : [];
    if (sajatTorolt.length) {
      await sb(`suni_sajat_etelek?fiok_id=eq.${fiok.id}&oid=in.(${sajatTorolt.join(',')})`, {
        method: 'PATCH', body: { torolve: true, frissitve: most },
      });
    }
    if (sajat && sajat.length) {
      await sb('suni_sajat_etelek?on_conflict=fiok_id,oid', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates',
        body: sajat.map((x) => ({
          fiok_id: fiok.id, oid: String((x && x.id) || ''), adat: x, torolve: false, frissitve: most,
        })).filter((x) => eidOk(x.oid) && !sajatTorolt.includes(x.oid)),
      });
    }

    /* ---- 4. feltoltes: profil es celok ---- */
    const profil = body.profil && typeof body.profil === 'object' ? body.profil : null;
    if (profil) {
      const patch = {};
      if (profil.nev) patch.nev = szoveg(profil.nev, 60);
      if (profil.avatar) patch.avatar = szoveg(profil.avatar, 40);
      if (profil.celok && typeof profil.celok === 'object') patch.celok = profil.celok;
      if (profil.beallitasok && typeof profil.beallitasok === 'object') patch.beallitasok = profil.beallitasok;
      if (Number.isFinite(Number(profil.xp))) patch.xp = Math.max(0, Math.round(Number(profil.xp)));
      if (Array.isArray(profil.jelvenyek)) patch.jelvenyek = profil.jelvenyek;
      if (Object.keys(patch).length) {
        await sb(`suni_fiokok?id=eq.${fiok.id}`, { method: 'PATCH', body: patch });
      }
    }

    /* ---- 5. lehuzas: ami a szerveren valtozott az `ota` ota ---- */
    const valtozott = await sb(
      `suni_naplo?fiok_id=eq.${fiok.id}&frissitve=gt.${encodeURIComponent(ota)}&select=nap&limit=2000`
    );
    const erintett = Array.from(new Set((valtozott || []).map((r) => r.nap)));
    const vissza = {};
    if (erintett.length) {
      const lista = erintett.slice(0, 120).filter(napKulcsOk).join(',');
      const sorok = lista ? await sb(
        `suni_naplo?fiok_id=eq.${fiok.id}&torolve=eq.false&nap=in.(${lista})&select=eid,nap,etkezes,nev,gramm,kcal,p,c,f,forras&limit=4000`
      ) : [];
      erintett.slice(0, 120).forEach((n) => { vissza[n] = []; });
      (sorok || []).forEach((r) => {
        if (!vissza[r.nap]) vissza[r.nap] = [];
        vissza[r.nap].push({
          eid: r.eid, meal: r.etkezes, name: r.nev, grams: Number(r.gramm),
          kcal: Number(r.kcal), p: Number(r.p), c: Number(r.c), f: Number(r.f),
          foodId: r.forras,
        });
      });
    }

    const sulySorok = await sb(
      `suni_suly?fiok_id=eq.${fiok.id}&frissitve=gt.${encodeURIComponent(ota)}&torolve=eq.false&select=nap,kg&limit=500`
    );
    const sulyVissza = {};
    (sulySorok || []).forEach((r) => { sulyVissza[r.nap] = Number(r.kg); });

    const sajatSorok = await sb(
      `suni_sajat_etelek?fiok_id=eq.${fiok.id}&frissitve=gt.${encodeURIComponent(ota)}&torolve=eq.false&select=adat&limit=400`
    );

    /* A kezdo sorozat csak LEFELE megy: a 4. pont profil-PATCH-e nem nyul hozza,
   igy egy kliens-oldali beallitas-mentes nem tudja letorolni. */
    const friss = await sb(
      `suni_fiokok?id=eq.${fiok.id}`
      + '&select=nev,avatar,celok,beallitasok,xp,jelvenyek,kezdo_sorozat,kezdo_sorozat_nap'
    );

    return json(res, 200, {
      ok: true,
      most,
      eldobott,
      napok: vissza,
      suly: sulyVissza,
      sajat: (sajatSorok || []).map((r) => r.adat),
      profil: (friss && friss[0]) || null,
    });
  } catch (err) {
    return fail(res, err);
  }
};
