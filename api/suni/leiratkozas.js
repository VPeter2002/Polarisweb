// GET ?t=<leiratkozas_token> -> egy kattintas, jelszo nelkul. A levelek allnak le,
// a fiok es a naplo erintetlen marad.
const { sb, json, fail } = require('../_lib/suni');

function lap(cim, szoveg) {
  return `<!DOCTYPE html><html lang="hu"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>${cim}</title></head>
<body style="margin:0;background:#f7f2e8;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;color:#2b2118;">
<div style="max-width:460px;margin:12vh auto;padding:30px 26px;background:#fffdf8;border-radius:18px;border:1.5px solid #e4d9c6;">
<h1 style="font-size:20px;margin:0 0 12px;">${cim}</h1>
<p style="font-size:15px;line-height:1.6;margin:0 0 18px;">${szoveg}</p>
<a href="https://www.polarisweb.hu/demok/sunaplo" style="display:inline-block;background:#4e7a3a;color:#fff;text-decoration:none;padding:11px 18px;border-radius:12px;font-weight:700;font-size:14px;">Vissza a naplohoz</a>
</div></body></html>`;
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  try {
    const token = String((req.query && req.query.t) || '').trim();
    if (!/^[a-f0-9]{16,64}$/.test(token)) {
      res.status(400).send(lap('Hianyzo azonosito', 'Ez a link nem teljes. Nyisd meg ujra a levelbol.'));
      return;
    }
    const rows = await sb(`suni_fiokok?leiratkozas_token=eq.${token}&select=id,nev`);
    const fiok = rows && rows[0];
    if (!fiok) {
      res.status(404).send(lap('Nem talaltam', 'Ez a link mar nem ervenyes.'));
      return;
    }
    await sb(`suni_fiokok?id=eq.${fiok.id}`, { method: 'PATCH', body: { level_kikapcsolva: true } });
    res.status(200).send(lap(
      'Rendben, Bogancs elhallgat',
      `Tobb emlekezteto levelet nem kuldunk${fiok.nev ? ', ' + fiok.nev : ''}. A naplod es az adataid valtozatlanok maradnak, es az alkalmazasban barmikor visszakapcsolhatod.`
    ));
  } catch (err) {
    console.error('[suni-leiratkozas]', err && err.message);
    res.status(500).send(lap('Varatlan hiba', 'Probald ujra par perc mulva.'));
  }
};
