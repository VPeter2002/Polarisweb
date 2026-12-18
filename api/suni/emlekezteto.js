// Bogancs emlekezteto-levele. NAPONTA KET SAV: reggel es este.
//
// A szovegek NEM itt allnak, hanem az alkalmazas data/uzenetek.json fajljaban,
// ahonnan a felulet is dolgozik. Ha azt nem erjuk el, inkabb nem kuldunk semmit:
// kitalalt szoveget nem teszunk a suni szajaba. A level kinezete a
// _lib/suni-level.js-ben van.
//
// Ketszer lefutva sem kuld ketszer: a suni_levelek tablan egyedi index all a
// (fiok, nap, sav) harmason, es minden kikuldest beirunk. Ezert hivhato
// orankent is: a savon kivuli ora azonnal visszater, a savon belul pedig a mar
// kikuldott level masodszor nem megy ki.
const { sb, json, fail } = require('../_lib/suni');
const { sendEmail } = require('../_lib/mailer');
const sablon = require('../_lib/suni-level');

const UZENET_URL = 'https://www.polarisweb.hu/demok/sunaplo/data/uzenetek.json';
const MAX_LEVEL_FUTASONKENT = 50;
const VISSZA_NAP = 8;

function jogosult(req) {
  const titok = process.env.CRON_SECRET;
  if (titok) {
    const auth = req.headers['authorization'] || '';
    return auth === `Bearer ${titok}`;
  }
  return Boolean(req.headers['x-vercel-cron']);
}

/* Budapesti naptari nap es ora: a szerver UTC-ben jar, a felhasznalo nem.
   Ezert a sav-dontes is itt szuletik, nem a cron oraaban: a nyari idoszamitas
   igy nem tolja el a kuldest, es a hivo barmilyen ritmusban johet. */
function budapest(d) {
  const r = {};
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', hour12: false,
  }).formatToParts(d).forEach((p) => { r[p.type] = p.value; });
  return { nap: `${r.year}-${r.month}-${r.day}`, ora: Number(r.hour) };
}

function melyikSav(ora) {
  if (ora >= 9 && ora < 12) return 'reggel';
  if (ora >= 18 && ora < 22) return 'este';
  return null;
}

function napEltol(napStr, eltol) {
  const d = new Date(napStr + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + eltol);
  return d.toISOString().slice(0, 10);
}

/* Ugyanaz a dontes, mint a feluleten (js/emlekezteto.js), hogy a level es az
   alkalmazas ne mondjon mast ugyanarrol a napról. A sorrendben a mai bejegyzes
   all elol: aki ma mar naplozott, attol nem kerunk semmit, meg akkor sem, ha
   tegnap kihagyta. */
function melyikCsoport(a) {
  if (a.maiTetel > 0) return null;
  // A duzzogo hang CSAK akkor jar, ha van mihez kepest kihagyni. Egy frissen
  // regisztralt, meg ures naplo nem kihagyas, es az elso level ne az legyen,
  // hogy "mar nem is vagyok fontos".
  if (a.kihagyottNapok >= 1 && a.valahaNaplozott) return 'kihagyas';
  if (a.sorozat > 0 && a.ora >= 21) return 'drama';
  if (a.ora >= 18) return 'keses';
  if (a.ora >= 9) return 'napi';
  return null;
}

function valasztSzoveg(pak, csoportId, sorozat) {
  const cs = (pak.csoportok || []).find((x) => x.id === csoportId);
  if (!cs || !cs.szovegek.length) return null;
  const nap = Math.floor(Date.now() / 86400000);
  return cs.szovegek[Math.abs(nap + (sorozat || 0)) % cs.szovegek.length];
}

async function uzenetPak() {
  try {
    const r = await fetch(UZENET_URL + '?cb=' + Date.now());
    if (!r.ok) return null;
    const p = await r.json();
    return (p && Array.isArray(p.csoportok) && p.csoportok.length) ? p : null;
  } catch (e) {
    return null;
  }
}

