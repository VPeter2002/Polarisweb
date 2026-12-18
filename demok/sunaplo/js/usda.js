/* ==========================================================================
   Sunaplo - USDA FoodData Central layer (ingredient level, per 100 g)
   Source: USDA FoodData Central, Foundation Foods 2026-10-29 + SR Legacy 2018-04.
   Public domain (CC0 1.0), so unlike the Open Food Facts pack it carries no
   share-alike obligation; the two tables are kept in separate files for that reason.
   Loaded lazily: nothing is fetched until the user searches for an ingredient.
   ========================================================================== */
window.USDA = (function () {
  'use strict';

  var sorok = null, toltes = null, hiba = null;

  /* Same base trick as the OFF layer: the deploy transform rewrites HTML
     attributes only, so read the already-fixed stylesheet href. */
  function alap() {
    if (window.OFF && OFF.alap) { return OFF.alap(); }
    var l = document.querySelector('link[rel="stylesheet"][href*="style.css"]');
    return l ? l.getAttribute('href').replace(/css\/style\.css.*$/, '') : '';
  }

  function norm(s) {
    return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  /* [id, nev(angol), hu, kcal, p, c, f, rost] */
  function sorToFood(r) {
    return {
      id: 'usda' + r[0],
      name: r[2] || r[1],
      brand: r[2] ? '' : 'USDA',
      eredeti: r[1],
      kcal: r[3] || 0,
      p: r[4] || 0,
      c: r[5] || 0,
      f: r[6] || 0,
      rost: r[7] || 0,
      src: 'usda'
    };
  }

  function betolt() {
    if (toltes) { return toltes; }
    toltes = fetch(alap() + 'data/usda-alap.json')
      .then(function (r) {
        if (!r.ok) { throw new Error('HTTP ' + r.status); }
        return r.json();
      })
      .then(function (d) {
        sorok = d.sorok || [];
        return sorok.length;
      })
      .catch(function (e) {
        hiba = e;
        sorok = [];
        return 0;
      });
    return toltes;
  }

  /* Hungarian name first, English description second, so a Hungarian query
     never drowns in English rows it only matched by accident. */
  function keres(q, max) {
    if (!sorok || !q) { return []; }
    var n = norm(q), hu0 = [], hu1 = [], en = [];
    for (var i = 0; i < sorok.length; i++) {
      var r = sorok[i];
      if (r[2]) {
        var ph = norm(r[2]).indexOf(n);
        if (ph === 0) { hu0.push(r); continue; }
        if (ph > 0) { hu1.push(r); continue; }
      }
      if (n.length >= 3 && norm(r[1]).indexOf(n) > -1) { en.push(r); }
      if (hu0.length + hu1.length + en.length >= max * 4) { break; }
    }
    return hu0.concat(hu1, en).slice(0, max).map(sorToFood);
  }

  /* Ugyanaz a cel, mint az OFF retegben: a KIIRT nevhez kell az osszes normalizaltan
     egyezo irasmod, teljes tablabol, hogy az egyertelmuseget meg lehessen merni.
     A nev itt is ugy all ossze, ahogy a sorToFood csinalja (magyar nev, ha van). */
  function nevAlakok(nev) {
    var n = norm(nev), ki = [];
    if (!sorok || !n) { return ki; }
    for (var i = 0; i < sorok.length; i++) {
      var s = sorok[i][2] || sorok[i][1];
      if (norm(s) === n) {
        var k = (s || '').toLowerCase();
        if (ki.indexOf(k) === -1) { ki.push(k); }
      }
    }
    return ki;
  }

  function allapot() {
    return { betoltve: !!sorok, darab: sorok ? sorok.length : 0, hiba: hiba };
  }

  return { betolt: betolt, keres: keres, nevAlakok: nevAlakok, allapot: allapot, norm: norm };
})();
