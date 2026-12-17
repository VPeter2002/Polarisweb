/**
 * Sunaplo - Professzor Suni szoveges becslese (Gemini).
 *
 * A kulcs KIZAROLAG itt, szerveroldalon el (GEMINI_API_KEY kornyezeti valtozo).
 * A bongeszobe soha nem kerul: ami a kliensbe kerulne, azt barki kiolvassa, es
 * onnantol a tulajdonos keretet kolti.
 *
 * Korlatok, hogy egy nyilvanos demo ne tudja elkolteni a keretet:
 *  - a leiras legfeljebb 400 karakter,
 *  - instanciankent napi osszesen 150 keres, IP-nkent 25,
 *  - a valasz kotott JSON sema, tehat nem lehet a vegponttal szabadon beszelgetni.
 * A szamlalo a lambda-peldany memoriajaban el, tehat egy hideg indulas nullazza:
 * ez fek, nem zar. Kemeny korlatot a Google oldalan kell beallitani.
 */

const MODELLEK = [
  process.env.GEMINI_MODEL,
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-2.5-flash',
].filter(Boolean);

const MAX_HOSSZ = 400;
const NAPI_MAX = 150;
const IP_MAX = 25;

let napiSzamlalo = { nap: '', ossz: 0, ipk: {} };
let mukodoModell = null;

function maNap() {
  return new Date().toISOString().slice(0, 10);
}

function keretOk(ip) {
  const nap = maNap();
  if (napiSzamlalo.nap !== nap) { napiSzamlalo = { nap, ossz: 0, ipk: {} }; }
  if (napiSzamlalo.ossz >= NAPI_MAX) { return 'napi'; }
  if ((napiSzamlalo.ipk[ip] || 0) >= IP_MAX) { return 'ip'; }
  napiSzamlalo.ossz += 1;
  napiSzamlalo.ipk[ip] = (napiSzamlalo.ipk[ip] || 0) + 1;
  return null;
}

const SEMA = {
  type: 'object',
  properties: {
    tetelek: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          /* A mezo-leirasok nem dekoraciok: a modell ezekbol tudja meg, hogy a
             tetelnevet EKEZETESEN kerjuk. A sema kulcsai es az enum ertekei
             ekezet nelkuliek (JSON-kulcs), es enelkul a modell ezt a stilust
             masolja at a nevekbe is. Merve 2026-12-17. */
          nev: { type: 'string', description: 'A tétel magyar neve, helyes ékezetekkel, kisbetűvel. Például: gulyásleves, teljes kiőrlésű kenyér.' },
          gramm: { type: 'number', description: 'A megevett mennyiség grammban.' },
          kcal100: { type: 'number', description: 'Energia 100 grammra, kilokalóriában.' },
          feherje100: { type: 'number', description: 'Fehérje 100 grammra, grammban.' },
          szenhidrat100: { type: 'number', description: 'Szénhidrát 100 grammra, grammban.' },
          zsir100: { type: 'number', description: 'Zsír 100 grammra, grammban.' },
          biztos: { type: 'string', enum: ['pontos', 'kozepes', 'durva'], description: 'Mennyire biztos a mennyiség.' },
        },
        required: ['nev', 'gramm', 'kcal100', 'feherje100', 'szenhidrat100', 'zsir100', 'biztos'],
      },
    },
    nemErtett: { type: 'array', items: { type: 'string' }, description: 'Amit nem sikerült ételként értelmezni, a felhasználó saját szavaival.' },
    megjegyzes: { type: 'string', description: 'Egyetlen rövid magyar mondat, helyes ékezetekkel, a legnagyobb bizonytalanságról.' },
  },
  required: ['tetelek', 'nemErtett', 'megjegyzes'],
};

const UTASITAS = [
  'Magyar ételnapló asszisztens vagy. A felhasználó leírja, mit evett, te pedig tételekre bontod.',
  'Minden tételhez add meg a becsült tömeget grammban, és a 100 grammra vonatkozó energiát és makrókat.',
  'A magyar konyha adagméreteit használd: egy szelet kenyér 50 g, egy közepes tojás 55 g, egy adag rakott krumpli 350 g.',
  'A "biztos" mező: pontos, ha a felhasználó megadta a mennyiséget; kozepes, ha szokásos adagból számoltad; durva, ha tippelned kellett.',
  'Amit nem tudsz ételként értelmezni, azt tedd a nemErtett tömbbe, és ne találj ki hozzá értéket.',
  'A megjegyzés egyetlen rövid magyar mondat arról, hol a legnagyobb a bizonytalanság.',
  'A tételnevek és a megjegyzés HELYES MAGYAR HELYESÍRÁSSAL, ékezetekkel íródjanak.',
  'Soha ne használj gondolatjelet, csak sima kötőjelet.',
  'Ha a szöveg egyáltalán nem ételről szól, a tételek tömb legyen üres.',
].join(' ');

