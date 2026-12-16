/* ==========================================================================
   Professzor Suni - leiras-alapu becsles (frontend)

   FONTOS, es a felulet is ezt mondja: ez NEM mesterseges intelligencia.
   Kulcsszavakat keres a leirasban, es a sajat tablaibol osszeadja a tetelt.
   A fotobol SEMMIT nem olvas ki: a kepfelismeres a kesobbi AI dolga lesz,
   es addig a felulet ezt nem allitja maskent.
   ========================================================================== */
(function () {
  'use strict';

  function norm(s) {
    return (s || '').toString().toLowerCase()
      .normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  var SZAMOK = {
    egy: 1, ketto: 2, ket: 2, harom: 3, negy: 4, ot: 5, hat: 6, het: 7,
    nyolc: 8, kilenc: 9, tiz: 10, fel: 0.5, masfel: 1.5, par: 2, nehany: 2
  };

  /* abszolut egysegek: nem a tetel adagjabol szamolnak */
  var ABSZOLUT = {
    g: 1, gramm: 1, grammot: 1, dkg: 10, deka: 10, dekagramm: 10, kg: 1000, kilo: 1000,
    ml: 1, dl: 100, deci: 100, l: 1000, liter: 1000
  };

  /* adag-szeru egysegek, ha a tetelnek nincs sajat adagja */
  var ADAGOK = {
    db: 60, darab: 60, szelet: 40, adag: 200, tanyer: 350, tal: 350,
    pohar: 250, bogre: 250, csesze: 200, evokanal: 15, kanal: 15,
    kiskanal: 5, teaskanal: 5, marek: 30, szem: 10, karika: 15, gerezd: 5
  };

  var STOP = {
    es: 1, meg: 1, plusz: 1, egy: 1, a: 1, az: 1, hozza: 1, mellette: 1, volt: 1,
    ettem: 1, ittam: 1, reggel: 1, delben: 1, este: 1, ma: 1, kis: 1, nagy: 1,
    kicsi: 1, kb: 1, korulbelul: 1, keves: 1, sok: 1, vagy: 1, melle: 1,
    utana: 1, utanna: 1, kesobb: 1, elotte: 1, is: 1, nem: 1, csak: 1, mar: 1,
    delelott: 1, delutan: 1, ejjel: 1, kozben: 1, voltam: 1, lett: 1
  };

  var index = null;

  /* Az indexet a FOODS tombbol epitjuk, nem kezzel irt szinonimakbol:
     igy ha a tabla bovul, a Professzor is tobbet ert. */
  function indexEpit() {
    if (index) { return index; }
    index = { frazis: {}, kulcs: {} };
    if (typeof FOODS === 'undefined') { return index; }
    FOODS.forEach(function (f) {
      if (typeof f.kcal !== 'number') { return; }
      var n = norm(f.name);
      var tiszta = n.replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (!index.frazis[tiszta]) { index.frazis[tiszta] = f; }
      tiszta.split(' ').forEach(function (sz) {
        if (sz.length < 3) { return; }
        var regi = index.kulcs[sz];
        /* Utkozesnel az a tetel nyer, amelyiknek a NEVE ezzel a szoval KEZDODIK:
           a nevet vezeto szo mondja meg, mirol szol a tetel. ("csirkemell" ->
           "Csirkemell, sult naturt", nem "Rantott csirkemell".) Holtversenyben
           a rovidebb, altalanosabb nev. */
        if (!regi) { index.kulcs[sz] = f; return; }
        var regiFej = norm(regi.name).indexOf(sz) === 0;
        var ujFej = tiszta.indexOf(sz) === 0;
        if (ujFej && !regiFej) { index.kulcs[sz] = f; return; }
        if (ujFej === regiFej && norm(regi.name).length > n.length) { index.kulcs[sz] = f; }
      });
    });
    return index;
  }

  function tokenek(szoveg) {
    return norm(szoveg).replace(/[^a-z0-9., ]+/g, ' ').replace(/,/g, ' ')
      .split(/\s+/).filter(function (t) { return t.length > 0; });
  }

  function szamE(t) {
    if (/^[0-9]+([.][0-9]+)?$/.test(t)) { return parseFloat(t); }
    if (Object.prototype.hasOwnProperty.call(SZAMOK, t)) { return SZAMOK[t]; }
    return null;
  }

  /* "15dkg", "200g" egyben irva */
  function osszevontMennyiseg(t) {
    var m = /^([0-9]+([.][0-9]+)?)([a-z]+)$/.exec(t);
    if (!m) { return null; }
    var e = m[3];
    if (!Object.prototype.hasOwnProperty.call(ABSZOLUT, e)) { return null; }
    return { szam: parseFloat(m[1]), egyseg: e };
  }

  function tetelKereses(toks, i) {
    var ix = indexEpit();
    var n;
    for (n = 3; n >= 1; n--) {
      if (i + n > toks.length) { continue; }
      var frazis = toks.slice(i, i + n).join(' ');
      if (ix.frazis[frazis]) { return { food: ix.frazis[frazis], hossz: n, pontos: true }; }
    }
    /* egy szo, toldalekkal: a token a kulcsszoval KEZDODJON */
    var t = toks[i];
    if (t.length >= 3) {
      var legjobb = null, legjobbKulcs = '';
      Object.keys(ix.kulcs).forEach(function (k) {
        if (t.indexOf(k) !== 0) { return; }
        if (k.length < 4 && t.length > k.length + 4) { return; }
        if (k.length > legjobbKulcs.length) { legjobbKulcs = k; legjobb = ix.kulcs[k]; }
      });
      if (legjobb) { return { food: legjobb, hossz: 1, pontos: t === legjobbKulcs }; }
    }
    return null;
  }

  function grammSzamitas(food, menny, egyseg) {
    if (egyseg && Object.prototype.hasOwnProperty.call(ABSZOLUT, egyseg)) {
      return { g: (menny || 1) * ABSZOLUT[egyseg], biztos: 'pontos' };
    }
    var db = menny || 1;
    if (food.serving && food.serving.g) {
      return { g: db * food.serving.g, biztos: egyseg ? 'kozepes' : (menny ? 'kozepes' : 'durva') };
    }
    if (egyseg && Object.prototype.hasOwnProperty.call(ADAGOK, egyseg)) {
      return { g: db * ADAGOK[egyseg], biztos: 'durva' };
    }
    return { g: db * 100, biztos: 'durva' };
  }

  function becsul(szoveg) {
    var toks = tokenek(szoveg);
    var tetelek = [];
    var nemErtett = [];
    var i = 0;

    while (i < toks.length) {
      var menny = null, egyseg = null, lepes = 0;

      var ossz = osszevontMennyiseg(toks[i]);
      if (ossz) { menny = ossz.szam; egyseg = ossz.egyseg; lepes = 1; }
      else {
        var sz = szamE(toks[i]);
        if (sz !== null) {
          menny = sz; lepes = 1;
          var kov = toks[i + 1];
          if (kov && (ABSZOLUT[kov] !== undefined || ADAGOK[kov] !== undefined)) {
            egyseg = kov; lepes = 2;
          }
        }
      }

      var j = i + lepes;
      if (j >= toks.length) {
        if (lepes === 0) { if (!STOP[toks[i]] && toks[i].length >= 4) { nemErtett.push(toks[i]); } i++; }
        else { i = j; }
        continue;
      }

      var tal = tetelKereses(toks, j);
      if (tal) {
        var g = grammSzamitas(tal.food, menny, egyseg);
        var k = g.g / 100;
        tetelek.push({
          food: tal.food,
          nev: tal.food.name,
          g: Math.round(g.g),
          kcal: Math.round(tal.food.kcal * k),
          p: Math.round(tal.food.p * k * 10) / 10,
          c: Math.round(tal.food.c * k * 10) / 10,
          f: Math.round(tal.food.f * k * 10) / 10,
          biztos: g.biztos,
          talalat: tal.pontos ? 'nev' : 'toldalek'
        });
        i = j + tal.hossz;
      } else {
        if (lepes === 0 && !STOP[toks[i]] && toks[i].length >= 4) { nemErtett.push(toks[i]); }
        i = (lepes === 0) ? i + 1 : j;
      }
    }

    var ossze = { kcal: 0, p: 0, c: 0, f: 0 };
    tetelek.forEach(function (t) {
      ossze.kcal += t.kcal; ossze.p += t.p; ossze.c += t.c; ossze.f += t.f;
    });
    ossze.p = Math.round(ossze.p * 10) / 10;
    ossze.c = Math.round(ossze.c * 10) / 10;
    ossze.f = Math.round(ossze.f * 10) / 10;

    var durva = tetelek.filter(function (t) { return t.biztos === 'durva'; }).length;
    return {
      tetelek: tetelek,
      nemErtett: nemErtett,
      ossze: ossze,
      durvaDb: durva,
      /* harom allapot, nem ketto: ertettem / reszben / egyaltalan nem */
      allapot: tetelek.length === 0 ? 'nincs' : (nemErtett.length > 0 ? 'reszben' : 'teljes')
    };
  }

  window.PROF = { becsul: becsul, norm: norm };
})();
