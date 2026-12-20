/* ==========================================================================
   Sunaplo - fiok es szinkron
   A naplo tovabbra is a telefonon el (offline is mukodik), a szerver a kozos
   masolat: ami valtozik, azt feltoltjuk, ami mashol valtozott, azt lehuzzuk.
   A token a localStorage-ban all, jelszo nincs: belepeskor e-mailben jon egy kod.
   ========================================================================== */
window.FIOK = (function () {
  'use strict';

  var KULCS = 'sunaplo.fiok.v1';
  var VEG = '/api/suni/';
  var fiok = null;          /* { token, id, email, nev } */
  var idozito = null;
  var fut = false;
  var ujraKell = false;
  var figyelok = [];

  try {
    var nyers = localStorage.getItem(KULCS);
    if (nyers) { fiok = JSON.parse(nyers); }
  } catch (e) { fiok = null; }

  function ment() {
    try {
      if (fiok) { localStorage.setItem(KULCS, JSON.stringify(fiok)); }
      else { localStorage.removeItem(KULCS); }
    } catch (e) { /* privat mod */ }
  }

  function belepve() { return !!(fiok && fiok.token); }
  function adat() { return fiok ? { email: fiok.email, nev: fiok.nev, id: fiok.id } : null; }

  function szol(allapot, reszlet) {
    figyelok.forEach(function (f) { try { f(allapot, reszlet); } catch (e) {} });
  }
  function figyel(f) { figyelok.push(f); }

  function hiv(ut, test) {
    return fetch(VEG + ut, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(test)
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        return { ok: r.ok, status: r.status, d: d };
      });
    });
  }

  /* --- belepes --------------------------------------------------------- */
  function kodKer(email, nev, meghivo) {
    return hiv('kod', { email: email, nev: nev, meghivo: meghivo }).then(function (x) {
      if (x.ok) { return { ok: true, uj: !!x.d.uj_fiok }; }
      return { ok: false, uzenet: x.d.error || 'Most nem sikerult kodot kerni.', meghivoKell: !!x.d.meghivo_kell };
    }).catch(function () {
      return { ok: false, uzenet: 'Nem erem el a szervert. Ellenorizd a netet.' };
    });
  }

  function belep(email, kod) {
    return hiv('belepes', { email: email, kod: kod }).then(function (x) {
      if (!x.ok || !x.d.token) {
        return { ok: false, uzenet: x.d.error || 'Nem sikerult a belepes.' };
      }
      fiok = {
        token: x.d.token,
        id: x.d.fiok && x.d.fiok.id,
        email: x.d.fiok && x.d.fiok.email,
        nev: x.d.fiok && x.d.fiok.nev,
        ota: null
      };
      ment();
      return { ok: true, fiok: x.d.fiok };
    }).catch(function () {
      return { ok: false, uzenet: 'Nem erem el a szervert. Ellenorizd a netet.' };
    });
  }

  function kilep() {
    fiok = null;
    ment();
    szol('kilepve');
  }

  /* --- szinkron -------------------------------------------------------- */
  /* A valtozasokat az allapot sajat `sync` blokkja tartja nyilvan: melyik napot
     mikor nyultuk hozza utoljara. A hasonlitast a hivo vegzi (app.js), mi csak
     azt kuldjuk fel, ami azota valtozott, hogy a szerver utoljara visszaigazolt. */
  function csomag(state) {
    var s = state.sync || {};
    var ota = s.ota || null;
    var otaMs = ota ? Date.parse(ota) : 0;
    var napok = {};
    Object.keys(s.napok || {}).forEach(function (k) {
      if (s.napok[k] > otaMs) {
        var nap = state.days[k];
        napok[k] = {
          alap: s.alap && s.alap[k] ? new Date(s.alap[k]).toISOString() : null,
          tetelek: (nap && nap.entries) || []
        };
      }
    });
    var test = { token: fiok.token, ota: ota, napok: napok };
    if ((s.suly || 0) > otaMs) { test.suly = { ertekek: state.weights || {} }; }
    if ((s.sajat || 0) > otaMs) {
      /* A `torolt` nem elhagyhato: a szerver a HIANYZO tetelbol nem kovetkeztet
         torlesre (egy elavult keszulek rovidebb listaja igy nem tudja kiuriteni a
         tobbit), tehat a torlest kifejezetten meg kell neveznie a kliensnek. */
      test.sajat = { lista: state.own || [], torolt: state.ownDeleted || [] };
    }
    if ((s.profil || 0) > otaMs) {
      test.profil = {
        nev: state.profile && state.profile.nev,
        avatar: state.profile && state.profile.avatar,
        celok: state.goals,
        beallitasok: state.settings,
        xp: state.xp,
        jelvenyek: state.badges
      };
    }
    return test;
  }

  /* kesz(valasz) -> a hivo vezeti at az allapotba. Itt nem nyulunk a state-hez,
     hogy a renderelessel egy helyen dontsunk. */
  function szinkron(state, kesz) {
    if (!belepve()) { return Promise.resolve({ ok: false, ok_nelkul: 'nincs-fiok' }); }
    if (fut) { ujraKell = true; return Promise.resolve({ ok: false, ok_nelkul: 'fut' }); }
    fut = true;
    szol('szinkron-indul');
    return hiv('szinkron', csomag(state)).then(function (x) {
      fut = false;
      if (x.status === 401) { kilep(); szol('lejart'); return { ok: false, ok_nelkul: 'lejart' }; }
      if (!x.ok) { szol('hiba', x.d && x.d.error); return { ok: false, ok_nelkul: 'hiba', uzenet: x.d && x.d.error }; }
      if (typeof kesz === 'function') { kesz(x.d); }
      szol('kesz', x.d);
      if (ujraKell) { ujraKell = false; setTimeout(function () { szinkron(state, kesz); }, 400); }
      return { ok: true, valasz: x.d };
    }).catch(function () {
      fut = false;
      szol('offline');
      return { ok: false, ok_nelkul: 'offline' };
    });
  }

  /* Minden mentes utan hivodik, de nem minden mentes utan megy ki keres:
     gepeles kozben kulonben minden billentyure kuldenenk egyet. */
  function utemez(state, kesz, keses) {
    if (!belepve()) { return; }
    if (idozito) { clearTimeout(idozito); }
    idozito = setTimeout(function () {
      idozito = null;
      szinkron(state, kesz);
    }, keses || 2500);
  }

  return {
    belepve: belepve, adat: adat, kodKer: kodKer, belep: belep, kilep: kilep,
    szinkron: szinkron, utemez: utemez, figyel: figyel
  };
})();
