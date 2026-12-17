// POST { email, kod } -> { token, fiok }
const { sb, randomToken, normalizeEmail, isValidEmail, json, fail, cors, FIOK_MEZOK } = require('../_lib/suni');

const SESSION_NAP = 180;
const MAX_PROBALKOZAS = 5;

module.exports = async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
  try {
    const body = req.body || {};
    const email = normalizeEmail(body.email);
    const kod = String(body.kod || '').trim();
    if (!isValidEmail(email) || !/^\d{6}$/.test(kod)) {
      return json(res, 400, { error: 'Hianyzo vagy hibas adat.' });
    }

    const rows = await sb(
      `suni_belepokodok?email=eq.${encodeURIComponent(email)}&felhasznalva=eq.false&order=created_at.desc&limit=1&select=id,kod,lejar,probalkozas`
    );
    const row = rows && rows[0];
    if (!row) return json(res, 400, { error: 'Kerj uj kodot.' });
    if (new Date(row.lejar).getTime() < Date.now()) return json(res, 400, { error: 'A kod lejart, kerj ujat.' });
    if (row.probalkozas >= MAX_PROBALKOZAS) return json(res, 429, { error: 'Tul sok probalkozas, kerj uj kodot.' });

    if (row.kod !== kod) {
      await sb(`suni_belepokodok?id=eq.${row.id}`, { method: 'PATCH', body: { probalkozas: row.probalkozas + 1 } });
      return json(res, 400, { error: 'Nem jo a kod.' });
    }

    const fiokok = await sb(`suni_fiokok?email=eq.${encodeURIComponent(email)}&select=${FIOK_MEZOK}`);
    const fiok = fiokok && fiokok[0];
    if (!fiok) return json(res, 400, { error: 'Ez a cim nincs a korben.' });

    await sb(`suni_belepokodok?id=eq.${row.id}`, { method: 'PATCH', body: { felhasznalva: true } });

    const token = randomToken();
    const lejar = new Date(Date.now() + SESSION_NAP * 86400000).toISOString();
    await sb('suni_sessionok', { method: 'POST', body: { token, fiok_id: fiok.id, lejar } });
    await sb(`suni_fiokok?id=eq.${fiok.id}`, { method: 'PATCH', body: { utolso_belepes: new Date().toISOString() } });

    delete fiok.leiratkozas_token;
    return json(res, 200, { ok: true, token, fiok });
  } catch (err) {
    return fail(res, err);
  }
};
