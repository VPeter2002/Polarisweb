/* Atvaltas: a nap vegi kcal-szam kozertheto peldakban.
 *
 * Harom szabaly tartja ezt egyben, es mind a harom a tulajdonos kerese:
 *   1. MOZGAS NINCS benne. Egy naplozo appban a "ezt ennyi futassal dolgozod
 *      le" mondat szegyent kelt, es attol hagyja abba az ember.
 *   2. A szam a VALODI napbol skalazodik, nem fix lista: minden pelda egy
 *      osztas, tehat 300 kcal-ra is ertelmes marad.
 *   3. Naponta ketto latszik, a datumbol szamolva, igy ujrarajzolasra nem
 *      ugral, masnap viszont mas ket pelda jon.
 *
 * Minden `min` azt mondja, hany kcal alatt NEM hasznalhato az adott pelda
 * (kulonben "0,2 mosogep" tipusu mondatok szuletnenek). A szamok kozelitesek:
 * az allatok napi igenye fajon belul is szor, a lombkorona hatasfoka szinten.
 * Ezert all a kartya aljan, hogy nagyjabol.
 */
(function () {
  'use strict';

  var WH = 1.163;          /* 1 kcal watt-oraban */
  var MJ = 0.004184;       /* 1 kcal megajoule-ban */

  function sz(n) {
    if (n >= 100) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
    if (n >= 10) { return String(Math.round(n)); }
    return (Math.round(n * 10) / 10).toString().replace('.', ',');
  }

  var PELDAK = [
    /* --- fizika --- */
    { csop: 'fizika', ikon: '🔋', min: 30,
      f: function (k) { return sz(k * WH / 15) + ' telefon-töltés'; } },
    { csop: 'fizika', ikon: '🫖', min: 80,
      f: function (k) { return sz(k / 80) + ' liter víz felforralása hidegről'; } },
    { csop: 'fizika', ikon: '💡', min: 60,
      f: function (k) { var o = k * WH / 8; return o >= 48
        ? 'egy LED izzó ' + sz(o / 24) + ' napig égne belőle'
        : 'egy LED izzó ' + sz(o) + ' óráig égne belőle'; } },
    { csop: 'fizika', ikon: '⚡', min: 240,
      f: function (k) { return sz(k * MJ) + ' megajoule'; } },
    { csop: 'fizika', ikon: '🚗', min: 150,
      f: function (k) { return 'egy villanyautó ' + sz(k * WH / 150) + ' kilométert menne vele'; } },
    { csop: 'fizika', ikon: '🔌', min: 15,
      f: function (k) { return sz(k * WH / 3.9) + ' ceruzaelem'; } },
    { csop: 'fizika', ikon: '❄️', min: 80,
      f: function (k) { return sz(k / 80) + ' kiló hó megolvasztása'; } },

    /* --- sun --- */
    { csop: 'sun', ikon: '🦔', min: 60,
      f: function (k) { return 'Bogáncs ' + sz(k / 60) + ' napig lakna jól belőle'; } },
    { csop: 'sun', ikon: '😴', min: 225,
      f: function (k) { return 'a sün téli álmának ' + sz(k / 2250 * 100) + ' százaléka'; } },

    /* --- allatok --- */
    { csop: 'allat', ikon: '🐦', min: 10,
      f: function (k) { return 'egy kolibri ' + sz(k / 10) + ' napig élne belőle'; } },
    { csop: 'allat', ikon: '🐤', min: 14,
      f: function (k) { return 'egy széncinege ' + sz(k / 14) + ' téli napja'; } },
    { csop: 'allat', ikon: '🐭', min: 17,
      f: function (k) { return 'egy mezei egér ' + sz(k / 17) + ' napja'; } },
    { csop: 'allat', ikon: '🐝', min: 92,
      f: function (k) { var o = k / 2200 * 24; return o >= 24
        ? 'egy ötvenezres méhkaptár ' + sz(o / 24) + ' napja'
        : 'egy ötvenezres méhkaptár ' + sz(o) + ' órája'; } },
    { csop: 'allat', ikon: '🐘', min: 60,
      f: function (k) { return 'egy elefánt ' + sz(k / 80000 * 24 * 60) + ' perc alatt eszi meg'; } },
    { csop: 'allat', ikon: '🐋', min: 1050,
      f: function (k) { return 'egy kék bálna ' + sz(k / 1.5e6 * 24 * 60) + ' perc alatt eszi meg'; } },
    { csop: 'allat', ikon: '🐿️', min: 50,
      f: function (k) { var g = k / 5; return g >= 1000
        ? sz(g / 1000) + ' kiló mókus-makk'
        : sz(g) + ' gramm mókus-makk'; } },

    /* --- novenyek --- */
    { csop: 'noveny', ikon: '🌿', min: 60,
      f: function (k) { return sz(k / 60) + ' négyzetméternyi lomb egynapi munkája'; } },
    { csop: 'noveny', ikon: '🌳', min: 215,
      f: function (k) { var kg = k / 4300; return kg >= 1
        ? sz(kg) + ' kiló fa megnövesztése'
        : sz(kg * 100) + ' deka fa megnövesztése'; } },
    { csop: 'noveny', ikon: '☀️', min: 100,
      f: function (k) { var p = k * WH / 1000 * 60; return p >= 120
        ? sz(p / 60) + ' óra napsütés egy négyzetméteren'
        : sz(p) + ' perc napsütés egy négyzetméteren'; } },

    /* --- hetkoznapok --- */
    { csop: 'hetkoznap', ikon: '🍞', min: 250,
      f: function (k) { var kg = k / 2500; return kg >= 1
        ? sz(kg) + ' kiló kenyér'
        : sz(kg * 100) + ' deka kenyér'; } },
    { csop: 'hetkoznap', ikon: '🧊', min: 350,
      f: function (k) { return 'egy hűtőszekrény ' + sz(k * WH / 350) + ' napig megy belőle'; } },
    { csop: 'hetkoznap', ikon: '🧺', min: 900,
      f: function (k) { return sz(k * WH / 1000) + ' mosás hatvan fokon'; } },
    { csop: 'hetkoznap', ikon: '💻', min: 50,
      f: function (k) { return 'egy laptop ' + sz(k * WH / 45) + ' óráig'; } },
    { csop: 'hetkoznap', ikon: '📶', min: 210,
      f: function (k) { return 'a wifi-router ' + sz(k * WH / 10 / 24) + ' napig'; } },
    { csop: 'hetkoznap', ikon: '⛽', min: 200,
      f: function (k) { var l = k / 8300; return l >= 1
        ? sz(l) + ' liter benzin'
        : sz(l * 10) + ' deci benzin'; } },
    { csop: 'hetkoznap', ikon: '🕯️', min: 800,
      f: function (k) { return sz(k / 800) + ' gyertya'; } }
  ];

  /* A nap kulcsabol kepzett allando szam: ugyanaz a nap ugyanazt a ket peldat
     adja, barhanyszor rajzolunk ujra. */
  function mag(kulcs) {
    var h = 2166136261;
    for (var i = 0; i < kulcs.length; i++) {
      h ^= kulcs.charCodeAt(i);
      h = (h * 16777619) >>> 0;
    }
    h ^= h >>> 13;
    return (h * 2654435761 >>> 0) % 1000003;
  }

  /* Ket pelda, KULON csoportbol: ket allat egymas mellett unalmas lenne. */
  function peldak(kcal, kulcs, db) {
    var jo = PELDAK.filter(function (p) { return kcal >= p.min; });
    if (!jo.length) { return []; }
    var m = mag(kulcs || '');
    var ki = [];
    var hasznalt = {};
    for (var kor = 0; kor < 2 && ki.length < (db || 2); kor++) {
      for (var i = 0; i < jo.length && ki.length < (db || 2); i++) {
        var p = jo[(m + i * 7 + kor * 3) % jo.length];
        if (kor === 0 && hasznalt[p.csop]) { continue; }
        if (ki.indexOf(p) !== -1) { continue; }
        hasznalt[p.csop] = 1;
        ki.push(p);
      }
    }
    return ki.map(function (p) { return { ikon: p.ikon, szoveg: p.f(kcal) }; });
  }

  window.ATVALTAS = { peldak: peldak, keszlet: PELDAK.length };
}());
