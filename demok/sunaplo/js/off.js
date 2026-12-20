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

  /* --- gyorstar -------------------------------------------------------
     Amit elesben kerdezunk le (vonalkod vagy nev), az eddig elveszett: ugyanaz a
     kod masnap ujra halozatot kert, repulogep-uzemmodban pedig semmit nem adott.
     A talalatot ezert eltesszuk. Nem szinkronizaljuk: az OFF-bol barmikor ujra
     levezetheto, tehat nem a felhasznalo adata, csak egy helyi gyorsito. */
  var TAR_KULCS = 'sunaplo.off.tar.v1';
  var TAR_MAX = 400;
  var tar = null;

  function tarBetolt() {
    if (tar) { return tar; }
    try { tar = JSON.parse(localStorage.getItem(TAR_KULCS) || '{}') || {}; }
    catch (e) { tar = {}; }
    return tar;
  }

  function tarMent() {
    try {
      var t = tarBetolt();
      var k = Object.keys(t);
      if (k.length > TAR_MAX) {
        /* a legregebben latottak esnek ki, nem a legregebben mentettek */
        k.sort(function (a, b) { return (t[a].lat || 0) - (t[b].lat || 0); });
        for (var i = 0; i < k.length - TAR_MAX; i++) { delete t[k[i]]; }
      }
      localStorage.setItem(TAR_KULCS, JSON.stringify(t));
    } catch (e) { /* tele a tarhely: a gyorstar elhagyhato, a mukodes nem fugg tole */ }
  }

  function tarba(f) {
    if (!f || !f.code) { return f; }
    var t = tarBetolt();
    t[String(f.code)] = { f: f, lat: Date.now() };
    tarMent();
    return f;
  }

  function tarbol(c) {
    var t = tarBetolt(), e = t[String(c)];
    if (!e || !e.f) { return null; }
    e.lat = Date.now();
    tarMent();
    return e.f;
  }

  /* Az OFF brands mezoje a ket vegponton MAS alaku: a v2 sztringet ad
     ("Pottyos"), a keresoszolgaltatas tombot nyelv-elotaggal (["xx:Pottyos"]). */
  function markaNev(b) {
    if (!b) { return ''; }
    var s = Array.isArray(b) ? b[0] : b;
    return String(s || '').replace(/^[a-z]{2}:/, '').trim();
  }

  function nyersToFood(code, nev, marka, nu, adagG) {
    var kcal = nu ? nu['energy-kcal_100g'] : null;
    nev = (nev || '').trim();
    if (!nev) { return null; }
    /* Az OFF-ban a nev gyakran csupa kisbetu ("peroni"), mert ugy gepelte be, aki
       feltoltotte. A sajat listaban ez ranezesre hibanak latszik. Csak akkor
       nagybetusitjuk a kezdobetut, ha az EGESZ nev kisbetus: egy "iPhone"-szeru
       sajat irasmodot nem irunk at. */
    if (nev === nev.toLowerCase()) { nev = nev.charAt(0).toUpperCase() + nev.slice(1); }
    if (kcal === undefined || kcal === null || kcal === '') {
      /* Az OFF ismeri a terméket, de a tapertekét meg senki nem toltotte fel.
         Ez NEM ugyanaz, mint az ismeretlen kod, es nem is szabad nullanak venni:
         a nevet visszaadjuk, a szamokat nem talaljuk ki. Merve 2026-12-20 a
         5901359154954 (Peroni 330 ml) kodon, amit a bolti vonalkod-olvasas talalt
         meg, es aminel az OFF allapota "nutrition-facts-to-be-completed". */
      return { hianyos: true, code: String(code), name: nev, brand: markaNev(marka), src: 'off-hianyos' };
    }
    var pr = nu.proteins_100g || 0, ch = nu.carbohydrates_100g || 0, zs = nu.fat_100g || 0;
    if (pr === 0 && ch === 0 && zs === 0) {
      return { hianyos: true, code: String(code), name: nev, brand: markaNev(marka), src: 'off-hianyos' };
    }
    var f = {
      id: 'off' + code, code: String(code), name: nev, brand: markaNev(marka),
      kcal: Math.round(kcal * 10) / 10,
      p: Math.round(pr * 10) / 10, c: Math.round(ch * 10) / 10, f: Math.round(zs * 10) / 10,
      src: 'off-elo'
    };
    if (adagG > 0 && adagG <= 2000) { f.serving = { label: '1 adag', g: +adagG }; }
    return f;
  }

  /* Accent-insensitive Accent-insensitive, so "turo" finds "túró". */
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
    var r = kodIndex ? kodIndex[String(c)] : null;
    if (r) { return sorToFood(r); }
    /* A letoltott csomag utan a gyorstar is helyi talalat: halozat nelkul is megvan. */
    return tarbol(c);
  }

  /* Only for codes missing from the local pack: a single product query.
     Harom kimenet, nem ketto: talalat / "ismeri de nincs tapertek" / nincs talalat.
     A kozepsot kulon kell kezelni, kulonben egy letezo termek ismeretlen kodkent
     esik ki, es a felhasznalo ujra beirhatja a nevet is. */
  function elo(c) {
    var meglevo = tarbol(c);
    if (meglevo) { return Promise.resolve(meglevo); }
    var u = 'https://world.openfoodfacts.org/api/v2/product/' + encodeURIComponent(c)
          + '.json?fields=code,product_name,brands,serving_quantity,nutriments';
    return fetch(u).then(function (r) {
      if (!r.ok) { return null; }
      return r.json();
    }).then(function (d) {
      if (!d || d.status !== 1 || !d.product) { return null; }
      var p = d.product;
      var f = nyersToFood(p.code, p.product_name, p.brands, p.nutriments || {}, p.serving_quantity);
      if (f && !f.hianyos) { tarba(f); }
      return f;
    }).catch(function () { return null; });
  }

  /* Elo NEV-keres. A helyi csomag 9280 magyar termeket tartalmaz, az OFF viszont
     milliokat: ami nincs a csomagban, arra eddig semmit nem talaltunk nev szerint.
     A regi kereso-vegpontok (api/v2/search, cgi/search.pl) 2026-12-20-an merve
     503-at adtak, a search.openfoodfacts.org viszont valaszol -- ezert ez. */
  function eloKeres(q, max) {
    q = (q || '').trim();
    if (q.length < 3) { return Promise.resolve([]); }
    var n = norm(q);
    var u = 'https://search.openfoodfacts.org/search?q=' + encodeURIComponent(q)
          + '&page_size=' + Math.min(max || 10, 25)
          + '&fields=code,product_name,brands,nutriments,product_quantity';
    return fetch(u).then(function (r) {
      if (!r.ok) { throw new Error('HTTP ' + r.status); }
      return r.json();
    }).then(function (d) {
      var ki = [], latott = {};
      /* A kereso OR-ral illeszt es pontszam szerint rangsorol, tehat a lista
         vegen mar olyan is van, aminek semmi koze a kerdeshez: merve 2026-12-20
         a "kinder bueno" tizenot talalata kozott egy Lambrusco es egy nevtelen
         sor. Ezert megkoveteljuk, hogy a kerdes MINDEN erdemi szava szerepeljen
         a nevben vagy a markaban. */
      var szavak = n.split(/\s+/).filter(function (w) { return w.length >= 3; });
      (d && d.hits ? d.hits : []).forEach(function (h) {
        var f = nyersToFood(h.code, h.product_name, h.brands, h.nutriments || {}, h.product_quantity);
        /* A talalati listaba csak a szamokkal rendelkezo tetel kerul be: egy
           tapertek nelkuli sor ott nem dontheto el, csak zavarna. Vonalkodnal mas
           a helyzet, ott egy konkret termekre kerdezunk ra. */
        if (!f || f.hianyos) { return; }
        var hol = norm(f.name + ' ' + f.brand);
        for (var i = 0; i < szavak.length; i++) {
          if (hol.indexOf(szavak[i]) === -1) { return; }
        }
        /* Ugyanaz a termek tizenegy kulon vonalkodon is all az OFF-ban, egymastol
           par kalorias elteressel. A felhasznalonak egy sor kell, nem tizenegy:
           nev szerint az ELSOT tartjuk meg, mert a kereso pontszam szerint rendez. */
        var kulcs = norm(f.name);
        if (latott[kulcs]) { return; }
        latott[kulcs] = 1;
        ki.push(tarba(f));
      });
      return ki;
    }).catch(function () { return []; });
  }

  function allapot() {
    return { betoltve: !!sorok, darab: sorok ? sorok.length : 0, hiba: hiba };
  }

  return { alap: alap, betolt: betolt, keres: keres, kod: kod, elo: elo,
           eloKeres: eloKeres, tarba: tarba, tarbol: tarbol,
           nevAlakok: nevAlakok, allapot: allapot };
})();