async function hiv(modell, kulcs, leiras) {
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/'
    + encodeURIComponent(modell) + ':generateContent';
  const valasz = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': kulcs },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: UTASITAS }] },
      contents: [{ role: 'user', parts: [{ text: leiras }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: SEMA },
    }),
  });
  const szoveg = await valasz.text();
  return { ok: valasz.ok, status: valasz.status, szoveg };
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (req.method !== 'POST') { res.status(405).json({ hiba: 'Csak POST.' }); return; }

  const kulcs = process.env.GEMINI_API_KEY;
  if (!kulcs) {
    res.status(503).json({ hiba: 'nincs-kulcs', uzenet: 'A becslo meg nincs bekotve.' });
    return;
  }

  let test = req.body;
  if (typeof test === 'string') {
    try { test = JSON.parse(test); } catch (e) { test = {}; }
  }
  const leiras = String((test && test.leiras) || '').trim();
  if (!leiras) { res.status(400).json({ hiba: 'ures', uzenet: 'Ird le, mit ettel.' }); return; }
  if (leiras.length > MAX_HOSSZ) {
    res.status(400).json({ hiba: 'hosszu', uzenet: 'Ennel rovidebben ird le, legfeljebb ' + MAX_HOSSZ + ' karakter.' });
    return;
  }

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'ismeretlen';
  const keret = keretOk(ip);
  if (keret) {
    res.status(429).json({
      hiba: 'keret',
      uzenet: keret === 'ip'
        ? 'Mara elfogyott a becslesi kereted. Holnap ujra megy, addig a szavas becsles dolgozik.'
        : 'Ma sokan hasznaltak a becslot. A szavas becsles tovabbra is megy.',
    });
    return;
  }

  const sorrend = mukodoModell ? [mukodoModell].concat(MODELLEK.filter((m) => m !== mukodoModell)) : MODELLEK;
  let utolso = null;
  for (const modell of sorrend) {
    let r;
    try {
      r = await hiv(modell, kulcs, leiras);
    } catch (e) {
      utolso = { status: 0, szoveg: String(e && e.message) };
      continue;
    }
    if (r.status === 404 || r.status === 400) { utolso = r; continue; }   /* nincs ilyen modell */
    /* Az ingyenes keret percenkent is korlatos: egy 429 nem hiba, hanem varakozas.
       Egyszer ujraprobaljuk, utana oszinten megmondjuk, hogy ez a torlodas. */
    if (r.status === 429 || r.status === 503) {
      await new Promise((ok) => setTimeout(ok, 1800));
      try {
        r = await hiv(modell, kulcs, leiras);
      } catch (e) {
        r = { ok: false, status: 0, szoveg: String(e && e.message) };
      }
      if (r.status === 429 || r.status === 503) {
        res.status(429).json({
          hiba: 'torlodas',
          uzenet: 'A becslo most tul sok kerest kapott. Probald ujra par masodperc mulva.',
        });
        return;
      }
    }
    if (!r.ok) {
      res.status(502).json({ hiba: 'gemini', status: r.status, uzenet: 'A becslo most nem elerheto.' });
      return;
    }
    let d;
    try { d = JSON.parse(r.szoveg); } catch (e) {
      res.status(502).json({ hiba: 'valasz', uzenet: 'A becslo valasza ertelmezhetetlen volt.' });
      return;
    }
    const resz = d && d.candidates && d.candidates[0] && d.candidates[0].content
      && d.candidates[0].content.parts && d.candidates[0].content.parts[0];
    let becsles;
    try { becsles = JSON.parse((resz && resz.text) || ''); } catch (e) {
      res.status(502).json({ hiba: 'sema', uzenet: 'A becslo nem a kert formaban valaszolt.' });
      return;
    }
    mukodoModell = modell;
    res.status(200).json({ ok: true, modell, becsles });
    return;
  }

  res.status(502).json({
    hiba: 'nincs-modell',
    uzenet: 'Egyik modell sem valaszolt.',
    reszlet: utolso ? String(utolso.szoveg).slice(0, 400) : null,
  });
};