async function kuld({ cim, nev, szoveg, csoport, sorozat, leiratToken }) {
  return sendEmail({
    to: [cim],
    from: 'Bogáncs <noreply@polarisweb.hu>',
    subject: sablon.arc(csoport).targy,
    html: sablon.html({ nev, szoveg, csoport, sorozat, leiratToken }),
    text: sablon.szovegesen({ nev, szoveg, sorozat, leiratToken }),
  });
}

/* Proba: KIZAROLAG a TO_EMAIL cimre kuld, amit a szerver tud, nem a hivo.
   Igy ez a kapcsolo akkor sem valik nyilt levelkuldove, ha a CRON_SECRET
   valaha kiszivarogna, es nem is ir az adatbazisba. */
async function probaKuldes(req, res, pak) {
  const cim = process.env.TO_EMAIL;
  if (!cim) return json(res, 500, { error: 'Nincs TO_EMAIL, igy nincs hova probat kuldeni.' });
  const mind = String(req.query.proba) === 'mind';
  const csoportok = mind
    ? ['napi', 'keses', 'kihagyas', 'drama']
    : [(req.query.csoport && String(req.query.csoport)) || 'napi'];
  const ment = [];
  for (const cs of csoportok) {
    const szoveg = valasztSzoveg(pak, cs, 0);
    if (!szoveg) { ment.push({ csoport: cs, hiba: 'nincs ilyen csoport a keszletben' }); continue; }
    await kuld({
      cim, nev: 'Peti', szoveg, csoport: cs,
      sorozat: cs === 'drama' ? 4 : 0,
      leiratToken: 'proba-nem-elo-token',
    });
    ment.push({ csoport: cs, cim });
  }
  return json(res, 200, { ok: true, proba: true, ment });
}

/* EGYSZERI, kezzel inditott level. Harom dolog kulon all, es ez szandekos:
   a CIMZETT a tablabol jon (egy letezo, aktiv fiok email-egyezese), a SZOVEG
   innen, a kodbol, a JOGOSULTSAG pedig ugyanaz, mint a napi kuldesnel. Igy sem
   cimet, sem tartalmat nem lehet a hivasbol beinjektalni, tehat ez a kapcsolo
   akkor sem valik nyilt levelkuldove, ha az URL kiszivarog.
   A dedupe sor sav='egyedi' ertekkel megy be, ezert egy fiok egy napon egyetlen
   egyszeri levelet kaphat, barhanyszor hivjak meg. */
const EGYEDI_SZOVEGEK = {
  koszonto: [
    'Bogáncs vagyok, a sünöd a Sünaplóban. Gondoltam, bemutatkozom rendesen.',
    '',
    'Egész nap a leveles kupac alatt szuszogok, és onnan figyelem, mi kerül a '
    + 'naplódba. Ha beírsz valamit, az nekem jó nap.',
    '',
    'A dolgom ennyi: számolom a napokat, és ha egy kimarad, szólok. Nem '
    + 'kiabálok, nem sértődöm meg, legfeljebb összegömbölyödöm egy kicsit. Egy '
    + 'sün ráér.',
    '',
    'Ha nem kérsz a leveleimből, a lap alján egy kattintás és csendben maradok. '
    + 'Nem veszem a szívemre, a tüskéim vastagok.',
  ].join('\n'),
};

