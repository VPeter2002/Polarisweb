// POST { email, nev?, meghivo? } -> hatjegyu belepesi kod e-mailben.
// Meglevo fioknak nem kell meghivo, ujnak igen: a kor zart marad.
const { sb, sixDigitCode, normalizeEmail, isValidEmail, json, fail, cors } = require('../_lib/suni');
const { sendEmail } = require('../_lib/mailer');

const KOD_ELETTARTAM_PERC = 15;
const MEGHIVO = process.env.SUNI_MEGHIVO || 'SUNI26';
const APP_URL = 'https://www.polarisweb.hu/demok/sunaplo';

module.exports = async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
  try {
    const body = req.body || {};
    const email = normalizeEmail(body.email);
    const nev = String(body.nev || '').trim().slice(0, 60);
    const meghivo = String(body.meghivo || '').trim();

    if (!isValidEmail(email)) return json(res, 400, { error: 'Adj meg egy ervenyes e-mail cimet.' });

    const fiokok = await sb(`suni_fiokok?email=eq.${encodeURIComponent(email)}&select=id,nev,aktiv`);
    let fiok = fiokok && fiokok[0];
    const ujFiok = !fiok;

    if (!fiok) {
      if (!meghivo || meghivo.toUpperCase() !== MEGHIVO.toUpperCase()) {
        return json(res, 403, { error: 'Ehhez meghivo kod kell.', meghivo_kell: true });
      }
      if (!nev) return json(res, 400, { error: 'Ird be a neved is.', nev_kell: true });
      const created = await sb('suni_fiokok', {
        method: 'POST', body: { email, nev }, prefer: 'return=representation',
      });
      fiok = created && created[0];
    } else if (fiok.aktiv === false) {
      return json(res, 403, { error: 'Ez a fiok le van tiltva.' });
    }

    const kod = sixDigitCode();
    const lejar = new Date(Date.now() + KOD_ELETTARTAM_PERC * 60000).toISOString();
    await sb('suni_belepokodok', { method: 'POST', body: { email, kod, lejar } });

    await sendEmail({
      to: [email],
      subject: `${kod} a belepesi kodod a Sunaplohoz`,
      html: `
        <div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;max-width:480px;margin:0 auto;padding:28px 24px;color:#2b2118;">
          <p style="font-size:15px;margin:0 0 18px;">Szia${fiok && fiok.nev ? ' ' + fiok.nev : ''}!</p>
          <p style="font-size:15px;line-height:1.6;margin:0 0 22px;">Ez a belepesi kodod a Sunaplohoz. ${KOD_ELETTARTAM_PERC} percig el.</p>
          <div style="font-size:34px;font-weight:800;letter-spacing:10px;text-align:center;padding:18px 0;background:#f4efe6;border-radius:14px;">${kod}</div>
          <p style="font-size:13px;line-height:1.6;color:#7b6b58;margin:22px 0 0;">Ha nem te kerted, nincs teendod, a koddal egyedul nem lehet mit kezdeni.</p>
          <p style="font-size:13px;line-height:1.6;color:#7b6b58;margin:10px 0 0;"><a href="${APP_URL}" style="color:#4e7a3a;">${APP_URL}</a></p>
        </div>`,
    });

    return json(res, 200, { ok: true, uj_fiok: ujFiok });
  } catch (err) {
    return fail(res, err);
  }
};
