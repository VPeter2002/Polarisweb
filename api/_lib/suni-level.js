// A Bogancs-level kinezete. Kulon fajlban, mert a kuldo (api/suni/emlekezteto.js)
// logikat tartalmaz, ez meg kizarolag sablont: igy a szoveg-valtoztatas nem
// nyul a kuldes-dontesekhez, es forditva.
//
// Email-biztos HTML: tablazatos szerkezet, inline stilusok, abszolut kep-ut.
// A <style> blokkot es a flexboxot a levelezok fele eldobja, ezert nincs benne.
const { escapeHtml } = require('./mailer');

const APP_URL = 'https://www.polarisweb.hu/demok/sunaplo';
const KEP_URL = 'https://www.polarisweb.hu/demok/sunaplo/img/icon-512.png';

// Csoportonkent mas arc: szin, felcim es targy. A hangnem a szovegben van,
// a keret csak ne mondjon ellent neki (a duzzogo level ne legyen vidam zold).
const ARC = {
  napi:     { szin: '#5AA64B', halvany: '#E8F3E2', kicker: 'Reggeli szimat',
              targy: 'Bogáncs szimatol: mi volt ma?' },
  keses:    { szin: '#F0A537', halvany: '#FDF0DB', kicker: 'Esti számvetés',
              targy: 'Bogáncs még vár a mai naplódra' },
  kihagyas: { szin: '#8A7A66', halvany: '#F1ECE3', kicker: 'Bogáncs duzzog',
              targy: 'Bogáncs összegömbölyödött a sarokban' },
  drama:    { szin: '#D96B4F', halvany: '#FBE7E0', kicker: 'A sorozat veszélyben',
              targy: 'A sorozatod ma lejár' },
  // Egyszeri, kezzel inditott uzenet. Nem emlekezteto, ezert sajat felcime es
  // targya van: a napi levelek hangnemet nem szabad ravetiteni.
  uzenet:   { szin: '#5AA64B', halvany: '#E8F3E2', kicker: 'Bogáncs üzen',
              targy: 'Bogáncs küldött neked pár sort' },
};

function arc(csoport) { return ARC[csoport] || ARC.napi; }

function leiratUrl(token) {
  return `https://www.polarisweb.hu/api/suni/leiratkozas?t=${encodeURIComponent(token)}`;
}

function html({ nev, szoveg, csoport, sorozat, leiratToken }) {
  const a = arc(csoport);
  const le = leiratUrl(leiratToken);
  const betu = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const sorozatSav = sorozat > 0 ? `
            <tr><td style="padding:16px 24px 0;">
              <span style="display:inline-block;background:${a.halvany};color:#6E6358;font:700 13px/1 ${betu};padding:9px 14px;border-radius:999px;">
                ${sorozat} napos sorozat
              </span>
            </td></tr>` : '';

  return `<!DOCTYPE html>
<html lang="hu"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(a.targy)}</title></head>
<body style="margin:0;padding:0;background:#FFF8EE;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(szoveg).slice(0, 110)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFF8EE;padding:24px 12px;">
    <tr><td align="center">

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#FFFDF8;border:1px solid #E8DCC8;border-radius:20px;">
        <tr><td style="background:${a.szin};border-radius:19px 19px 0 0;padding:18px 24px;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="52" style="padding-right:12px;">
              <img src="${KEP_URL}" width="44" height="44" alt="Bogáncs" style="display:block;width:44px;height:44px;border-radius:13px;border:0;">
            </td>
            <td style="font:700 17px/1.25 ${betu};color:#ffffff;">
              Bogáncs<br>
              <span style="font:400 13px/1.4 ${betu};color:#ffffff;opacity:0.88;">${escapeHtml(a.kicker)}</span>
            </td>
          </tr></table>
        </td></tr>

        <tr><td style="padding:24px 24px 0;font:400 15px/1.5 ${betu};color:#6E6358;">
          Szia${nev ? ' ' + escapeHtml(nev) : ''}!
        </td></tr>

        <tr><td style="padding:14px 24px 0;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr><td style="background:#F4EFE6;border-radius:16px;padding:18px 20px;font:400 16px/1.6 ${betu};color:#2A2724;">
              ${escapeHtml(szoveg).replace(/\n/g, '<br>')}
            </td></tr>
          </table>
        </td></tr>
${sorozatSav}
        <tr><td style="padding:22px 24px 26px;">
          <a href="${APP_URL}" style="display:inline-block;background:#5AA64B;color:#ffffff;text-decoration:none;font:700 15px/1 ${betu};padding:14px 22px;border-radius:12px;">
            Beírom, mit ettem
          </a>
        </td></tr>
      </table>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;">
        <tr><td style="padding:18px 24px 0;font:400 12px/1.65 ${betu};color:#8A7A66;">
          Ezt a levelet azért kapod, mert emlékeztetőt kértél a Sünaplóban.
          Naponta legfeljebb kétszer írunk: reggel és este.
          <a href="${le}" style="color:#8A7A66;">Leiratkozás egy kattintással</a>
        </td></tr>
      </table>

    </td></tr>
  </table>
</body></html>`;
}

// Szoveges valtozat. Nem dekoracio: a levelezok a csak-HTML leveleket
// nagyobb esellyel teszik a spam mappaba, es a szoveges olvasok ezt kapjak.
function szovegesen({ nev, szoveg, sorozat, leiratToken }) {
  const sorok = [
    `Szia${nev ? ' ' + nev : ''}!`,
    '',
    szoveg,
    '',
  ];
  if (sorozat > 0) sorok.push(`Sorozatod: ${sorozat} nap.`, '');
  sorok.push(
    `Beírom, mit ettem: ${APP_URL}`,
    '',
    'Ezt a levelet azért kapod, mert emlékeztetőt kértél a Sünaplóban.',
    `Leiratkozás: ${leiratUrl(leiratToken)}`
  );
  return sorok.join('\n');
}

module.exports = { html, szovegesen, arc, APP_URL };