async function egyediKuldes(req, res) {
  const cimke = String((req.query && req.query.egyedi) || '');
  const szoveg = EGYEDI_SZOVEGEK[cimke];
  if (!szoveg) {
    return json(res, 400, { error: 'Nincs ilyen egyedi szoveg', keszlet: Object.keys(EGYEDI_SZOVEGEK) });
  }
  const kinek = String((req.query && req.query.kinek) || '').trim().toLowerCase();
  if (!kinek) return json(res, 400, { error: 'Hianyzik a kinek parameter' });

  const { nap: ma } = budapest(new Date());
  const fiokok = await sb(
    'suni_fiokok?aktiv=eq.true&level_kikapcsolva=eq.false'
    + '&select=id,email,nev,leiratkozas_token&limit=200'
  );
  const f = (fiokok || []).find((x) => String(x.email || '').toLowerCase() === kinek);
  if (!f) return json(res, 404, { error: 'Nincs ilyen aktiv, levelet fogado fiok' });

  // Eloszor a foglalas, utana a kuldes: egy sikeres level utan elbukott beiras
  // azt jelentene, hogy a kovetkezo hivas ujra kuld.
  try {
    await sb('suni_levelek', {
      method: 'POST',
      body: { fiok_id: f.id, nap: ma, sav: 'egyedi', csoport: 'uzenet', szoveg },
    });
  } catch (e) {
    if (/^Supabase 409/.test(e.message || '')) {
      return json(res, 200, { ok: true, kuldve: 0, megjegyzes: 'ma mar ment egyedi level ennek a fioknak' });
    }
    throw e;
  }

  try {
    await kuld({
      cim: f.email, nev: f.nev, szoveg, csoport: 'uzenet',
      sorozat: 0, leiratToken: f.leiratkozas_token,
    });
  } catch (e) {
    await sb(`suni_levelek?fiok_id=eq.${f.id}&nap=eq.${ma}&sav=eq.egyedi`, { method: 'DELETE' });
    throw e;
  }
  // A cimzettet csak takarva irjuk vissza: a valasz naplokba is bekerulhet.
  return json(res, 200, {
    ok: true, kuldve: 1, cimke,
    cimzett: String(f.email).replace(/^(.)[^@]*(@.*)$/, '$1***$2'),
  });
}

