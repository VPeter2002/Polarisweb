// Napi cron: Bogancs emlekezteto-levele azoknak, akik nem naploztak.
//
// A szovegek NEM itt allnak, hanem az alkalmazas data/uzenetek.json fajljaban,
// ahonnan a felulet is dolgozik. Ha azt nem erjuk el, inkabb nem kuldunk semmit:
// kitalalt szoveget nem teszunk a suni szajaba.
//
// Ketszer lefutva sem kuld ketszer: a suni_levelek tablan egyedi index all a
// (fiok, nap) paron, es minden kikuldest beirunk.
const { sb, json, fail } = require('../_lib/suni');
const { sendEmail, escapeHtml } = require('../_lib/mailer');

const UZENET_URL = 'https://www.polarisweb.hu/demok/sunaplo/data/uzenetek.json';
const APP_URL = 'https://www.polarisweb.hu/demok/sunaplo';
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

/* Budapesti naptari nap es ora: a szerver UTC-ben jar, a felhasznalo nem. */
function budapest(d) {
  const r = {};
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', hour12: false,
  }).formatToParts(d).forEach((p) => { r[p.type] = p.value; });
  return { nap: `${r.year}-${r.month}-${r.day}`, ora: Number(r.hour) };
}

function napEltol(napStr, eltol) {
  const d = new Date(napStr + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + eltol);
  return d.toISOString().slice(0, 10);
}

/* Ugyanaz a dontes, mint a feluleten (js/emlekezteto.js), hogy a level es az
   alkalmazas ne mondjon mast ugyanarrol a napról. */
function melyikCsoport(a) {
  if (a.kihagyottNapok >= 1) return 'kihagyas';
  if (a.maiTetel > 0) return null;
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

function levelHtml(nev, szoveg, leiratToken) {
  const le = `https://www.polarisweb.hu/api/suni/leiratkozas?t=${leiratToken}`;
  return `
  <div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;max-width:480px;margin:0 auto;padding:28px 24px;color:#2b2118;">
    <p style="font-size:15px;margin:0 0 20px;">Szia${nev ? ' ' + escapeHtml(nev) : ''}!</p>
    <div style="background:#f4efe6;border-radius:16px;padding:20px 22px;font-size:16px;line-height:1.6;">
      ${escapeHtml(szoveg)}
    </div>
    <p style="margin:24px 0 0;">
      <a href="${APP_URL}" style="display:inline-block;background:#4e7a3a;color:#fff;text-decoration:none;padding:12px 20px;border-radius:12px;font-weight:700;font-size:15px;">Beirom, mit ettem</a>
    </p>
    <p style="font-size:12px;line-height:1.6;color:#8a7a66;margin:26px 0 0;">
      Ezt azert kapod, mert emlekeztetot kertel a Sunaploban.
      <a href="${le}" style="color:#8a7a66;">Leiratkozas egy kattintassal</a>
    </p>
  </div>`;
}

module.exports = async function handler(req, res) {
  if (!jogosult(req)) return json(res, 401, { error: 'Unauthorized' });
  try {
    const mostD = new Date();
    const { nap: ma, ora } = budapest(mostD);

    let pak = null;
    try {
      const r = await fetch(UZENET_URL + '?cb=' + Date.now());
      if (r.ok) pak = await r.json();
    } catch (e) { pak = null; }
    if (!pak || !Array.isArray(pak.csoportok) || !pak.csoportok.length) {
      return json(res, 503, { error: 'Az uzenet-keszlet most nem elerheto, ezert nem kuldtunk levelet.' });
    }

    // lejart sessionok takaritasa, hogy a tabla ne nojon a vegtelenbe
    await sb(`suni_sessionok?lejar=lt.${new Date().toISOString()}`, { method: 'DELETE' });

    const fiokok = await sb(
      'suni_fiokok?aktiv=eq.true&level_kikapcsolva=eq.false&select=id,email,nev,beallitasok,leiratkozas_token,utolso_level&limit=200'
    );
    const tol = napEltol(ma, -VISSZA_NAP);
    let kuldve = 0;
    const kihagyva = { mar_naplozott: 0, nincs_ok: 0, kikapcsolt: 0, mar_ment_ma: 0 };

    for (const f of fiokok || []) {
      if (kuldve >= MAX_LEVEL_FUTASONKENT) break;
      if (f.utolso_level === ma) { kihagyva.mar_ment_ma++; continue; }

      const sorok = await sb(
        `suni_naplo?fiok_id=eq.${f.id}&torolve=eq.false&nap=gte.${tol}&select=nap&limit=2000`
      );
      const napok = new Set((sorok || []).map((r) => r.nap));

      const maiTetel = napok.has(ma) ? 1 : 0;
      let kihagyottNapok = 0;
      for (let i = 1; i <= VISSZA_NAP; i++) {
        if (napok.has(napEltol(ma, -i))) break;
        kihagyottNapok++;
      }
      let sorozat = 0;
      for (let i = maiTetel ? 0 : 1; i < 400; i++) {
        if (!napok.has(napEltol(ma, -i))) break;
        sorozat++;
        if (i > VISSZA_NAP) break;      // a visszanezett ablakon tul nem latunk
      }

      const csoport = melyikCsoport({ maiTetel, kihagyottNapok, sorozat, ora });
      if (!csoport) { kihagyva[maiTetel ? 'mar_naplozott' : 'nincs_ok']++; continue; }

      const b = f.beallitasok || {};
      if ((csoport === 'keses' || csoport === 'napi') && b.remEve === false) { kihagyva.kikapcsolt++; continue; }
      if (csoport === 'drama' && b.remStreak === false) { kihagyva.kikapcsolt++; continue; }

      const szoveg = valasztSzoveg(pak, csoport, sorozat);
      if (!szoveg) { kihagyva.nincs_ok++; continue; }

      await sendEmail({
        to: [f.email],
        subject: 'Bogancs keres teged',
        html: levelHtml(f.nev, szoveg, f.leiratkozas_token),
      });
      await sb('suni_levelek', { method: 'POST', body: { fiok_id: f.id, nap: ma, csoport, szoveg } });
      await sb(`suni_fiokok?id=eq.${f.id}`, { method: 'PATCH', body: { utolso_level: ma } });
      kuldve++;
    }

    return json(res, 200, { ok: true, ma, ora, fiok: (fiokok || []).length, kuldve, kihagyva });
  } catch (err) {
    return fail(res, err);
  }
};
