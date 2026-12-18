/* ==========================================================================
   Sunaplo - emlekezteto-reteg (Bogancs uzenetei)
   A szovegek a data/uzenetek.json-ban allnak, EGY helyen: ugyanazt a keszletet
   hasznalja a felulet savja es kesobb az email-kuldes, kulonben a ketto szetcsuszik.
   Ez a modul csak VALASZT: nem kuld semmit es nem dont a megjelenitesrol.
   ========================================================================== */
window.EMLEK = (function () {
  'use strict';

  var pak = null, toltes = null;

  function alap() {
    if (window.OFF && OFF.alap) { return OFF.alap(); }
    var l = document.querySelector('link[rel="stylesheet"][href*="style.css"]');
    return l ? l.getAttribute('href').replace(/css\/style\.css.*$/, '') : '';
  }

  function betolt() {
    if (toltes) { return toltes; }
    toltes = fetch(alap() + 'data/uzenetek.json')
      .then(function (r) { if (!r.ok) { throw new Error('HTTP ' + r.status); } return r.json(); })
      .then(function (d) { pak = d; return d; })
      .catch(function () { pak = { csoportok: [] }; return pak; });
    return toltes;
  }

  function csoport(id) {
    var cs = (pak && pak.csoportok) || [];
    for (var i = 0; i < cs.length; i++) { if (cs[i].id === id) { return cs[i]; } }
    return null;
  }

  /* Melyik hangnem jar MOST. A sorrend szamit: a dramat nem elozheti meg a kedves hang.
     allapot: { maiTetel, kihagyottNapok, sorozat, ora } */
  function melyik(a) {
    if (a.maiTetel > 0) { return null; }                      /* ma mar naplozott: nincs mit kerni */
    if (a.kihagyottNapok >= 1 && a.valahaNaplozott) { return 'kihagyas'; }
    if (a.sorozat > 0 && a.ora >= 21) { return 'drama'; }     /* ma jar le, es fogy az ido */
    if (a.ora >= 18) { return 'keses'; }
    if (a.ora >= 9) { return 'napi'; }
    return null;                                              /* hajnalban ne nyaggassuk */
  }

  /* Ugyanaz a nap ugyanazt a szoveget adja (nem ugral ujrarajzolaskor), de napok
     kozott forog, es a sorozat hossza is elforgatja, tehat nem fixalodik be egy mondat. */
  function valaszt(a) {
    var id = melyik(a);
    if (!id) { return null; }
    var cs = csoport(id);
    if (!cs || !cs.szovegek.length) { return null; }
    var nap = Math.floor(Date.now() / 86400000);
    var i = Math.abs(nap + (a.sorozat || 0)) % cs.szovegek.length;
    return { csoport: id, cim: cs.cim, hangnem: cs.hangnem, szoveg: cs.szovegek[i] };
  }

  /* Elonezet a beallitasokhoz: minden csoportbol a mai valtozat. */
  function mindenCsoport() {
    var nap = Math.floor(Date.now() / 86400000);
    return ((pak && pak.csoportok) || []).map(function (cs) {
      return {
        csoport: cs.id, cim: cs.cim, hangnem: cs.hangnem, mikor: cs.mikor,
        db: cs.szovegek.length,
        szoveg: cs.szovegek[Math.abs(nap) % cs.szovegek.length]
      };
    });
  }

  function allapot() { return { betoltve: !!pak, darab: pak ? (pak.csoportok || []).length : 0 }; }

  return { betolt: betolt, valaszt: valaszt, melyik: melyik, mindenCsoport: mindenCsoport, allapot: allapot };
})();
