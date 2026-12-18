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

  /* A modell azt mondja meg, MI es MENNYI; a tapertek viszont a sajat tablainkbol
     jojjon, ha ismerjuk a tetelt: azok mert adatok, a modell szama becsles. Merve
     2026-12-17.
     2026-12-18 (b5fcc3d7): a MEGJELENITETT NEV es a TAPERTEK-FORRAS ketto kulon dontes.
     Ha a tetelnek van tapertek-parja, onnan jon a nev is (valtozatlan ag). Ha NINCS,
     a szamok maradnak a modelle, de a nev attol meg a mi irasmodunkra hozhato, amikor
     a tablaban egyertelmu az alak -- erre valo a nev-kereso, es csak az ekezeteket
     valtoztatja, a szavakat soha. */
  function tablahozIgazit(tetelek, keresok) {
    var tapKereso = keresok && (keresok.tapertek || (typeof keresok === 'function' ? keresok : null));
    var nevKereso = keresok && keresok.nev;
    if (!tapKereso && !nevKereso) { return tetelek; }
    return tetelek.map(function (t) {
      var f = tapKereso ? tapKereso(t.nev) : null;
      if (f) {
        var k = t.g / 100;
        t.nev = f.name;
        t.kcal = Math.round(f.kcal * k);
        t.p = r1(f.p * k);
        t.c = r1(f.c * k);
        t.f = r1(f.f * k);
        t.food = f;
        t.tablabol = true;
        return t;
      }
      var nev = nevKereso ? nevKereso(t.nev) : null;
      if (nev && nev !== t.nev) { t.nev = nev; t.nevIgazitva = true; }
      return t;
    });
  }

  function ujraOsszegez(r) {
    var o = { kcal: 0, p: 0, c: 0, f: 0 };
    r.tetelek.forEach(function (t) { o.kcal += t.kcal; o.p += t.p; o.c += t.c; o.f += t.f; });
    r.ossze = { kcal: o.kcal, p: r1(o.p), c: r1(o.c), f: r1(o.f) };
    r.tablabolDb = r.tetelek.filter(function (t) { return t.tablabol; }).length;
    r.nevIgazitottDb = r.tetelek.filter(function (t) { return t.nevIgazitva; }).length;
    return r;
  }

  /* A telefon kamerajabol 3-6 MB-os kep jon, amibol a modellnek semmi haszna: a
     hosszabb oldalt 768 pixelre huzzuk le es JPEG-kent kuldjuk. Igy a feltoltes is
     gyors, es a kep utani szamla is tized akkora. */
  function kepElokeszit(file) {
    return new Promise(function (kesz) {
      if (!file) { kesz(null); return; }
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var max = 768;
        var ar = Math.min(1, max / Math.max(img.width, img.height));
        var w = Math.max(1, Math.round(img.width * ar));
        var h = Math.max(1, Math.round(img.height * ar));
        var c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        try {
          var dataUrl = c.toDataURL('image/jpeg', 0.82);
          kesz({ mime: 'image/jpeg', adat: dataUrl.split(',')[1] });
        } catch (e) { kesz(null); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); kesz(null); };
      img.src = url;
    });
  }

  /* Mindig teljesul: hiba eseten hiba-objektum, hogy a hivo visszaeshessen. */
  /* keresok: { tapertek: fn(nev)->food|null, nev: fn(nev)->irasmod|null } */
  function becsul(leiras, keresok, kep) {
    return fetch(VEGPONT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(kep ? { leiras: leiras, kep: kep } : { leiras: leiras })
    }).then(function (r) {
      return r.json().then(function (d) { return { st: r.status, d: d }; });
    }).then(function (x) {
      if (x.st === 200 && x.d && x.d.becsles) {
        var r = atalakit(x.d.becsles);
        r.kepbol = !!x.d.kepbol;
        r.tetelek = tablahozIgazit(r.tetelek, keresok);
        return ujraOsszegez(r);
      }
      return { hiba: (x.d && x.d.hiba) || 'ismeretlen', uzenet: (x.d && x.d.uzenet) || '' };
    }).catch(function () {
      return { hiba: 'halozat', uzenet: '' };
    });
  }

  return { becsul: becsul, kepElokeszit: kepElokeszit };
})();
