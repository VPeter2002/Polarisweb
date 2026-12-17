/* ==========================================================================
   Sunaplo - a Professzor AI-becslese (szoveg alapjan)
   A modell-hivas a SZERVEREN tortenik (/api/suni-becsles), a kulcs sosem jon ide.
   Ha a vegpont nem elerheto, nincs kulcs, vagy elfogyott a napi keret, a hivo
   visszaesik a helyi, szavas becslesre: a Professzor sosem marad nema.
   ========================================================================== */
window.AI = (function () {
  'use strict';

  /* A demo a /demok/sunaplo ut alatt fut, a vegpont viszont a gyokerben all. */
  var VEGPONT = '/api/suni-becsles';

  function r1(n) { return Math.round(n * 10) / 10; }

  /* A szerver 100 grammra ad erteket; a PROF.becsul() alakjara hozzuk, hogy
     ugyanaz a megjelenito es a naploba iro gomb mukodjon rajta. */
  function atalakit(b) {
    var tetelek = (b.tetelek || []).filter(function (t) {
      return t && t.nev && t.gramm > 0 && t.kcal100 >= 0;
    }).map(function (t, i) {
      var g = Math.round(t.gramm);
      var k = g / 100;
      return {
        nev: t.nev,
        g: g,
        kcal: Math.round((t.kcal100 || 0) * k),
        p: r1((t.feherje100 || 0) * k),
        c: r1((t.szenhidrat100 || 0) * k),
        f: r1((t.zsir100 || 0) * k),
        biztos: t.biztos === 'pontos' || t.biztos === 'kozepes' ? t.biztos : 'durva',
        food: {
          id: 'ai' + Date.now().toString(36) + i,
          name: t.nev,
          kcal: Math.round(t.kcal100 || 0),
          p: r1(t.feherje100 || 0),
          c: r1(t.szenhidrat100 || 0),
          f: r1(t.zsir100 || 0),
          src: 'ai'
        }
      };
    });

    var ossze = { kcal: 0, p: 0, c: 0, f: 0 };
    tetelek.forEach(function (t) {
      ossze.kcal += t.kcal; ossze.p += t.p; ossze.c += t.c; ossze.f += t.f;
    });
    ossze.p = r1(ossze.p); ossze.c = r1(ossze.c); ossze.f = r1(ossze.f);

    return {
      tetelek: tetelek,
      nemErtett: b.nemErtett || [],
      ossze: ossze,
      durvaDb: tetelek.filter(function (t) { return t.biztos === 'durva'; }).length,
      allapot: tetelek.length === 0 ? 'nincs' : ((b.nemErtett || []).length ? 'reszben' : 'teljes'),
      forras: 'ai',
      megjegyzes: b.megjegyzes || ''
    };
  }

  /* Mindig teljesul: hiba eseten null, hogy a hivo visszaeshessen. */
  function becsul(leiras) {
    return fetch(VEGPONT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ leiras: leiras })
    }).then(function (r) {
      return r.json().then(function (d) { return { st: r.status, d: d }; });
    }).then(function (x) {
      if (x.st === 200 && x.d && x.d.becsles) { return atalakit(x.d.becsles); }
      return { hiba: (x.d && x.d.hiba) || 'ismeretlen', uzenet: (x.d && x.d.uzenet) || '' };
    }).catch(function () {
      return { hiba: 'halozat', uzenet: '' };
    });
  }

  return { becsul: becsul };
})();