module.exports = async function handler(req, res) {
  if (!jogosult(req)) return json(res, 401, { error: 'Unauthorized' });
  try {
    const { nap: ma, ora } = budapest(new Date());

    const pak = await uzenetPak();
    if (!pak) {
      return json(res, 503, { error: 'Az uzenet-keszlet most nem elerheto, ezert nem kuldtunk levelet.' });
    }

    if (req.query && req.query.proba) return probaKuldes(req, res, pak);
    if (req.query && req.query.egyedi) return egyediKuldes(req, res);

    const sav = melyikSav(ora);
    if (!sav) return json(res, 200, { ok: true, ma, ora, sav: null, kuldve: 0, megjegyzes: 'savon kivuli ora' });

    // lejart sessionok takaritasa, hogy a tabla ne nojon a vegtelenbe
    await sb(`suni_sessionok?lejar=lt.${new Date().toISOString()}`, { method: 'DELETE' });

    // EGY lekerdezes arrol, kinek ment mar ma ebben a savban: fiokonkent
    // kulon kerdezni ugyanezt N+1 hivas lenne.
    const mar = await sb(`suni_levelek?nap=eq.${ma}&sav=eq.${sav}&select=fiok_id`);
    const marMent = new Set((mar || []).map((r) => r.fiok_id));

    const fiokok = await sb(
      'suni_fiokok?aktiv=eq.true&level_kikapcsolva=eq.false'
      + '&select=id,email,nev,beallitasok,leiratkozas_token,kezdo_sorozat,kezdo_sorozat_nap&limit=200'
    );
    const tol = napEltol(ma, -VISSZA_NAP);
    let kuldve = 0;
    const kihagyva = { mar_naplozott: 0, nincs_ok: 0, kikapcsolt: 0, mar_ment_a_savban: 0 };

    for (const f of fiokok || []) {
      if (kuldve >= MAX_LEVEL_FUTASONKENT) break;
      if (marMent.has(f.id)) { kihagyva.mar_ment_a_savban++; continue; }

      /* Kezdo sorozat: a naplo ELOTTI napok. A horgony-napon a sorozat eppen
         ennyi volt, tehat visszafele addig a napig nem kerdezzuk a naplot. A
         feluleten ugyanez all (js/app.js horgonyEltolas), kulonben a level es az
         app mast mondana ugyanarrol a napról. */
      const kezdoErtek = Math.max(0, Math.round(Number(f.kezdo_sorozat) || 0));
      const horgonyNyers = kezdoErtek > 0 && f.kezdo_sorozat_nap
        ? String(f.kezdo_sorozat_nap).slice(0, 10)
        : null;
      /* Jovobeli horgonyt eldobunk. Enelkul a "d <= horgony" minden napra igaz
         lenne, tehat a lanc latszolag azonnal ep, es a szerver olyan sorozatot
         szamolna, amit a felulet nem (ott a horgony-keres csak a mult 400 napjat
         nezi). Ket kulonbozo szam ugyanarrol a napról. */
      const horgony = horgonyNyers && horgonyNyers <= ma ? horgonyNyers : null;
      /* Ha a horgony regebbi, mint a szokasos ablak, odaig kell latni, kulonben a
         lanc epsegerol nem tudnank donteni. */
      const tolFiok = horgony && horgony < tol ? horgony : tol;

      const sorok = await sb(
        `suni_naplo?fiok_id=eq.${f.id}&torolve=eq.false&nap=gte.${tolFiok}&select=nap&limit=2000`
      );
      const napok = new Set((sorok || []).map((r) => r.nap));

      const maiTetel = napok.has(ma) ? 1 : 0;
      let kihagyottNapok = 0;
      for (let i = 1; i <= VISSZA_NAP; i++) {
        const d = napEltol(ma, -i);
        if (horgony && d <= horgony) break;   // a horgonyig a lanc ep volt
        if (napok.has(d)) break;
        kihagyottNapok++;
      }
      let sorozat = 0;
      let horgonyigEp = false;
      for (let i = maiTetel ? 0 : 1; i < 400; i++) {
        const d = napEltol(ma, -i);
        if (horgony && d <= horgony) { horgonyigEp = true; break; }
        if (!napok.has(d)) break;
        sorozat++;
        if (!horgony && i > VISSZA_NAP) break;   // a visszanezett ablakon tul nem latunk
      }
      if (horgonyigEp) sorozat += kezdoErtek;

      const csoport = melyikCsoport({
        maiTetel, kihagyottNapok, sorozat, ora,
        valahaNaplozott: napok.size > 0 || Boolean(horgony),
      });
      if (!csoport) { kihagyva[maiTetel ? 'mar_naplozott' : 'nincs_ok']++; continue; }

      const b = f.beallitasok || {};
      if ((csoport === 'keses' || csoport === 'napi') && b.remEve === false) { kihagyva.kikapcsolt++; continue; }
      if (csoport === 'drama' && b.remStreak === false) { kihagyva.kikapcsolt++; continue; }

      const szoveg = valasztSzoveg(pak, csoport, sorozat);
      if (!szoveg) { kihagyva.nincs_ok++; continue; }

      // ELOSZOR a sav lefoglalasa, csak UTANA a kuldes. Forditva egy sikeres
      // level utan elbukott beiras azt eredmenyezne, hogy a kovetkezo kor
      // ujra kikuldi ugyanazt: a duplikatum rosszabb, mint a kimaradt level.
      let foglalas = null;
      try {
        foglalas = await sb('suni_levelek', {
          method: 'POST',
          body: { fiok_id: f.id, nap: ma, sav, csoport, szoveg },
          prefer: 'return=representation',
        });
      } catch (e) {
        // 409 = az egyedi index fogta meg, tehat kozben mar kiment. Minden mas
        // hiba (pl. hianyzo sav oszlop) valodi baj: ne kuldjunk vakon tovabb.
        if (/^Supabase 409/.test(e.message || '')) { kihagyva.mar_ment_a_savban++; continue; }
        throw e;
      }
      const foglalasId = Array.isArray(foglalas) && foglalas[0] ? foglalas[0].id : null;

      try {
        await kuld({
          cim: f.email, nev: f.nev, szoveg, csoport, sorozat,
          leiratToken: f.leiratkozas_token,
        });
      } catch (e) {
        // A foglalas visszavonasa, kulonben a tartalek-kor azt hinne, kiment.
        if (foglalasId) {
          try { await sb(`suni_levelek?id=eq.${foglalasId}`, { method: 'DELETE' }); } catch (e2) { /* marad */ }
        }
        throw e;
      }
      await sb(`suni_fiokok?id=eq.${f.id}`, { method: 'PATCH', body: { utolso_level: ma } });
      kuldve++;
    }

    return json(res, 200, { ok: true, ma, ora, sav, fiok: (fiokok || []).length, kuldve, kihagyva });
  } catch (err) {
    return fail(res, err);
  }
};
