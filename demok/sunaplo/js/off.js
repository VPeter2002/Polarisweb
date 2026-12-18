/* ==========================================================================
   Sunaplo - Open Food Facts layer (Hungarian subset, built from the CSV dump)
   Source: Open Food Facts, ODbL 1.0. Values are per 100 g.
   The pack is loaded lazily: nothing is fetched until the user searches or scans.
   ========================================================================== */
window.OFF = (function () {
  'use strict';

  /* The deploy transform rewrites HTML attributes only, never a path built in JS.
     So derive the base from a stylesheet link that the transform already fixed:
     locally this yields '', under /demok/sunaplo it yields '/demok/sunaplo/'. */
  function alap() {
    var l = document.querySelector('link[rel="stylesheet"][href*="style.css"]');
    if (!l) { return ''; }
    return l.getAttribute('href').replace(/css\/style\.css.*$/, '');
  }

  var sorok = null, kodIndex = null, toltes = null, hiba = null;

  function sorToFood(r) {
    var f = {
      id: 'off' + r[0],
      code: r[0],
      name: r[1],
      brand: r[2] || '',
      kcal: r[3] || 0,
      p: r[4] || 0,
      c: r[5] || 0,
      f: r[6] || 0,
      src: 'off'
    };
    if (r[7]) { f.serving = { label: '1 adag', g: r[7] }; }
    return f;
  }

  function betolt() {
    if (toltes) { return toltes; }
    toltes = fetch(alap() + 'data/off-hu.json')
      .then(function (r) {
        if (!r.ok) { throw new Error('HTTP ' + r.status); }
        return r.json();
      })
      .then(function (d) {
        sorok = d.sorok || [];
        kodIndex = {};
        for (var i = 0; i < sorok.length; i++) { kodIndex[sorok[i][0]] = sorok[i]; }
        return sorok.length;
      })
      .catch(function (e) {
        hiba = e;
        sorok = []; kodIndex = {};
        return 0;
      });
    return toltes;
  }

  /* Accent-insensitive, so "turo" finds "túró". */
  function norm(s) {
    return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  function keres(q, max) {
    if (!sorok || !q) { return []; }
    var n = norm(q), ki = [], elol = [];
    for (var i = 0; i < sorok.length && ki.length + elol.length < max * 4; i++) {
      var r = sorok[i];
      var p = norm(r[1]).indexOf(n);
      if (p === 0) { elol.push(r); }
      else if (p > 0 || norm(r[2]).indexOf(n) > -1) { ki.push(r); }
    }
    return elol.concat(ki).slice(0, max).map(sorToFood);
  }

  /* A KIIRT NEV es a TAPERTEK-FORRAS ket kulon dontes (b5fcc3d7 kartya). Ehhez a
     TELJES tablat kell vegigolvasni, nem a keres() top-N-jet: egy levagott talalati
     lista EGYETLEN irasmodot mutatna ott is, ahol tobb van, tehat pont az
     egyertelmuseget mernenk el rosszul. Visszaad: a normalizaltan EGYEZO sorok
     kisbetus irasmodjai, ismetles nelkul. */
  function nevAlakok(nev) {
    var n = norm(nev), ki = [];
    if (!sorok || !n) { return ki; }
    for (var i = 0; i < sorok.length; i++) {
      var s = sorok[i][1];
      if (norm(s) === n) {
        var k = (s || '').toLowerCase();
        if (ki.indexOf(k) === -1) { ki.push(k); }
      }
    }
    return ki;
  }

  function kod(c) {
    if (!kodIndex) { return null; }
    var r = kodIndex[String(c)];
    return r ? sorToFood(r) : null;
  }

  /* Only for codes missing from the local pack: a single product query. */
  function elo(c) {
    var u = 'https://world.openfoodfacts.org/api/v2/product/' + encodeURIComponent(c)
          + '.json?fields=code,product_name,brands,serving_quantity,nutriments';
    return fetch(u).then(function (r) {
      if (!r.ok) { return null; }
      return r.json();
    }).then(function (d) {
      if (!d || d.status !== 1 || !d.product) { return null; }
      var p = d.product, nu = p.nutriments || {};
      var kcal = nu['energy-kcal_100g'];
      var nev = (p.product_name || '').trim();
      if (!nev || kcal === undefined || kcal === null) { return null; }
      var pr = nu.proteins_100g || 0, ch = nu.carbohydrates_100g || 0, zs = nu.fat_100g || 0;
      if (pr === 0 && ch === 0 && zs === 0) { return null; }  /* false data, not missing */
      var f = {
        id: 'off' + p.code, code: String(p.code), name: nev,
        brand: (p.brands || '').trim(), kcal: Math.round(kcal * 10) / 10,
        p: pr, c: ch, f: zs, src: 'off-elo'
      };
      if (p.serving_quantity > 0 && p.serving_quantity <= 2000) {
        f.serving = { label: '1 adag', g: +p.serving_quantity };
      }
      return f;
    }).catch(function () { return null; });
  }

  function allapot() {
    return { betoltve: !!sorok, darab: sorok ? sorok.length : 0, hiba: hiba };
  }

  return { alap: alap, betolt: betolt, keres: keres, kod: kod, elo: elo,
           nevAlakok: nevAlakok, allapot: allapot };
})();
