/* ==========================================================================
   Sunaplo - app logic (prototype)
   State lives in localStorage. No backend yet: the food table comes from
   js/data.js and is demo data.
   ========================================================================== */
(function () {
  'use strict';

  var KEY = 'sunaplo.v1';
  var $ = function (id) { return document.getElementById(id); };
  var state = null;

  /* ---------------- dates ---------------- */
  function dayKey(offset) {
    var d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + (offset || 0));
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function shortDayName(offset) {
    var names = ['V', 'H', 'K', 'Sze', 'Cs', 'P', 'Szo'];
    var d = new Date();
    d.setDate(d.getDate() + offset);
    return names[d.getDay()];
  }

  /* ---------------- state ---------------- */
  function defaultState() {
    return {
      goals: { kcal: 2200, p: 140, c: 250, f: 70 },
      days: {},
      own: [],
      xp: 0,
      badges: [],
      scans: 0,
      quests: { date: '', list: [] },
      settings: { remEve: true, remStreak: true, wHide: false },
      weights: {},
      profile: null,
      /* A naplo ELOTTI sorozat, amit a szerver ad (suni_fiokok.kezdo_sorozat).
         `kezdoSorozatNap` a horgony: AZON a napon volt a sorozat ennyi. */
      kezdoSorozat: 0,
      kezdoSorozatNap: null,
      /* Mi valtozott azota, hogy a szerver utoljara visszaigazolt. `alap`: melyik
         szerver-allapotra epult az adott nap, ebbol dol el az utkozes. */
      sync: { napok: {}, alap: {}, suly: 0, sajat: 0, profil: 0, ota: null }
    };
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { state = JSON.parse(raw); }
    } catch (e) { state = null; }
    if (!state || !state.goals) { state = defaultState(); seedDemo(); }
    /* Older saved states are missing the newer keys. Fill them in, otherwise
       the first render on an upgraded phone throws on undefined. */
    if (!state.weights) { state.weights = {}; }
    if (!state.settings) { state.settings = { remEve: true, remStreak: true }; }
    if (typeof state.settings.wHide !== 'boolean') { state.settings.wHide = false; }
    if (!state.own) { state.own = []; }
    /* A sajat etelek torlese ket helyen kell, hogy nyoma legyen: a listabol kivesszuk,
       az ID-t viszont megjegyezzuk, amig a szerver vissza nem igazolta. Enelkul a
       kovetkezo TELJES lehuzas (uj keszulek, ujra-belepes) visszahozna a torolt tetelt,
       mert a szerver sora `torolve=false` maradna. */
    if (!state.ownDeleted) { state.ownDeleted = []; }
    /* Eloekeszitett (piszkozat) tetelek: este osszerakott reggeli, amit masnap egy
       koppintassal lehet naplozni. Szandekosan CSAK a keszuleken el, nem szinkronizalt:
       egy fel kesz etkezes nem valo at a tobbi eszkozre. */
    if (!state.drafts) { state.drafts = []; }
    /* A rollQuests() a state.quests.date-et olvassa, ezert egy quests nelkuli
       mentett allapot a BETOLTESKOR dob, es a lap uresen marad (merve QA-ban
       2026-12-18: app.js:329, feher lap, nem csak hianyzo napi kuldetesek). */
    if (!state.quests) { state.quests = { date: '', list: [] }; }
    if (!state.badges) { state.badges = []; }
    if (state.profile === undefined) { state.profile = null; }
    if (typeof state.kezdoSorozat !== 'number') { state.kezdoSorozat = 0; }
    if (state.kezdoSorozatNap === undefined) { state.kezdoSorozatNap = null; }
    if (!state.sync) { state.sync = { napok: {}, alap: {}, suly: 0, sajat: 0, profil: 0, ota: null }; }
    if (!state.sync.alap) { state.sync.alap = {}; }
    rollQuests();
  }
  function tarol() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ }
  }

  /* A valtozast nem a hivasi helyek jelentik be, hanem mi vesszuk eszre: tizenhat
     helyen hivunk save()-et, es egy elfelejtett jeloles csendben szinkronizalatlan
     napot hagyna. Az osszehasonlitas par kilobajt, naponta parszor. */
  var lenyomat = { napok: {}, suly: '', sajat: '', profil: '' };

  function lenyomatokFrissit(jeloljon) {
    var most = Date.now();
    var s = state.sync;
    Object.keys(state.days).forEach(function (k) {
      var uj = JSON.stringify(state.days[k].entries || []);
      if (lenyomat.napok[k] !== uj) {
        if (jeloljon) { s.napok[k] = most; }
        lenyomat.napok[k] = uj;
      }
    });
    var w = JSON.stringify(state.weights || {});
    if (lenyomat.suly !== w) { if (jeloljon) { s.suly = most; } lenyomat.suly = w; }
    var o = JSON.stringify(state.own || []);
    if (lenyomat.sajat !== o) { if (jeloljon) { s.sajat = most; } lenyomat.sajat = o; }
    var pr = JSON.stringify([state.goals, state.settings, state.xp, state.badges,
      state.profile && state.profile.nev, state.profile && state.profile.avatar]);
    if (lenyomat.profil !== pr) { if (jeloljon) { s.profil = most; } lenyomat.profil = pr; }
  }

  function save() {
    tarol();
    lenyomatokFrissit(true);
    if (window.FIOK && FIOK.belepve()) { FIOK.utemez(state, szinkronAtvezet); }
  }

  /* A szerver valaszanak atvezetese. Fontos: utana a lenyomatokat JELOLES NELKUL
     frissitjuk, kulonben a lehuzott adat azonnal "valtozasnak" latszana, es a ket
     oldal vegtelen korben toltogetne egymast. */
  function szinkronAtvezet(v) {
    if (!v || !v.ok) { return; }
    Object.keys(v.napok || {}).forEach(function (k) {
      state.days[k] = state.days[k] || { entries: [] };
      state.days[k].entries = v.napok[k] || [];
      state.sync.alap[k] = Date.parse(v.most);
      delete state.sync.napok[k];
    });
    Object.keys(v.suly || {}).forEach(function (k) { state.weights[k] = v.suly[k]; });
    if (v.sajat && v.sajat.length) {
      var ismert = {};
      state.own.forEach(function (x) { ismert[x.id] = true; });
      var torolt = state.ownDeleted || [];
      v.sajat.forEach(function (x) {
        if (x && x.id && !ismert[x.id] && torolt.indexOf(x.id) < 0) { state.own.push(x); }
      });
    }
    if (v.profil) {
      if (v.profil.celok) { state.goals = v.profil.celok; }
      if (v.profil.beallitasok) { state.settings = v.profil.beallitasok; }
      if (typeof v.profil.xp === 'number') { state.xp = v.profil.xp; }
      if (Array.isArray(v.profil.jelvenyek)) { state.badges = v.profil.jelvenyek; }
      /* A kezdo sorozatot CSAK a szerver irja: a kliens soha nem kuldi vissza,
         igy egy profil-feltoltes nem tudja letorolni. */
      if ('kezdo_sorozat' in v.profil) { state.kezdoSorozat = Number(v.profil.kezdo_sorozat) || 0; }
      if ('kezdo_sorozat_nap' in v.profil) { state.kezdoSorozatNap = v.profil.kezdo_sorozat_nap || null; }
      if (state.profile) {
        if (v.profil.nev) { state.profile.nev = v.profil.nev; }
        if (v.profil.avatar) { state.profile.avatar = v.profil.avatar; }
      }
    }
    state.sync.ota = v.most;
    var ms = Date.parse(v.most);
    Object.keys(state.sync.napok).forEach(function (k) {
      if (state.sync.napok[k] <= ms) { delete state.sync.napok[k]; }
    });
    if (state.sync.suly <= ms) { state.sync.suly = 0; }
    if (state.sync.sajat <= ms) { state.sync.sajat = 0; state.ownDeleted = []; }
    if (state.sync.profil <= ms) { state.sync.profil = 0; }
    lenyomatokFrissit(false);
    tarol();
    renderAll();
    renderProfil();
    fiokKiir();
  }

  /* Seed three weeks of plausible history so the stats screen has something
     to show on first run. Clearly demo data, not measured. */
  function seedDemo() {
    seedWeights();
    var plan = [
      // offset: how many days back, ratio: fraction of the goal reached (0 = not logged)
      [34, 0.91], [33, 0], [32, 0.97], [31, 1.07], [30, 0.84], [29, 0.99], [28, 0],
      [27, 1.03], [26, 0.93], [25, 0.88], [24, 1.11], [23, 0.96], [22, 0], [21, 1.02],
      [20, 0.94], [19, 1.06], [18, 0], [17, 0.87], [16, 1.13], [15, 0.92], [14, 0.99],
      [13, 0], [12, 1.04], [11, 0.9], [10, 1.17], [9, 0.96], [8, 0.85], [7, 1.08],
      [6, 0.93], [5, 1.0], [4, 0.88], [3, 1.1], [2, 0.95], [1, 0.98]
    ];
    var pick = ['f01', 'f03', 'f20', 'f21', 'f23', 'f28', 'f40', 'f44', 'f47', 'f05', 'f12', 'f43', 'f09', 'f29', 'f30', 'f48'];
    plan.forEach(function (row) {
      var key = dayKey(-row[0]);
      if (row[1] === 0) { return; }
      var target = state.goals.kcal * row[1];
      var day = { entries: [] };
      var meals = ['reggeli', 'tizorai', 'ebed', 'uzsonna', 'vacsora'];
      var sum = 0, i = 0;
      while (sum < target - 90 && i < 9) {
        var food = foodById(pick[(row[0] * 5 + i * 3) % pick.length]);
        var base = food.serving ? food.serving.g : 150;
        // vary the portion a little so the chart does not repeat the same totals
        var grams = Math.round(base * (0.8 + ((row[0] * 7 + i * 13) % 9) / 20));
        var e = makeEntry(food, grams, meals[i % meals.length]);
        day.entries.push(e);
        sum += e.kcal;
        i++;
      }
      state.days[key] = day;
    });
    // today: breakfast only, so there is something left to do
    var t = { entries: [] };
    t.entries.push(makeEntry(foodById('f44'), 80, 'reggeli'));
    t.entries.push(makeEntry(foodById('f47'), 40, 'reggeli'));
    t.entries.push(makeEntry(foodById('f60'), 150, 'reggeli'));
    state.days[dayKey(0)] = t;
    state.xp = 340;
    state.badges = ['b1', 'b2'];
    state.scans = 3;
    save();
  }

  /* ---------------- food helpers ---------------- */
  /* Demo weights: a slow, uneven decline with gaps, so the chart has
     something true-to-life to show on first run. Not measured data. */
  function seedWeights() {
    var terv = [34, 32, 31, 29, 27, 26, 24, 22, 21, 19, 17, 16, 14, 12, 11, 9, 7, 6, 4, 3, 1, 0];
    var alap = 84.4;
    terv.forEach(function (off, i) {
      var zaj = [0.3, -0.1, 0.15, 0, -0.25, 0.1, -0.05, 0.2][i % 8];
      state.weights[dayKey(-off)] = Math.round((alap - i * 0.11 + zaj) * 10) / 10;
    });
  }

  function allFoods() { return FOODS.concat(state.own); }
  function foodById(id) {
    var list = allFoods();
    for (var i = 0; i < list.length; i++) { if (list[i].id === id) { return list[i]; } }
    return null;
  }
  function round1(n) { return Math.round(n * 10) / 10; }

  /* Az "Utobbi" eddig a foodById-ra tamaszkodott, az viszont CSAK a demo-tablat es a
     sajat eteleket ismeri (allFoods). Vagyis minden USDA-, OFF- es Professzor-tetel,
     plusz minden kesobb torolt sajat etel, NEMAN kiesett a listabol -- pont azok, amiket
     a leggyakrabban naplozunk kereses utan. Merve 2026-12-20: egy epp most naplozott OFF
     termek nem jelent meg benne. A bejegyzes viszont denormalizalva tarolja a nevet es a
     taperteket az adott grammra, tehat a tetel visszaallithato: a 100 grammos ertek a
     tarolt szam osztva a gramm szazadaval. */
  function etelBejegyzesbol(e) {
    if (!e || !e.name || !(e.grams > 0)) { return null; }
    var k = e.grams / 100;
    return {
      id: e.foodId || ('napl' + (e.eid || '')),
      name: e.name,
      kcal: Math.round((e.kcal || 0) / k),
      p: round1((e.p || 0) / k),
      c: round1((e.c || 0) / k),
      f: round1((e.f || 0) / k),
      src: 'naplo'
    };
  }

  function makeEntry(food, grams, meal) {
    var k = grams / 100;
    return {
      eid: 'e' + Math.random().toString(36).slice(2, 9),
      foodId: food.id,
      name: food.name,
      grams: grams,
      meal: meal,
      kcal: Math.round(food.kcal * k),
      p: round1(food.p * k),
      c: round1(food.c * k),
      f: round1(food.f * k)
    };
  }

  function dayTotals(key) {
    var d = state.days[key];
    var t = { kcal: 0, p: 0, c: 0, f: 0, count: 0 };
    if (!d) { return t; }
    d.entries.forEach(function (e) {
      t.kcal += e.kcal; t.p += e.p; t.c += e.c; t.f += e.f; t.count++;
    });
    t.p = Math.round(t.p); t.c = Math.round(t.c); t.f = Math.round(t.f);
    return t;
  }

  /* A day counts as "on target" only if it was really logged (at least 70% of
     the goal) AND stayed inside it. Without the lower bound a half-empty day
     would silently count as a success. */
  function isOnTarget(t) {
    return t.kcal >= state.goals.kcal * 0.7 && t.kcal <= state.goals.kcal;
  }

  /* A horgony-nap eltolasa a mai naphoz kepest (0 = ma, -1 = tegnap), vagy null,
     ha nincs kezdo sorozat. A horgony azt allitja, hogy AZON a napon a sorozat
     eppen `kezdoSorozat` volt, tehat visszafele addig a napig NEM kerdezzuk a
     naplot: azok a napok a naplo elott vannak. Jovobeli datum nem talal, es igy
     hatastalan marad. */
  function horgonyEltolas() {
    if (!(state.kezdoSorozat > 0) || !state.kezdoSorozatNap) { return null; }
    for (var i = 0; i > -400; i--) {
      if (dayKey(i) === state.kezdoSorozatNap) { return i; }
    }
    return null;
  }

  function streak() {
    var hatar = horgonyEltolas();
    var n = 0;
    // a streak may end today or yesterday (today might not be logged yet)
    var i = dayTotals(dayKey(0)).count > 0 ? 0 : -1;
    for (; i > -400; i--) {
      if (hatar !== null && i <= hatar) { break; }
      if (dayTotals(dayKey(i)).count > 0) { n++; } else { break; }
    }
    /* Az eltolas KIZAROLAG akkor jar, ha a lanc a horgonyig ep: ha kozben kimaradt
       egy nap, a ciklus ott all meg, es a sorozat ugyanugy nullazodik, mint barki
       masnal. Egy kezdo sorozat nem orok elet. */
    if (hatar !== null && i <= hatar) { n += state.kezdoSorozat; }
    return n;
  }
  /* Hany TELJES nap maradt ki a mai elott egymas utan (a mai nap nem szamit bele,
     mert az meg nincs lezarva). Ez donti el, mikor valt a suni bunttudatkelto hangra. */
  function kihagyottNapok() {
    var hatar = horgonyEltolas();
    var n = 0;
    for (var i = -1; i > -8; i--) {
      /* A horgony-napig a sorozat allitasa szerint minden nap megvolt, tehat azok
         nem kihagyasok. Enelkul egy frissen kapott kezdo sorozat melle nyolc
         "kihagyott nap" jonne, es a suni rogton duzzogna. */
      if (hatar !== null && i <= hatar) { break; }
      if (dayTotals(dayKey(i)).count > 0) { break; }
      n++;
    }
    return n;
  }

  /* Van-e barmi bejegyzes a visszanezett ablakban. Ugyanaz a kerdes, mint a
     szerveren (api/suni/emlekezteto.js): ures naplo nem kihagyas. */
  function valahaNaplozott() {
    if (horgonyEltolas() !== null) { return true; }
    for (var i = -7; i <= 0; i++) {
      if (dayTotals(dayKey(i)).count > 0) { return true; }
    }
    return false;
  }

  function bestStreak() {
    var best = 0, run = 0;
    for (var i = -120; i <= 0; i++) {
      if (dayTotals(dayKey(i)).count > 0) { run++; if (run > best) { best = run; } }
      else { run = 0; }
    }
    return best;
  }

  /* ---------------- level / xp ---------------- */
  function levelInfo() {
    var cur = LEVELS[0], next = null;
    for (var i = 0; i < LEVELS.length; i++) {
      if (state.xp >= LEVELS[i].xp) { cur = LEVELS[i]; next = LEVELS[i + 1] || null; }
    }
    var span = next ? next.xp - cur.xp : 1;
    var into = state.xp - cur.xp;
    return {
      level: cur, next: next,
      pct: next ? Math.min(100, Math.round(into / span * 100)) : 100,
      toNext: next ? next.xp - state.xp : 0
    };
  }
  function addXp(n) { state.xp += n; }

  /* ---------------- quests ---------------- */
  function rollQuests() {
    var today = dayKey(0);
    if (state.quests.date === today && state.quests.list.length) { return; }
    var seed = parseInt(today.replace(/-/g, ''), 10);
    var pool = QUEST_POOL.slice();
    var picked = [];
    for (var i = 0; i < 3 && pool.length; i++) {
      picked.push(pool.splice((seed + i * 7) % pool.length, 1)[0]);
    }
    state.quests = { date: today, list: picked.map(function (q) { return { id: q.id, paid: false }; }) };
  }
  function questDef(id) {
    for (var i = 0; i < QUEST_POOL.length; i++) { if (QUEST_POOL[i].id === id) { return QUEST_POOL[i]; } }
    return null;
  }
  function questProgress(def) {
    var key = dayKey(0);
    var day = state.days[key] || { entries: [] };
    var t = dayTotals(key);
    switch (def.kind) {
      case 'mealLogged':
        return { now: day.entries.filter(function (e) { return e.meal === def.arg; }).length ? 1 : 0, max: 1 };
      case 'mealCount': {
        var set = {};
        day.entries.forEach(function (e) { set[e.meal] = 1; });
        return { now: Object.keys(set).length, max: def.target };
      }
      case 'itemCount':
        return { now: day.entries.length, max: def.target };
      case 'withinGoal':
        return { now: isOnTarget(t) ? 1 : 0, max: 1 };
      case 'proteinPct':
        return { now: Math.min(def.target, Math.round(t.p / Math.max(1, state.goals.p) * 100)), max: def.target };
      default:
        return { now: 0, max: 1 };
    }
  }
  function settleQuests() {
    var gained = 0;
    state.quests.list.forEach(function (q) {
      var def = questDef(q.id);
      if (!def || q.paid) { return; }
      var pr = questProgress(def);
      if (pr.now >= pr.max) { q.paid = true; addXp(def.xp); gained += def.xp; }
    });
    return gained;
  }

  /* ---------------- badges ---------------- */
  function checkBadges() {
    var won = [];
    var s = streak();
    var give = function (id, cond) {
      if (cond && state.badges.indexOf(id) === -1) { state.badges.push(id); won.push(id); }
    };
    var totalEntries = 0, breakfasts = 0, withinDays = 0;
    Object.keys(state.days).forEach(function (k) {
      var d = state.days[k];
      totalEntries += d.entries.length;
      if (d.entries.some(function (e) { return e.meal === 'reggeli'; })) { breakfasts++; }
      if (isOnTarget(dayTotals(k))) { withinDays++; }
    });
    give('b1', totalEntries >= 1);
    give('b2', s >= 3);
    give('b3', s >= 7);
    give('b4', state.scans >= 10);
    give('b5', state.own.length >= 5);
    give('b6', withinDays >= 5);
    give('b7', breakfasts >= 10);
    give('b8', s >= 30);
    give('b9', false); // 7 days on protein goal, wired up with the real engine
    return won;
  }
  function badgeDef(id) {
    for (var i = 0; i < BADGES.length; i++) { if (BADGES[i].id === id) { return BADGES[i]; } }
    return null;
  }

  /* ---------------- suni ---------------- */
  function suniSvg(mood) {
    return AUTH.suniSvg(mood, state.profile && state.profile.avatar);
  }
  function suniNev() {
    return AUTH.avatarById(state.profile && state.profile.avatar).nev;
  }
  /* The avatar can change later, so the slots have to be re-filled, not kept. */
  function refreshSuniSlots() {
    document.querySelectorAll('.suni-slot').forEach(function (slot) { slot.innerHTML = ''; });
    fillSuniSlots(document);
    renderMa();
  }
  function fillSuniSlots(root) {
    (root || document).querySelectorAll('.suni-slot').forEach(function (slot) {
      if (slot.firstElementChild) { return; }
      slot.appendChild(suniSvg(slot.dataset.suni || 'happy'));
    });
  }
  function setSuniMood(slot, mood) {
    slot.innerHTML = '';
    slot.appendChild(suniSvg(mood));
  }
  var EMLEK_HANGULAT = { napi: 'happy', keses: 'sleep', kihagyas: 'sad', drama: 'sad' };

  /* A ket kapcsolo a Profilban nem dekoracio: az esti nyaggatast es a sorozat-riasztast
     kulon lehet lekapcsolni, es akkor a suni visszater a sajat mondataihoz. */
  function emlekAktualis() {
    if (!window.EMLEK || !EMLEK.allapot().betoltve) { return null; }
    var t = dayTotals(dayKey(0));
    var e = EMLEK.valaszt({
      maiTetel: t.count,
      kihagyottNapok: kihagyottNapok(),
      valahaNaplozott: valahaNaplozott(),
      sorozat: streak(),
      ora: new Date().getHours()
    });
    if (!e) { return null; }
    if ((e.csoport === 'keses' || e.csoport === 'napi') && !state.settings.remEve) { return null; }
    if (e.csoport === 'drama' && !state.settings.remStreak) { return null; }
    return e;
  }

  function pickLine() {
    var t = dayTotals(dayKey(0));
    var g = state.goals;
    var hour = new Date().getHours();
    var s = streak();
    var cond = 'default';
    if (t.count === 0 && hour >= 18) { cond = 'noLogToday_evening'; }
    else if (t.count === 0 && s > 1) { cond = 'streakRisk'; }
    else if (t.count === 0) { cond = 'noLogToday'; }
    else if (t.kcal > g.kcal) { cond = 'overGoal'; }
    else if (s >= 7 && t.kcal > g.kcal * 0.6) { cond = 'streak7'; }
    else if (t.kcal >= g.kcal * 0.8) { cond = 'nearGoal'; }
    else if (t.p < g.p * 0.4 && t.kcal > g.kcal * 0.5) { cond = 'lowProtein'; }
    var rule = SUNI_LINES.filter(function (r) { return r.when === cond; })[0] || SUNI_LINES[SUNI_LINES.length - 1];
    var idx = new Date().getDate() % rule.text.length;
    return { mood: rule.mood, text: rule.text[idx] };
  }

  /* ---------------- render: top bar ---------------- */
  function renderTop() {
    var li = levelInfo();
    $('lvlBadge').textContent = li.level.n;
    $('xpFill').style.width = li.pct + '%';
    $('xpText').textContent = state.xp + ' XP';
    var s = streak();
    $('streakNum').textContent = s;
    $('streakChip').classList.toggle('is-cold', s === 0);
  }

  /* ---------------- render: Ma ---------------- */
  function renderMa() {
    var t = dayTotals(dayKey(0));
    var g = state.goals;
    var left = g.kcal - t.kcal;
    var over = left < 0;

    $('kcalLeft').textContent = over ? '+' + Math.abs(left) : left;
    $('kcalSub').textContent = t.kcal + ' / ' + g.kcal + ' elfogyasztva';
    document.querySelector('.ring-block').classList.toggle('is-over', over);
    document.querySelector('.ring-unit').textContent = over ? 'kcal a célon felül' : 'kcal maradt';

    var circ = 2 * Math.PI * 86;
    var pct = Math.max(0, Math.min(1, t.kcal / g.kcal));
    var bar = $('ringBar');
    bar.style.strokeDasharray = circ;
    bar.style.strokeDashoffset = circ * (1 - pct);
    bar.classList.toggle('is-over', over);

    var macros = [['P', t.p, g.p], ['C', t.c, g.c], ['F', t.f, g.f]];
    macros.forEach(function (m) {
      $('m' + m[0] + 'val').textContent = m[1] + ' / ' + m[2] + ' g';
      $('m' + m[0] + 'bar').style.width = Math.min(100, m[1] / Math.max(1, m[2]) * 100) + '%';
    });

    var line = pickLine();
    var em = emlekAktualis();
    if (em) {
      line = { text: em.szoveg, mood: EMLEK_HANGULAT[em.csoport] || 'happy' };
    }
    $('suniMsg').textContent = line.text;
    setSuniMood(document.querySelector('#suniCard .suni-slot'), line.mood);

    renderAtvaltas(left);
    renderMeals();
  }

  /* Az atvaltas-kartya a nap minden pillanataban ott van, es minden
     naplozassal egyutt frissul (a renderMa hivja, az pedig minden mentes utan
     lefut). A KET pelda viszont a napbol sorsolodik, nem a szambol: igy nem
     ugral at masik peldara attol, hogy ettel egy almat, csak a szamok valtoznak.
     A szam a MARADEK, ugyanaz, ami a gyuru kozepen all. Ha a nap atlepte a
     celt, a maradek negativ: ilyenkor a tulepes megy at peldakba, de ki van
     irva, hogy az mar a celon felul van. Pontosan a celon (0 kcal) nincs mit
     atvaltani, ott a keszlet ures halmazt ad. */
  function renderAtvaltas(maradek) {
    var el = $('atvCard');
    if (!el || !window.ATVALTAS) { return; }
    var felul = maradek < 0;
    var kcal = Math.abs(maradek);
    var lista = ATVALTAS.peldak(kcal, dayKey(0), 2);
    if (!lista.length) { el.hidden = true; return; }
    $('atvKicker').textContent = felul ? 'A célon felül' : 'Ami ma még belefér';
    $('atvKcal').textContent = (felul ? '+' : '') + kcal + ' kcal';
    var ul = $('atvList');
    ul.innerHTML = '';
    lista.forEach(function (p) {
      var li = document.createElement('li');
      var ik = document.createElement('span');
      ik.className = 'atv-ikon';
      ik.textContent = p.ikon;
      var sz = document.createElement('span');
      sz.textContent = p.szoveg;
      li.appendChild(ik);
      li.appendChild(sz);
      ul.appendChild(li);
    });
    el.hidden = false;
  }

  function renderMeals() {
    var day = state.days[dayKey(0)] || { entries: [] };
    var wrap = $('meals');
    wrap.innerHTML = '';
    MEALS.forEach(function (m) {
      var items = day.entries.filter(function (e) { return e.meal === m.id; });
      var kcal = items.reduce(function (a, e) { return a + e.kcal; }, 0);

      var box = document.createElement('div');
      box.className = 'meal';

      var head = document.createElement('div');
      head.className = 'meal-head';
      head.innerHTML =
        '<svg viewBox="0 0 24 24" class="meal-ico" aria-hidden="true"><path d="' + m.icon + '"/></svg>' +
        '<span class="meal-name">' + m.name + '</span>' +
        '<span class="meal-kcal">' + (kcal || 0) + ' kcal</span>';
      var add = document.createElement('button');
      add.type = 'button';
      add.className = 'meal-add';
      add.textContent = '+';
      add.setAttribute('aria-label', m.name + ': étel hozzáadása');
      add.addEventListener('click', function () { goScreen('naplo'); pendingMeal = m.id; });
      head.appendChild(add);
      box.appendChild(head);

      if (items.length) {
        var ul = document.createElement('ul');
        ul.className = 'meal-items';
        items.forEach(function (e) {
          var li = document.createElement('li');
          li.innerHTML =
            '<span class="mi-name">' + e.name + ' <span class="mi-qty">' + e.grams + ' g</span></span>' +
            '<span class="mi-kcal">' + e.kcal + '</span>';
          var del = document.createElement('button');
          del.type = 'button';
          del.className = 'mi-del';
          del.innerHTML = '&#215;';
          del.setAttribute('aria-label', e.name + ' törlése');
          del.addEventListener('click', function () { removeEntry(e.eid); });
          li.appendChild(del);
          ul.appendChild(li);
        });
        box.appendChild(ul);
      }
      wrap.appendChild(box);
    });
  }

  function removeEntry(eid) {
    var day = state.days[dayKey(0)];
    if (!day) { return; }
    day.entries = day.entries.filter(function (e) { return e.eid !== eid; });
    save(); renderAll();
    toast('Törölve.');
  }

  /* ---------------- render: Naplozas ---------------- */
  var curFilter = 'all';
  var pendingMeal = null;
  /* keresoszo -> elo OFF talalatok. undefined = meg nem kerdeztuk, null = fut,
     tomb = megvan (akar ures). Igy egy keresoszora egyszer megy halozat. */
  var eloKeresve = {};
  var ELO_KERES_ALATT = 8;

  function renderFoodList() {
    var q = ($('searchInput').value || '').trim().toLowerCase();
    var list = allFoods();

    if (curFilter === 'own') { list = state.own.slice(); }
    if (curFilter === 'barcode') { list = list.filter(function (f) { return f.code; }); }
    if (curFilter === 'alapanyag') { list = []; }
    if (curFilter === 'recent') {
      var seen = {}, out = [];
      Object.keys(state.days).sort().reverse().forEach(function (k) {
        state.days[k].entries.slice().reverse().forEach(function (e) {
          /* AZONOSSAG NEVRE, NEM AZONOSITORA. A Professzor minden becslesnel uj
             id-t gyart ('ai' + ido), tehat ugyanaz az etel ketszer naplozva ket
             kulon sorkent jonne vissza. Amit a felhasznalo lat, az a nev. */
          var kulcs = (e.name || '').toLowerCase();
          if (!kulcs || seen[kulcs]) { return; }
          seen[kulcs] = 1;
          var f = foodById(e.foodId) || etelBejegyzesbol(e);
          if (f) { out.push(f); }
        });
      });
      list = out.slice(0, 20);
    }
    if (q) {
      list = list.filter(function (f) {
        return f.name.toLowerCase().indexOf(q) > -1 || (f.brand || '').toLowerCase().indexOf(q) > -1;
      });
      /* A sajat/magyar reteg megy elol, utana az alapanyagok, vegul a bolti csomag. */
      if (curFilter === 'all' || curFilter === 'alapanyag') {
        if (!USDA.allapot().betoltve) {
          USDA.betolt().then(function () { renderFoodList(); });
        } else {
          USDA.keres(q, curFilter === 'alapanyag' ? 60 : 20).forEach(function (f) { list.push(f); });
        }
      }
      if (curFilter === 'all' || curFilter === 'barcode') {
        if (!OFF.allapot().betoltve) {
          OFF.betolt().then(function () { renderFoodList(); });
        } else {
          var megvan = {};
          list.forEach(function (f) { if (f.code) { megvan[f.code] = 1; } });
          OFF.keres(q, 40).forEach(function (f) {
            if (!megvan[f.code]) { list.push(f); }
          });
          /* A letoltott csomag 9280 magyar termeket ismer, az Open Food Facts
             milliokat. Ha a helyi talalat keves, egyszer rakerdezunk elesben is
             -- de csak akkor, kulonben minden leutesre halozatot kernenk. */
          if (list.length < ELO_KERES_ALATT && q.length >= 3 && eloKeresve[q] === undefined) {
            eloKeresve[q] = null;
            OFF.eloKeres(q, 15).then(function (tal) {
              eloKeresve[q] = tal;
              if (tal.length && ($('searchInput').value || '').trim().toLowerCase() === q) {
                renderFoodList();
              }
            });
          } else if (eloKeresve[q]) {
            eloKeresve[q].forEach(function (f) {
              if (!megvan[f.code]) { megvan[f.code] = 1; list.push(f); }
            });
          }
        }
      }
    }

    var ul = $('foodList');
    ul.innerHTML = '';
    list.slice(0, 60).forEach(function (f) {
      var li = document.createElement('li');
      li.tabIndex = 0;
      var sajatE = state.own.some(function (x) { return x.id === f.id; });
      var meta = [];
      if (f.brand) { meta.push(f.brand); }
      if (f.src === 'usda' && f.eredeti && f.eredeti !== f.name) { meta.push(f.eredeti); }
      if (f.serving) { meta.push(f.serving.label + ' = ' + f.serving.g + ' g'); }
      /* A jobb oldali oszlop adagos tetelnel adagra szamol, adag nelkul viszont ugyanazt
         a 100 grammos szamot mutatna, mint a meta sor: ott ne ismetlodjon. */
      if (f.serving) { meta.push(f.kcal + ' kcal / 100 g'); }
      li.innerHTML =
        '<span class="fl-main"><span class="fl-name">' + f.name + '</span>' +
        '<span class="fl-meta">' + meta.join('  ·  ') + '</span></span>' +
        (f.recept ? '<span class="fl-tag">recept</span>' : '') +
        (f.code ? '<span class="fl-tag">kód</span>' : '') +
        (f.src === 'usda' ? '<span class="fl-tag">alapanyag</span>' : '') +
        (window.ELLENORZES && ELLENORZES.ellenoriz(f) ? '<span class="fl-tag fl-gyanus" title="' +
          ELLENORZES.uzenet(ELLENORZES.ellenoriz(f)).replace(/"/g, '&quot;') + '">ellenőrizd</span>' : '') +
        '<span class="fl-kcal">' + Math.round(f.kcal * (f.serving ? f.serving.g : 100) / 100) + '<small>' + (f.serving ? 'kcal / adag' : 'kcal / 100 g') + '</small></span>' +
        (sajatE ? '<button class="fl-del" type="button" aria-label="Torles" title="Torles"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 4h4M6 7l1 13h10l1-13M10 11v6M14 11v6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>' : '');
      if (sajatE) {
        /* A kuka a sor BELSEJEBEN all, tehat a kattintasa felmenne a sorra is es
           megnyitna a naplozo lapot: a stopPropagation nelkul a torles utan egy
           mar nem letezo etel lapja nyilna ki. */
        li.querySelector('.fl-del').addEventListener('click', function (ev) {
          ev.stopPropagation();
          if (!window.confirm('Törlöd ezt a saját ételt? A korábbi naplóbejegyzések megmaradnak.')) { return; }
          state.own = state.own.filter(function (x) { return x.id !== f.id; });
          if (state.ownDeleted.indexOf(f.id) < 0) { state.ownDeleted.push(f.id); }
          save();
          renderFoodList();
          toast('Törölve.');
        });
      }
      li.addEventListener('click', function () { openAddSheet(f); });
      li.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { openAddSheet(f); } });
      ul.appendChild(li);
    });
    $('foodEmpty').hidden = list.length > 0;
  }

  /* ---------------- sheets ---------------- */
  function openSheet(html) {
    $('sheetBody').innerHTML = html;
    $('sheet').hidden = false;
    $('sheetBack').hidden = false;
    fillSuniSlots($('sheetBody'));
  }
  function closeSheet() {
    if (typeof profKepTorol === 'function') { profKepTorol(); }
    if (typeof scanLeallit === 'function') { scanLeallit(); }
    $('sheet').hidden = true;
    $('sheetBack').hidden = true;
    $('sheetBody').innerHTML = '';
  }

  function openAddSheet(food) {
    var defG = food.serving ? food.serving.g : 100;
    var presets = [];
    if (food.serving) { presets.push([food.serving.label, food.serving.g]); }
    presets.push(['50 g', 50], ['100 g', 100], ['200 g', 200]);

    openSheet(
      '<h3>' + food.name + '</h3>' +
      '<p class="sheet-sub">' + (food.brand ? food.brand + '  ·  ' : '') +
      food.kcal + ' kcal / 100 g' +
      (food.code ? (String(food.code).indexOf('DEMO-') === 0 ? '  ·  demó vonalkód' : '  ·  ' + food.code) : '') +
      (food.recept ? ('  ·  recept: ' + food.recept.tetelek.map(function (t) { return t.nev + ' ' + t.g + ' g'; }).join(', ') +
        '  ·  ' + food.recept.keszG + ' g / ' + food.recept.adag + ' adag') : '') + '</p>' +
      '<div class="qty-row">' +
      '<button class="qty-btn" data-step="-1" type="button" aria-label="Kevesebb">-</button>' +
      '<span class="qty-wrap"><input class="inp qty-input" id="qtyInput" type="number" min="1" max="3000" value="' + defG + '" aria-label="Mennyiség grammban"><span class="qty-unit">g</span></span>' +
      '<button class="qty-btn" data-step="1" type="button" aria-label="Több">+</button>' +
      '</div>' +
      '<div class="preset-row">' + presets.map(function (p) {
        return '<button class="chip" data-g="' + p[1] + '" type="button">' + p[0] + '</button>';
      }).join('') + '</div>' +
      '<div class="nutri-row" id="nutriRow"></div>' +
      (window.ELLENORZES && ELLENORZES.ellenoriz(food)
        ? '<p class="own-ell">Figyelj rá: ' + ELLENORZES.uzenet(ELLENORZES.ellenoriz(food)) +
          ' Naplózhatod így is, csak tudj róla.</p>' : '') +
      '<p class="field-lab">Melyik étkezéshez?</p>' +
      '<div class="meal-pick">' + MEALS.map(function (m, i) {
        var on = (pendingMeal ? m.id === pendingMeal : i === guessMeal());
        return '<button class="chip' + (on ? ' is-on' : '') + '" data-meal="' + m.id + '" type="button">' + m.name + '</button>';
      }).join('') + '</div>' +
      '<button class="btn3d btn-wide" id="addConfirm" type="button">Hozzáadom</button>' +
      '<button class="btn-ghost btn-wide" id="addLater" type="button">Előkészítem későbbre</button>'
    );

    var upd = function () {
      var g = Math.max(1, parseInt($('qtyInput').value, 10) || 0);
      var k = g / 100;
      $('nutriRow').innerHTML =
        '<div class="nutri"><b>' + Math.round(food.kcal * k) + '</b><span>kcal</span></div>' +
        '<div class="nutri"><b>' + round1(food.p * k) + '</b><span>fehérje g</span></div>' +
        '<div class="nutri"><b>' + round1(food.c * k) + '</b><span>szénhidrát g</span></div>' +
        '<div class="nutri"><b>' + round1(food.f * k) + '</b><span>zsír g</span></div>';
    };
    upd();

    $('sheetBody').querySelectorAll('.qty-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        var v = (parseInt($('qtyInput').value, 10) || 0) + parseInt(b.dataset.step, 10);
        $('qtyInput').value = Math.max(1, v); upd();
      });
    });
    $('qtyInput').addEventListener('input', upd);
    $('sheetBody').querySelectorAll('[data-g]').forEach(function (b) {
      b.addEventListener('click', function () { $('qtyInput').value = b.dataset.g; upd(); });
    });
    $('sheetBody').querySelectorAll('[data-meal]').forEach(function (b) {
      b.addEventListener('click', function () {
        $('sheetBody').querySelectorAll('[data-meal]').forEach(function (x) { x.classList.remove('is-on'); });
        b.classList.add('is-on');
      });
    });
    $('addConfirm').addEventListener('click', function () {
      var g = Math.max(1, parseInt($('qtyInput').value, 10) || 0);
      var sel = $('sheetBody').querySelector('[data-meal].is-on');
      var meal = sel ? sel.dataset.meal : MEALS[guessMeal()].id;
      commitEntry(food, g, meal);
    });
    $('addLater').addEventListener('click', function () {
      var g = Math.max(1, parseInt($('qtyInput').value, 10) || 0);
      var sel = $('sheetBody').querySelector('[data-meal].is-on');
      var meal = sel ? sel.dataset.meal : MEALS[guessMeal()].id;
      /* A piszkozat a KESZ tetelt tarolja, nem az etel azonositojat: egy kereson
         talalt OFF- vagy USDA-tetel nincs benne a helyi tablakban, tehat masnap
         mar nem lenne feloldhato. Igy a szamok pontosan azok maradnak, amiket lattal. */
      state.drafts.push(makeEntry(food, g, meal));
      pendingMeal = null;
      save();
      closeSheet();
      renderAll();
      goScreen('ma');
      toast('Előkészítve. A Ma képernyőn egy koppintás naplózni.');
    });
  }

  function guessMeal() {
    var h = new Date().getHours();
    if (h < 10) { return 0; }
    if (h < 11.5) { return 1; }
    if (h < 15) { return 2; }
    if (h < 18) { return 3; }
    return 4;
  }

  function commitEntry(food, grams, meal) {
    var key = dayKey(0);
    if (!state.days[key]) { state.days[key] = { entries: [] }; }
    var wasEmpty = state.days[key].entries.length === 0;
    state.days[key].entries.push(makeEntry(food, grams, meal));
    pendingMeal = null;

    var xpBase = wasEmpty ? 15 : 5;
    addXp(xpBase);
    var questXp = settleQuests();
    var newBadges = checkBadges();
    save();
    closeSheet();
    renderAll();
    goScreen('ma');

    var msg = '+' + (xpBase + questXp) + ' XP';
    if (newBadges.length) {
      var b = badgeDef(newBadges[0]);
      msg += '  ·  új jelvény: ' + b.name;
    }
    toast(msg);
  }

  function commitTobb(tetelek, meal) {
    var key = dayKey(0);
    if (!state.days[key]) { state.days[key] = { entries: [] }; }
    var wasEmpty = state.days[key].entries.length === 0;
    tetelek.forEach(function (t) {
      state.days[key].entries.push(makeEntry(t.food, t.g, meal));
    });
    pendingMeal = null;

    var xpBase = (wasEmpty ? 15 : 5) + (tetelek.length - 1) * 5;
    addXp(xpBase);
    var questXp = settleQuests();
    var newBadges = checkBadges();
    save();
    closeSheet();
    renderAll();
    goScreen('ma');

    var msg = tetelek.length + ' tétel  ·  +' + (xpBase + questXp) + ' XP';
    if (newBadges.length) { msg += '  ·  új jelvény: ' + badgeDef(newBadges[0]).name; }
    toast(msg);
  }

  /* ---------------- Professzor Suni ----------------
     A becsles a szerveren fut (AI), es a fotot is elkuldi, ha van. Ha a szerver
     barmiert nem valaszol, a helyi szavas becsles ugrik be: az viszont tenylegesen
     csak a leirast nezi, es a felulet ilyenkor ezt ki is mondja. */
  var profKepUrl = null, profKepFile = null;

  function profKepTorol() {
    profKepFile = null;
    if (profKepUrl) { URL.revokeObjectURL(profKepUrl); profKepUrl = null; }
    var el = $('profElonezet');
    if (el) { el.innerHTML = ''; }
  }

  function profJel(b) {
    if (b === 'pontos') { return '<span class="pt-jel pt-pontos">megadtad</span>'; }
    if (b === 'kozepes') { return '<span class="pt-jel pt-kozepes">adagból</span>'; }
    return '<span class="pt-jel pt-durva">tippeltem</span>';
  }

  /* Eloszor az AI (szerveren fut, kulcs nelkul a bongeszoben), es ha az barmiert
     nem jon ossze, a helyi szavas becsles valaszol. A felhasznalo mindig megtudja,
     melyik szolalt meg, mert a ketto pontossaga nem ugyanaz. */
  /* A modell altal megnevezett tetelt megkeressuk a sajat tablainkban: egyezes eseten
     a MERT tapertek megy a becsult helyere. Pontos egyezes kell, mert egy fel-talalat
     rosszabb, mint a modell sajat szama. */
  function tablaKereso(nev) {
    var n = PROF.norm(nev);
    if (!n) { return null; }
    var sajat = allFoods();
    for (var i = 0; i < sajat.length; i++) {
      if (PROF.norm(sajat[i].name) === n) { return sajat[i]; }
    }
    if (window.USDA && USDA.allapot().betoltve) {
      var u = USDA.keres(nev, 5);
      for (var j = 0; j < u.length; j++) {
        if (PROF.norm(u[j].name) === n) { return u[j]; }
      }
    }
    return null;
  }

  /* A KIIRT NEV es a TAPERTEK-FORRAS ket kulon dontes (b5fcc3d7). Ez a kereso CSAK a
     felirathoz szol: akkor fut, ha a tetelnek nincs tapertek-parja, tehat a szamok
     maradnak a modelle. Feltetel az EGYERTELMUSEG: a tablaink osszes normalizaltan
     egyezo sora ugyanazt a kisbetus alakot adja. Ket kulonbozo alakra (a bolti
     csomagban pl. „tejföl”, „tejfól” es „tejfol” is all, harom kulon soron)
     nem helyettesitunk, mert ott nem tudjuk, melyik a helyes, es egy rossz ekezet
     rosszabb, mint a hianyzo. A SZAVAK sosem valtoznak, csak az ekezetek, es a modell
     nagybetus kezdese megmarad -- a cimke tehat nem allit tobbet, mint amit a modell
     mondott, ezert a tapertek-mondat sem valik tole felrevezetove. */
  function nevKereso(nev) {
    var n = PROF.norm(nev);
    if (!n) { return null; }
    var alakok = [];
    function fel(sz) {
      var k = (sz || '').toLowerCase();
      if (k && alakok.indexOf(k) === -1) { alakok.push(k); }
    }
    /* A sajat etelek es a FOODS mar a tapertek-agon lefutottak (ugyanaz az egyezes),
       ezert itt a ket nagy tabla marad: az USDA teljes vegigolvasassal (a tapertek-ag
       ott csak az elso ot talalatot nezi), es az OFF, amit a Professzor eddig nem nezett. */
    if (window.USDA && USDA.nevAlakok) { USDA.nevAlakok(nev).forEach(fel); }
    if (window.OFF && OFF.nevAlakok) { OFF.nevAlakok(nev).forEach(fel); }
    if (alakok.length !== 1) { return null; }
    var k = alakok[0];
    if (k === n) { return null; }
    return /^[A-ZÁÉÍÓÖŐÚÜŰ]/.test(nev) ? k.charAt(0).toUpperCase() + k.slice(1) : k;
  }

  function profBecsles(szoveg, kepFile) {
    var out = $('profOut');
    out.innerHTML = '<div class="prof-eredmeny"><p class="prof-ertes">' +
      (kepFile ? 'Nézem a képet...' : 'Gondolkodom rajta...') + '</p></div>';
    /* A ket tabla kell a nev- es tapertek-egyeztetéshez, de ha nem jon le, a becsles
       attol meg megy: ilyenkor egyszeruen marad a modell sajat neve es szama. */
    Promise.all([
      window.USDA ? USDA.betolt() : Promise.resolve(),
      window.OFF ? OFF.betolt() : Promise.resolve()
    ]).catch(function () {}).then(function () {
      return AI.kepElokeszit(kepFile);
    }).then(function (kep) {
    return AI.becsul(szoveg, { tapertek: tablaKereso, nev: nevKereso }, kep).then(function (r) {
      if (r && !r.hiba && r.allapot !== 'nincs') { profKiir(r); return; }
      var helyi = PROF.becsul(szoveg);
      helyi.forras = 'helyi';
      helyi.aiHiba = (r && r.hiba) || null;
      helyi.aiUzenet = (r && r.uzenet) || '';
      profKiir(helyi);
    });
    });
  }

  function profKiir(r) {
    var out = $('profOut');
    var ta = $('profTa');
    var szovegVolt = !!(ta && ta.value.trim());
    if (r.allapot === 'nincs') {
      out.innerHTML =
        '<div class="prof-eredmeny">' +
        '<p class="prof-ertes"><b>Ebből nem tudtam tételt kirakni.</b> ' +
        (r.aiUzenet ? r.aiUzenet + ' ' : '') +
        (r.nemErtett.length
          ? 'Ezeket a szavakat nem ismerem: ' + r.nemErtett.join(', ') + '. '
          : 'Írj bele egy ételnevet, például „rakott krumpli” vagy „két szelet kenyér”. ') +
        'Keresd meg lent a listában, vagy vedd fel saját ételként, és onnantól tudni fogom.</p>' +
        '</div>';
      return;
    }

    var sorok = r.tetelek.map(function (t, i) {
      return '<div class="prof-tetel" data-sor="' + i + '">' +
        '<span class="pt-nev">' + t.nev +
        '<label class="pt-g"><input type="number" inputmode="numeric" min="1" max="5000" step="5" ' +
        'value="' + t.g + '" data-g="' + i + '" aria-label="' + t.nev + ' mennyisége grammban"> g</label>' +
        '</span>' +
        profJel(t.biztos) +
        '<span class="pt-k" data-k="' + i + '">' + t.kcal + ' kcal</span>' +
        '</div>';
    }).join('');

    var mealPick = '<div class="meal-pick">' + MEALS.map(function (m, i) {
      return '<button class="chip' + (i === guessMeal() ? ' is-on' : '') + '" data-meal="' +
        m.id + '" type="button">' + m.name + '</button>';
    }).join('') + '</div>';

    var ertes;
    if (r.forras === 'ai') {
      ertes = r.kepbol
        ? 'Ezt a fotóból becsültem meg' + (szovegVolt ? ' a leírásoddal együtt' : '') + '. '
        : 'Ezt a leírásból becsültem meg' + (profKepUrl ? ', nem a fotóból' : '') + '. ';
      if (r.tablabolDb) {
        ertes += '<b>' + r.tablabolDb + ' tételnél a tápérték a saját táblánkból jön</b>, nem becslésből. ';
      }
      if (r.nevIgazitottDb) {
        ertes += '<b>' + r.nevIgazitottDb + ' tételnél csak a nevet írtam át a táblánk helyesírására</b>, ' +
          'a tápérték ott az én becslésem. ';
      }
      if (r.megjegyzes) { ertes += r.megjegyzes + ' '; }
    } else {
      ertes = 'Ezt a leírás szavaiból számoltam ki' + (profKepUrl ? ', nem a fotóból' : '') + '. ';
      if (r.aiUzenet) { ertes += '<b>' + r.aiUzenet + '</b> '; }
    }
    if (r.durvaDb > 0) {
      ertes += '<b>' + r.durvaDb + ' tételnél a mennyiséget én tippeltem meg</b>, mert nem írtad oda. ';
    }
    if (r.nemErtett.length) {
      ertes += 'Ezeket kihagytam: ' + r.nemErtett.join(', ') + '. ';
    }
    ertes += 'A grammokat át tudod írni a soroknál, a kalória azonnal követi. ' +
      'Ha a tételt értettem félre, írd át a leírást, vagy vedd fel kézzel.';

    out.innerHTML =
      '<div class="prof-eredmeny">' +
      '<div class="prof-sum"><b>' + r.ossze.kcal + ' kcal</b>' +
      '<small>F ' + r.ossze.p + ' g · Sz ' + r.ossze.c + ' g · Zs ' + r.ossze.f + ' g</small></div>' +
      sorok +
      mealPick +
      '<button class="btn3d btn-wide" id="profAdd" type="button">Beírom a naplóba</button>' +
      '<button class="btn-ghost btn-wide" id="profLater" type="button">Előkészítem későbbre</button>' +
      '<p class="prof-ertes">' + ertes + '</p>' +
      '</div>';

    /* A becsult mennyiseg atirhato: a modell (vagy a szavas becsles) tippel, a tanyer
       viszont a felhasznalo elott van. A 100 grammos ertek a food objektumban ul, tehat
       az atszamolas pontos, nem aranyositas a korabbi kerekitett szambol. */
    function sorFrissit(i) {
      var t = r.tetelek[i];
      var f = t.food || {};
      var k = t.g / 100;
      t.kcal = Math.round((f.kcal || 0) * k);
      t.p = round1((f.p || 0) * k);
      t.c = round1((f.c || 0) * k);
      t.f = round1((f.f || 0) * k);
      var cel = out.querySelector('[data-k="' + i + '"]');
      if (cel) { cel.textContent = t.kcal + ' kcal'; }
      var o = { kcal: 0, p: 0, c: 0, f: 0 };
      r.tetelek.forEach(function (x) { o.kcal += x.kcal; o.p += x.p; o.c += x.c; o.f += x.f; });
      r.ossze = { kcal: o.kcal, p: round1(o.p), c: round1(o.c), f: round1(o.f) };
      var sum = out.querySelector('.prof-sum');
      if (sum) {
        sum.innerHTML = '<b>' + r.ossze.kcal + ' kcal</b><small>F ' + r.ossze.p +
          ' g · Sz ' + r.ossze.c + ' g · Zs ' + r.ossze.f + ' g</small>';
      }
    }

    out.querySelectorAll('[data-g]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        var i = +inp.dataset.g;
        var ertek = parseInt(inp.value, 10);
        if (!(ertek > 0)) { return; }                 /* ures mezo kozben ne ugraljon */
        r.tetelek[i].g = Math.min(5000, ertek);
        r.tetelek[i].biztos = 'pontos';               /* amit a felhasznalo ir be, az nem tipp */
        var jel = out.querySelectorAll('.prof-tetel')[i];
        if (jel) {
          var j = jel.querySelector('.pt-jel');
          if (j) { j.className = 'pt-jel pt-pontos'; j.textContent = 'megadtad'; }
        }
        sorFrissit(i);
      });
      inp.addEventListener('blur', function () {
        if (!(parseInt(inp.value, 10) > 0)) { inp.value = r.tetelek[+inp.dataset.g].g; }
      });
    });

    out.querySelectorAll('[data-meal]').forEach(function (b) {
      b.addEventListener('click', function () {
        out.querySelectorAll('[data-meal]').forEach(function (x) { x.classList.remove('is-on'); });
        b.classList.add('is-on');
      });
    });
    $('profAdd').addEventListener('click', function () {
      var sel = out.querySelector('[data-meal].is-on');
      commitTobb(r.tetelek, sel ? sel.dataset.meal : MEALS[guessMeal()].id);
    });

    /* Ugyanaz a piszkozat, mint a sima hozzaadas "Elokeszitem kesobbre" gombja: a KESZ
       tetelek mennek el, nem a becsles leirasa, tehat a szamok pontosan azok maradnak,
       amiket a Professzor kiirt es te esetleg atirtal a sorokon. Egy becslesbol tobb
       tetel is lehet, ezert mindegyik kulon piszkozat-sor lesz, ugyanazzal az etkezessel. */
    $('profLater').addEventListener('click', function () {
      var sel = out.querySelector('[data-meal].is-on');
      var meal = sel ? sel.dataset.meal : MEALS[guessMeal()].id;
      if (!state.drafts) { state.drafts = []; }
      r.tetelek.forEach(function (t) {
        state.drafts.push(makeEntry(t.food, t.g, meal));
      });
      pendingMeal = null;
      save();
      closeSheet();
      renderAll();
      goScreen('ma');
      toast('Előkészítve. A Ma képernyőn egy koppintás naplózni.');
    });
  }

  function openProfSheet() {
    profKepUrl = null;
    profKepFile = null;
    openSheet(
      '<h3>Professzor Süni</h3>' +
      '<div class="prof-head">' +
      '<span class="suni-slot" data-suni="prof"></span>' +
      '<p>Mondd el, mit ettél, vagy mutasd meg. Megtippelem, és ha mellélövök, javíthatsz rajta.</p>' +
      '</div>' +
      '<span class="prof-cimke">Becslés, nem mérés</span>' +
      '<div class="prof-foto-sor">' +
      '<button class="btn3d btn-ghost" id="profFotoBtn" type="button">Fotózom</button>' +
      '<button class="btn3d btn-ghost" id="profGalBtn" type="button">Galéria</button>' +
      '</div>' +
      '<input type="file" accept="image/*" capture="environment" id="profFile" hidden>' +
      '<input type="file" accept="image/*" id="profGal" hidden>' +
      '<div id="profElonezet"></div>' +
      '<textarea class="prof-ta" id="profTa" placeholder="Pl. két szelet teljes kiőrlésű kenyér vajjal és egy főtt tojás"></textarea>' +
      '<button class="btn3d btn-wide" id="profGo" type="button">Becsüld meg</button>' +
      '<div id="profOut"></div>'
    );

    function kepValaszt(file) {
      if (!file) { return; }
      profKepTorol();
      profKepFile = file;
      profKepUrl = URL.createObjectURL(file);
      $('profElonezet').innerHTML =
        '<div class="prof-elonezet"><img src="' + profKepUrl + '" alt="A lefotózott étel">' +
        '<button type="button" id="profKepX" aria-label="Fotó eldobása">×</button></div>' +
        '<p class="prof-ertes">Megnézem a képet, és abból becsülök. ' +
        'Ha írsz mellé pár szót, pontosabb leszek.</p>';
      $('profKepX').addEventListener('click', profKepTorol);
    }

    $('profFotoBtn').addEventListener('click', function () { $('profFile').click(); });
    $('profGalBtn').addEventListener('click', function () { $('profGal').click(); });
    $('profFile').addEventListener('change', function () { kepValaszt(this.files[0]); });
    $('profGal').addEventListener('change', function () { kepValaszt(this.files[0]); });

    $('profGo').addEventListener('click', function () {
      var szoveg = $('profTa').value.trim();
      if (!szoveg && !profKepFile) {
        $('profOut').innerHTML =
          '<div class="prof-eredmeny"><p class="prof-ertes">' +
          'Írd le pár szóval, mit ettél, vagy mutass egy képet.</p></div>';
        return;
      }
      profBecsles(szoveg, profKepFile);
    });

    setTimeout(function () { var t = $('profTa'); if (t) { t.focus(); } }, 60);
  }

  /* ---------------- vonalkod-olvaso ---------------- */
  var scanStream = null, scanStop = false;

  var zxReader = null;

  /* HAROM HIBA EGYUTT ADOTT HAROM KULONBOZO KODOT UGYANARRA AZ UVEGRE (merve 2026-12-20,
     a tulajdonos fotoja: natu farm by Natura Hill, a dobozon 5999884050773). (1) A formatum-listaban
     ott allt a `code_128`, ami logisztikai jelkep, nem fogyasztoi termekkod, es nincs olyan
     hossz- vagy ellenorzo-szabalya, ami egy IVES felulet torzitott savjaibol szuletett
     reszleges olvasatot kizarna. (2) A kod az ELSO talalatra elment a keresesbe, egyetlen
     kepkockabol, szavazas nelkul. (3) Az egyetlen szuro a `c.length >= 6` volt, ES elotte egy
     `replace(/\D/g,'')`, ami a szemetbol is szamsort gyartott. Harom hiba, egy tunet.
     Javitva: csak fogyasztoi formatumok, sajat ellenorzo szamjegy, es KET egyezo olvasat. */
  var scanJelolt = '', scanDb = 0;

  /* EAN-13, EAN-8 es UPC-A ugyanazt a mod-10-et hasznalja: jobbrol balra, az ellenorzo
     szamjegyet kihagyva, 3-1-3-1... sulyozassal. */
  function ellenorzoOk(c) {
    var osszeg = 0, s = 3;
    for (var i = c.length - 2; i >= 0; i--) { osszeg += parseInt(c.charAt(i), 10) * s; s = 4 - s; }
    return (osszeg + parseInt(c.charAt(c.length - 1), 10)) % 10 === 0;
  }

  /* A UPC-E nyolc szamjegye egy osszenyomott UPC-A: az ellenorzo szamjegy a KITERJESZTETT
     alakra vonatkozik, tehat nyolc jegyen merve hibasnak latszana egy hibatlan kod is. */
  function upceKiterjeszt(c) {
    if (c.length !== 8 || (c.charAt(0) !== '0' && c.charAt(0) !== '1')) { return ''; }
    var r = c.charAt(0), d = c.slice(1, 7), u = c.charAt(6), v = c.charAt(7);
    if (u === '0' || u === '1' || u === '2') { return r + d.slice(0, 2) + u + '0000' + d.slice(2, 5) + v; }
    if (u === '3') { return r + d.slice(0, 3) + '00000' + d.slice(3, 5) + v; }
    if (u === '4') { return r + d.slice(0, 4) + '00000' + d.charAt(4) + v; }
    return r + d.slice(0, 5) + '0000' + u + v;
  }

  /* Ures sztringet ad, ha a kod nem ervenyes -- a hivo ilyenkor TOVABB olvas, nem keres ra. */
  function kodErvenyes(nyers) {
    var c = (nyers || '').replace(/\s/g, '');
    if (!/^[0-9]+$/.test(c)) { return ''; }
    if (c.length === 13 || c.length === 12) { return ellenorzoOk(c) ? c : ''; }
    if (c.length === 8) {
      if (ellenorzoOk(c)) { return c; }
      var a = upceKiterjeszt(c);
      return (a && ellenorzoOk(a)) ? a : '';
    }
    return '';
  }

  /* Ket EGYMAS UTANI egyezo, ervenyes olvasat kell. Egy torzult sav veletlenul atmehet az
     ellenorzo szamjegyen, de hogy ketszer UGYANAZT a hibas kodot adja, az mar nem veletlen. */
  function kodSzavazat(nyers) {
    var c = kodErvenyes(nyers);
    if (!c) { scanJelolt = ''; scanDb = 0; return ''; }
    if (c === scanJelolt) { scanDb++; } else { scanJelolt = c; scanDb = 1; }
    return scanDb >= 2 ? c : '';
  }

  function scanLeallit() {
    scanStop = true;
    if (zxReader) {
      try { zxReader.reset(); } catch (e) { /* mar leallt */ }
      zxReader = null;
    }
    if (scanStream) {
      scanStream.getTracks().forEach(function (t) { t.stop(); });
      scanStream = null;
    }
  }

  /* A ZXing csak akkor kerul le, ha a bongeszonek nincs sajat olvasoja (iPhone).
     Androidon ez a 336 KB soha nem toltodik le. */
  var zxToltes = null;
  function zxingBetolt() {
    if (window.ZXing) { return Promise.resolve(true); }
    if (zxToltes) { return zxToltes; }
    zxToltes = new Promise(function (ok) {
      var sc = document.createElement('script');
      sc.src = OFF.alap() + 'js/vendor/zxing.min.js';
      sc.onload = function () { ok(!!window.ZXing); };
      sc.onerror = function () { ok(false); };
      document.head.appendChild(sc);
    });
    return zxToltes;
  }

  function scanUzenet(html) {
    var el = $('scanMsg');
    if (el) { el.innerHTML = html; }
  }

  /* A SAJAT TETEL MEGELOZ MINDENT, es eddig egyaltalan NEM szerepelt ebben a lancban
     (merve 2026-12-20 18:0x, a tulajdonos jelzese). A mentes helyesen eltette a kodot
     (`f.code = code`), a beolvasas viszont csak a letoltott csomagot es az elo OFF-ot
     kerdezte meg, tehat egy sajat kezzel felvitt termek SOHA nem kerult elo ujra: a
     masodik beolvasas ugyanazt az "ismeretlen" lapot adta, es a felhasznalo ugyanazt a
     terméket vette fel masodszor. A sajat adat ket okbol is elol van: o irta be a dobozrol
     (tehat pontosabb, mint egy hianyos kozosségi sor), es halozat nelkul is megvan. */
  function sajatKod(code) {
    var c = String(code), lista = state.own || [];
    for (var i = lista.length - 1; i >= 0; i--) {
      if (String(lista[i].code || '') === c) { return lista[i]; }
    }
    return null;
  }

  /* A talalt kod utja: sajat tetel -> helyi csomag -> elo OFF lekerdezes -> kezi felvitel. */
  function kodFeldolgoz(code) {
    scanLeallit();
    var sajat = sajatKod(code);
    if (sajat) {
      state.scans++; save();
      openAddSheet(sajat);
      toast('Megvan, a sajátjaid közül: ' + sajat.name);
      return;
    }
    var helyi = OFF.kod(code);
    if (helyi) {
      state.scans++; save();
      openAddSheet(helyi);
      toast('Megvan: ' + helyi.name);
      return;
    }
    scanUzenet('A kód (' + code + ') nincs a letöltött csomagban. Rákérdezek az Open Food Factsnél...');
    OFF.elo(code).then(function (f) {
      /* Harom kimenet, nem ketto. A kozepso (az OFF ismeri a termeket, de a
         taperteket meg senki nem toltotte fel) eddig ugyanide esett, mint a
         teljesen ismeretlen kod, es a nevet is ujra be kellett irni. Merve
         2026-12-20: a 5901359154954 (Peroni, 330 ml) pont ilyen. */
      if (f && f.hianyos) {
        openOwnSheet(code, f);
        toast('Megvan a neve, a tápértéke nincs feltöltve.');
        return;
      }
      if (f) {
        state.scans++; save();
        openAddSheet(f);
        toast('Megvan: ' + f.name);
      } else {
        openOwnSheet(code);
        toast('Ez a kód ismeretlen. Vedd fel egyszer, és megmarad.');
      }
    });
  }

  function openScanSheet() {
    scanStop = false;
    scanJelolt = ''; scanDb = 0;
    openSheet(
      '<h3>Vonalkód</h3>' +
      '<p class="sheet-sub">Tartsd a kamera elé a termék vonalkódját. Ha nem akar összejönni, ' +
      'alatta be tudod írni kézzel is.</p>' +
      '<div class="scan-stage"><video id="scanVideo" playsinline muted></video>' +
      '<div class="scan-frame"><div class="scan-line"></div></div></div>' +
      '<p class="scan-msg" id="scanMsg">Kamera indítása...</p>' +
      '<label class="field" style="margin-top:4px"><span class="field-lab">Vonalkód kézzel</span>' +
      '<input class="inp" id="scanManual" type="text" inputmode="numeric" autocomplete="off" placeholder="5998200750779"></label>' +
      '<button class="btn3d btn-wide" id="scanManualGo" type="button">Keresés a kód alapján</button>' +
      '<p class="scan-forras">Adatforrás: Open Food Facts (ODbL), magyarországi termékek.</p>'
    );

    $('scanManualGo').addEventListener('click', function () {
      var c = ($('scanManual').value || '').replace(/\D/g, '');
      if (c.length < 6) { toast('Nyolc-tizenhárom számjegy kell.'); return; }
      /* Jelez, de NEM zar ki: lehet olyan kod, amit nem ismerunk fel helyesnek. */
      if (!kodErvenyes(c)) { toast('Az ellenőrző számjegy nem stimmel, de rákeresek.'); }
      kodFeldolgoz(c);
    });

    OFF.betolt().then(function (n) {
      if (!n) {
        scanUzenet('A termékcsomagot nem sikerült betölteni, de a kézi kód így is működik.');
      }
      scanInditas();
    });
  }

  function scanInditas() {
    var video = $('scanVideo');
    if (!video) { return; }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      scanUzenet('Nincs kamera-hozzáférés ezen az eszközön. Írd be a kódot kézzel.');
      video.parentNode.hidden = true;
      return;
    }
    if (!('BarcodeDetector' in window)) {
      scanUzenet('Olvasó betöltése...');
      zxingBetolt().then(function (megvan) {
        if (scanStop) { return; }
        if (!megvan) {
          scanUzenet('Az olvasó nem töltődött be. A kódot be tudod írni kézzel.');
          video.parentNode.hidden = true;
          return;
        }
        zxingInditas(video);
      });
      return;
    }

    var detector;
    try {
      detector = new window.BarcodeDetector({
        formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e']
      });
    } catch (e) {
      scanUzenet('A vonalkód-olvasó nem indult el. Írd be a kódot kézzel.');
      video.parentNode.hidden = true;
      return;
    }

    navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } }, audio: false
    }).then(function (stream) {
      if (scanStop) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
      scanStream = stream;
      video.srcObject = stream;
      video.play();
      scanUzenet('Keresem a vonalkódot...');
      var fut = function () {
        if (scanStop || !scanStream) { return; }
        detector.detect(video).then(function (kodok) {
          if (scanStop) { return; }
          if (kodok && kodok.length) {
            var c = kodSzavazat(kodok[0].rawValue || '');
            if (c) { scanUzenet('Beolvasva: ' + c); kodFeldolgoz(c); return; }
          }
          setTimeout(fut, 220);
        }).catch(function () {
          if (!scanStop) { setTimeout(fut, 400); }
        });
      };
      fut();
    }).catch(function (e) {
      var ok = (e && e.name === 'NotAllowedError')
        ? 'A kamerát nem engedted meg. A kódot be tudod írni kézzel.'
        : 'A kamera nem indult el (' + ((e && e.name) || 'ismeretlen') + '). Írd be a kódot kézzel.';
      scanUzenet(ok);
      video.parentNode.hidden = true;
    });
  }

  function zxingInditas(video) {
    try {
      /* Ugyanaz a korlat, mint a BarcodeDetectornal: a ZXing alapbol MINDEN formatumot
         probal, a Code 128-at is, es eppen az adta a hamis olvasatokat az ives dobozon. */
      var Z = window.ZXing, hints = null;
      if (Z.DecodeHintType && Z.BarcodeFormat && typeof Map === 'function') {
        hints = new Map();
        hints.set(Z.DecodeHintType.POSSIBLE_FORMATS,
          [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E]);
      }
      zxReader = new Z.BrowserMultiFormatReader(hints);
    } catch (e) {
      scanUzenet('Az olvasó nem indult el. Írd be a kódot kézzel.');
      video.parentNode.hidden = true;
      return;
    }
    scanUzenet('Keresem a vonalkódot...');
    zxReader.decodeFromConstraints(
      { video: { facingMode: { ideal: 'environment' } }, audio: false },
      video,
      function (eredmeny, hiba) {
        if (scanStop || !eredmeny) { return; }
        var c = kodSzavazat(eredmeny.getText ? eredmeny.getText() : '');
        if (c) { scanUzenet('Beolvasva: ' + c); kodFeldolgoz(c); }
      }
    ).catch(function (e) {
      var ok = (e && e.name === 'NotAllowedError')
        ? 'A kamerát nem engedted meg. A kódot be tudod írni kézzel.'
        : 'A kamera nem indult el (' + ((e && e.name) || 'ismeretlen') + '). Írd be a kódot kézzel.';
      scanUzenet(ok);
      video.parentNode.hidden = true;
    });
  }

  /* elozetes (opcionalis): { name, brand } -- az OFF ismeri a termeket, de a
     tapertekét nem. Ilyenkor a nevet nem kell ujra beirni, es a Professzor
     egy koppintassal megbecsuli a szamokat. A becsles NEM megy be magatol:
     a mezokbe irja, te hagyod jova a Mentessel. */
  function openOwnSheet(code, elozetes) {
    var elozNev = (elozetes && elozetes.name) || '';
    var elozMarka = (elozetes && elozetes.brand) || '';
    openSheet(
      '<h3>Saját étel</h3>' +
      '<p class="sheet-sub">' + (elozNev
        ? 'Az Open Food Facts ismeri ezt a terméket (' + elozNev + (elozMarka ? ', ' + elozMarka : '') +
          '), de a tápértékét még senki nem töltötte fel. Írd be a dobozról, vagy kérd meg a Professzort, hogy becsülje meg.'
        : (code
          ? 'Ezt a vonalkódot (' + code + ') senki nem vitte még fel. Add meg 100 grammra, és onnantól a tiéd marad.'
          : 'Amit itthon főzöl. Add meg 100 grammra, és onnantól egy koppintás lesz.')) + '</p>' +
      '<label class="field"><span class="field-lab">Név</span><input class="inp" id="ownName" type="text" placeholder="Nagyi rakott krumplija" value="' +
        elozNev.replace(/"/g, '&quot;') + '"></label>' +
      '<div class="field-row" style="margin-top:12px">' +
      '<label class="field"><span class="field-lab">kcal</span><input class="inp" id="ownK" type="number" min="0" max="900"></label>' +
      '<label class="field"><span class="field-lab">fehérje g</span><input class="inp" id="ownP" type="number" min="0" max="100"></label>' +
      '<label class="field"><span class="field-lab">szénhidrát g</span><input class="inp" id="ownC" type="number" min="0" max="100"></label>' +
      '</div>' +
      '<label class="field" style="margin-top:12px"><span class="field-lab">zsír g</span><input class="inp" id="ownF" type="number" min="0" max="100"></label>' +
      '<p class="own-ell" id="ownEll" hidden></p>' +
      (elozNev ? '<button class="btn-ghost btn-wide" id="ownBecsul" type="button">Megbecsüli a Professzor</button>' : '') +
      '<button class="btn3d btn-wide" id="ownSave" type="button">Mentés</button>'
    );

    /* A becsult szamok a mezokbe kerulnek, nem a naploba: a mentes a te gombod. */
    if (elozNev && $('ownBecsul')) {
      $('ownBecsul').addEventListener('click', function () {
        var gomb = this;
        gomb.disabled = true;
        gomb.textContent = 'Gondolkodik...';
        var kerdes = '100 g ' + elozNev + (elozMarka ? ' (' + elozMarka + ')' : '');
        AI.becsul(kerdes, { tapertek: tablaKereso, nev: nevKereso }).then(function (r) {
          gomb.disabled = false;
          gomb.textContent = 'Megbecsüli a Professzor';
          var t = r && !r.hiba && r.tetelek && r.tetelek[0];
          var alap = t && t.food;
          if (!alap) {
            ownEllenorzes('A Professzor ezt nem tudta megbecsülni. Írd be a dobozról.');
            return;
          }
          $('ownK').value = Math.round(alap.kcal);
          $('ownP').value = alap.p;
          $('ownC').value = alap.c;
          $('ownF').value = alap.f;
          ownEllenorzes('Ez a Professzor becslése 100 grammra, nem mért adat. Nézd át, és ha a dobozon más áll, írd át.');
        });
      });
    }

    function ownEllenorzes(szoveg) {
      var el = $('ownEll');
      if (!el) { return; }
      el.textContent = szoveg || '';
      el.hidden = !szoveg;
    }

    $('ownSave').addEventListener('click', function () {
      var name = ($('ownName').value || '').trim();
      if (!name) { toast('A névvel kezdd.'); return; }
      var f = {
        id: 'o' + Math.random().toString(36).slice(2, 8),
        name: name,
        kcal: +$('ownK').value || 0,
        p: +$('ownP').value || 0,
        c: +$('ownC').value || 0,
        f: +$('ownF').value || 0,
        own: true
      };
      if (code) { f.code = code; }
      /* Az ellenorzes SOSEM tartja vissza a tetelt, csak megjeloli. Egy elgepelt
         tizedesjegy honapokig torzitana a napi osszeget, de egy blokkolo ablak
         rosszabb: ott a helyes adat is elveszhet egy felreertett kerdes miatt. */
      var baj = window.ELLENORZES ? ELLENORZES.ellenoriz(f) : null;
      if (baj) { f.gyanus = ELLENORZES.uzenet(baj); }
      state.own.push(f);
      checkBadges();
      save();
      closeSheet();
      renderFoodList();
      toast(baj ? 'Mentve, de a számok nem jönnek ki. Nézd át.' : 'Mentve. Megtalálod a Sajátok között.');
    });
  }

  /* ---------------- render: Stat ---------------- */
  function renderStat() {
    var days = [], sum = 0, hit = 0, logged = 0;
    for (var i = -6; i <= 0; i++) {
      var t = dayTotals(dayKey(i));
      days.push({ off: i, t: t });
      if (t.count) { logged++; sum += t.kcal; }
      if (isOnTarget(t)) { hit++; }
    }
    $('sAvg').textContent = logged ? Math.round(sum / logged) : 0;
    $('sHit').textContent = hit;
    $('sStreak').textContent = streak();
    $('sBest').textContent = bestStreak();

    drawWeekChart(days);
    renderWeight();
    drawDonut();
    drawDiscipline();
  }

  function drawWeekChart(days) {
    var svg = $('weekChart');
    var W = 320, H = 170, top = 12, bottom = 138;
    var goal = state.goals.kcal;
    var max = Math.max(goal, Math.max.apply(null, days.map(function (d) { return d.t.kcal; }))) * 1.12;
    var bw = 28, gap = (W - 20 - days.length * bw) / (days.length - 1);
    var out = '';

    var gy = bottom - (goal / max) * (bottom - top);
    out += '<line class="goal-line" x1="6" y1="' + gy.toFixed(1) + '" x2="' + (W - 6) + '" y2="' + gy.toFixed(1) + '"/>';

    days.forEach(function (d, i) {
      var x = 10 + i * (bw + gap);
      var h = d.t.kcal > 0 ? Math.max(4, (d.t.kcal / max) * (bottom - top)) : 4;
      var y = bottom - h;
      var cls = d.t.kcal === 0 ? 'bar is-empty' : (d.t.kcal > goal ? 'bar is-over' : 'bar');
      out += '<rect class="' + cls + '" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw + '" height="' + h.toFixed(1) + '" rx="6"/>';
      out += '<text class="bar-lab" x="' + (x + bw / 2).toFixed(1) + '" y="' + (bottom + 15) + '" text-anchor="middle">' + shortDayName(d.off) + '</text>';
      if (d.t.kcal > 0) {
        var inside = h > 34;
        out += '<text class="bar-lab' + (inside ? ' is-inside' : '') + '" x="' + (x + bw / 2).toFixed(1) +
          '" y="' + (inside ? (y + 15).toFixed(1) : (y - 5).toFixed(1)) + '" text-anchor="middle">' + d.t.kcal + '</text>';
      }
    });
    svg.innerHTML = out;
  }

  function drawDonut() {
    var p = 0, c = 0, f = 0;
    for (var i = -6; i <= 0; i++) {
      var t = dayTotals(dayKey(i));
      p += t.p; c += t.c; f += t.f;
    }
    // energy share, not gram share: protein 4, carb 4, fat 9 kcal per gram
    var ep = p * 4, ec = c * 4, ef = f * 9;
    var tot = ep + ec + ef || 1;
    var parts = [
      { lab: 'Fehérje', val: ep / tot, col: 'var(--prot)', g: Math.round(p) },
      { lab: 'Szénhidrát', val: ec / tot, col: 'var(--carb)', g: Math.round(c) },
      { lab: 'Zsír', val: ef / tot, col: 'var(--fat)', g: Math.round(f) }
    ];
    var r = 42, circ = 2 * Math.PI * r, acc = 0, out = '';
    out += '<circle cx="60" cy="60" r="' + r + '" fill="none" stroke="var(--line)" stroke-width="16"/>';
    parts.forEach(function (pt) {
      var len = pt.val * circ;
      out += '<circle cx="60" cy="60" r="' + r + '" fill="none" stroke="' + pt.col + '" stroke-width="16"' +
        ' stroke-dasharray="' + len.toFixed(1) + ' ' + (circ - len).toFixed(1) + '"' +
        ' stroke-dashoffset="' + (-acc).toFixed(1) + '" transform="rotate(-90 60 60)"/>';
      acc += len;
    });
    $('macroDonut').innerHTML = out;
    $('macroLegend').innerHTML = parts.map(function (pt) {
      return '<li><span class="lg-dot" style="background:' + pt.col + '"></span>' + pt.lab +
        '<span class="lg-val">' + Math.round(pt.val * 100) + '%</span></li>';
    }).join('');
  }

  function drawDiscipline() {
    var out = '';
    for (var i = -34; i <= 0; i++) {
      var t = dayTotals(dayKey(i));
      var cls = t.count === 0 ? 'disc' : (t.count >= 3 ? 'disc is-on' : 'disc is-part');
      out += '<div class="' + cls + '" title="' + dayKey(i) + '"></div>';
    }
    $('discGrid').innerHTML = out;
  }

  /* ---------------- render: Celok ---------------- */
  function renderCelok() {
    var li = levelInfo();
    $('levelName').textContent = li.level.n + '. szint  ·  ' + li.level.name;
    $('xpFill2').style.width = li.pct + '%';
    $('levelSub').textContent = li.next
      ? li.toNext + ' XP a ' + li.next.n + '. szintig'
      : 'Elérted a legmagasabb szintet.';

    var ul = $('quests');
    ul.innerHTML = '';
    state.quests.list.forEach(function (q) {
      var def = questDef(q.id);
      if (!def) { return; }
      var pr = questProgress(def);
      var done = pr.now >= pr.max;
      var liEl = document.createElement('li');
      liEl.className = 'quest' + (done ? ' is-done' : '');
      liEl.innerHTML =
        '<span class="q-check">v</span>' +
        '<span class="q-main"><span class="q-name">' + def.name + '</span>' +
        '<span class="q-prog">' + (def.kind === 'proteinPct' ? Math.min(pr.now, pr.max) + '% / ' + pr.max + '%' : Math.min(pr.now, pr.max) + ' / ' + pr.max) + '</span></span>' +
        '<span class="q-xp">+' + def.xp + ' XP</span>';
      ul.appendChild(liEl);
    });

    var loggedThisWeek = 0;
    for (var i = -6; i <= 0; i++) { if (dayTotals(dayKey(i)).count > 0) { loggedThisWeek++; } }
    var wk = Math.min(5, loggedThisWeek);
    $('weeklyCount').textContent = wk + ' / 5';
    $('weeklyFill').style.width = (wk / 5 * 100) + '%';

    var bWrap = $('badges');
    bWrap.innerHTML = '';
    BADGES.forEach(function (b) {
      var owned = state.badges.indexOf(b.id) > -1;
      var el = document.createElement('div');
      el.className = 'badge' + (owned ? '' : ' is-locked');
      el.innerHTML =
        '<div class="b-ico"><svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">' +
        '<path d="' + b.ico + '" fill="' + (owned ? 'var(--amber-dark)' : 'var(--ink-soft)') + '"/></svg></div>' +
        '<span class="b-name">' + b.name + '</span><span class="b-sub">' + b.sub + '</span>';
      bWrap.appendChild(el);
    });
  }

  /* ---------------- sajat recept ---------------- */
  function receptOsszeg(tetelek) {
    var o = { kcal: 0, p: 0, c: 0, f: 0, g: 0 };
    tetelek.forEach(function (t) {
      var k = t.g / 100;
      o.kcal += t.food.kcal * k;
      o.p += t.food.p * k;
      o.c += t.food.c * k;
      o.f += t.food.f * k;
      o.g += t.g;
    });
    return o;
  }

  function openReceptSheet() {
    var tetelek = [];
    var sulyNyult = false;

    openSheet(
      '<h3>Saját recept</h3>' +
      '<p class="sheet-sub">Rakd össze a meglévő ételekből, grammra. Elmentem egy ételnek, és onnantól egy koppintás lesz, mint bármi más.</p>' +
      '<label class="field"><span class="field-lab">A recept neve</span>' +
      '<input class="inp" id="rcpName" type="text" placeholder="Nagyi rakott krumplija"></label>' +
      '<p class="field-lab" style="margin-top:14px">Hozzávalók</p>' +
      '<div class="rcp-list" id="rcpList"></div>' +
      '<p class="rcp-ures" id="rcpUres">Még üres. Keress rá az első hozzávalóra.</p>' +
      '<input class="inp" id="rcpQ" type="search" placeholder="Keress hozzávalót: tojás, rizs, tejföl..." autocomplete="off">' +
      '<ul class="rcp-hits" id="rcpHits"></ul>' +
      '<div class="field-row" style="margin-top:14px">' +
      '<label class="field"><span class="field-lab">Kész étel súlya (g)</span>' +
      '<input class="inp" id="rcpTotal" type="number" min="1" max="20000" value="0"></label>' +
      '<label class="field"><span class="field-lab">Hány adag</span>' +
      '<input class="inp" id="rcpPort" type="number" min="1" max="30" value="1"></label>' +
      '</div>' +
      '<div class="nutri-row" id="rcpNutri"></div>' +
      '<p class="hint" id="rcpHint"></p>' +
      '<button class="btn3d btn-wide" id="rcpSave" type="button">Recept mentése</button>'
    );

    function frissit() {
      var o = receptOsszeg(tetelek);
      if (!sulyNyult) { $('rcpTotal').value = Math.round(o.g); }
      var suly = Math.max(1, +$('rcpTotal').value || Math.round(o.g) || 1);
      var adag = Math.max(1, parseInt($('rcpPort').value, 10) || 1);
      var adagG = Math.round(suly / adag);
      var k = adagG / 100;

      $('rcpUres').hidden = tetelek.length > 0;
      $('rcpList').innerHTML = tetelek.map(function (t, i) {
        return '<div class="rcp-row">' +
          '<span class="rcp-nev"><b>' + t.food.name + '</b><span>' +
          Math.round(t.food.kcal * t.g / 100) + ' kcal</span></span>' +
          '<span class="rcp-g"><input class="inp" type="number" min="1" max="5000" value="' + t.g +
          '" data-gidx="' + i + '" aria-label="' + t.food.name + ' grammban"></span>' +
          '<button class="rcp-del" type="button" data-del="' + i + '" aria-label="Törlés">&#215;</button>' +
          '</div>';
      }).join('');

      var per100 = suly > 0 ? 100 / suly : 0;
      $('rcpNutri').innerHTML =
        '<div class="nutri"><b>' + Math.round(o.kcal * per100 * k) + '</b><span>kcal / adag</span></div>' +
        '<div class="nutri"><b>' + round1(o.p * per100 * k) + '</b><span>fehérje g</span></div>' +
        '<div class="nutri"><b>' + round1(o.c * per100 * k) + '</b><span>szénhidrát g</span></div>' +
        '<div class="nutri"><b>' + round1(o.f * per100 * k) + '</b><span>zsír g</span></div>';

      var veszt = Math.round(o.g) - suly;
      $('rcpHint').textContent = tetelek.length
        ? ('Egész tál: ' + Math.round(o.kcal) + ' kcal, ' + Math.round(o.g) + ' g hozzávalóból. ' +
          (veszt > 0 ? ('Sütés közben ' + veszt + ' g-ot számolsz veszteségnek, ') : (veszt < 0 ? ('A kész étel ' + (-veszt) + ' g-mal nehezebb, ') : '')) +
          'egy adag ' + adagG + ' g.')
        : '';

      $('rcpList').querySelectorAll('[data-gidx]').forEach(function (inp) {
        inp.addEventListener('change', function () {
          tetelek[+inp.dataset.gidx].g = Math.max(1, parseInt(inp.value, 10) || 1);
          sulyNyult = false;
          frissit();
        });
      });
      $('rcpList').querySelectorAll('[data-del]').forEach(function (b) {
        b.addEventListener('click', function () {
          tetelek.splice(+b.dataset.del, 1);
          sulyNyult = false;
          frissit();
        });
      });
    }

    /* A hozzavalo-kereso UGYANAZT a halmazt lassa, mint a naplozas keresoje: sajat etelek
       es magyar fogasok elol, utana az alapanyag-tabla, vegul a bolti csomag. Eddig a bolti
       reteg kimaradt belole, tehat egy vonalkodos tetelt a naplozasban meg lehetett talalni,
       a receptbe viszont nem lehetett felvenni. A talalatok szama 8-rol 20-ra nott: a lista
       gorgetheto (.rcp-hits max-height 210px, overflow auto), tehat ez nem nyujtja meg a lapot.
       A tulajdonos kerese, 2026-12-18. */
    function talalatok() {
      var nyers = ($('rcpQ').value || '').trim();
      var q = PROF.norm(nyers);
      var ul = $('rcpHits');
      if (q.length < 2) { ul.innerHTML = ''; return; }
      var MAX = 20;
      var hits = allFoods().filter(function (f) {
        return PROF.norm(f.name).indexOf(q) !== -1 || PROF.norm(f.brand || '').indexOf(q) !== -1;
      }).slice(0, MAX);
      if (hits.length < MAX) {
        if (!USDA.allapot().betoltve) {
          USDA.betolt().then(function () { talalatok(); });
        } else {
          USDA.keres(nyers, MAX - hits.length).forEach(function (f) { hits.push(f); });
        }
      }
      if (hits.length < MAX) {
        if (!OFF.allapot().betoltve) {
          OFF.betolt().then(function () { talalatok(); });
        } else {
          var megvan = {};
          hits.forEach(function (f) { if (f.code) { megvan[f.code] = 1; } });
          OFF.keres(nyers, MAX - hits.length).forEach(function (f) {
            if (!megvan[f.code]) { megvan[f.code] = 1; hits.push(f); }
          });
        }
      }
      ul.innerHTML = hits.map(function (f, i) {
        var cimke = f.src === 'usda' ? ' <span class="h-src">alapanyag</span>'
          : (f.src === 'off' || f.src === 'off-elo') ? ' <span class="h-src">bolti</span>' : '';
        var marka = f.brand ? ' <span class="h-marka">' + f.brand + '</span>' : '';
        return '<li data-hit="' + i + '"><span>' + f.name + marka + cimke + '</span>' +
          '<span class="h-kcal">' + f.kcal + ' kcal / 100 g</span></li>';
      }).join('') || '<li class="rcp-ures" style="cursor:default">Ezt még nem ismerem. Vedd fel saját ételként.</li>';
      ul.querySelectorAll('[data-hit]').forEach(function (li) {
        li.addEventListener('click', function () {
          var f = hits[+li.dataset.hit];
          tetelek.push({ food: f, g: f.serving ? f.serving.g : 100 });
          $('rcpQ').value = '';
          ul.innerHTML = '';
          sulyNyult = false;
          frissit();
        });
      });
    }

    $('rcpQ').addEventListener('input', talalatok);
    $('rcpTotal').addEventListener('input', function () { sulyNyult = true; frissit(); });
    $('rcpPort').addEventListener('input', frissit);

    $('rcpSave').addEventListener('click', function () {
      var nev = ($('rcpName').value || '').trim();
      if (!nev) { toast('A recept nevével kezdd.'); $('rcpName').focus(); return; }
      if (!tetelek.length) { toast('Legalább egy hozzávaló kell.'); return; }
      var o = receptOsszeg(tetelek);
      var suly = Math.max(1, +$('rcpTotal').value || Math.round(o.g));
      var adag = Math.max(1, parseInt($('rcpPort').value, 10) || 1);
      var per100 = 100 / suly;
      var f = {
        id: 'r' + Math.random().toString(36).slice(2, 8),
        name: nev,
        kcal: Math.round(o.kcal * per100),
        p: round1(o.p * per100),
        c: round1(o.c * per100),
        f: round1(o.f * per100),
        own: true,
        serving: { label: '1 adag', g: Math.round(suly / adag) },
        recept: {
          keszG: suly,
          adag: adag,
          tetelek: tetelek.map(function (t) { return { id: t.food.id, nev: t.food.name, g: t.g }; })
        }
      };
      state.own.push(f);
      checkBadges();
      save();
      closeSheet();
      curFilter = 'own';
      $('chipRow').querySelectorAll('.chip').forEach(function (x) {
        x.classList.toggle('is-on', x.dataset.filter === 'own');
      });
      renderFoodList();
      toast('Recept mentve: ' + nev + '.');
    });

    frissit();
    setTimeout(function () { var n = $('rcpName'); if (n) { n.focus(); } }, 60);
  }

  /* ---------------- testsuly ---------------- */
  function kgTxt(n) { return (Math.round(n * 10) / 10).toFixed(1).replace('.', ','); }

  function weightList() {
    var out = [];
    Object.keys(state.weights).forEach(function (k) {
      var kg = +state.weights[k];
      if (kg > 0) { out.push({ key: k, kg: kg, t: new Date(k + 'T12:00:00').getTime() }); }
    });
    out.sort(function (a, b) { return a.t - b.t; });
    return out;
  }

  function weightDelta(list, napok) {
    if (list.length < 2) { return null; }
    var utolso = list[list.length - 1];
    var hatar = utolso.t - napok * 86400000;
    var ref = null;
    for (var i = list.length - 2; i >= 0; i--) {
      ref = list[i];
      if (list[i].t <= hatar) { break; }
    }
    if (!ref) { return null; }
    return { diff: utolso.kg - ref.kg, naprefr: Math.round((utolso.t - ref.t) / 86400000) };
  }

  function renderWeight() {
    var list = weightList();
    var hid = !!state.settings.wHide;
    wPick = null;   /* uj adat vagy ujrarajzolas: a kiirt pont nem ragad be */
    var eye = $('wEye');
    eye.setAttribute('aria-pressed', hid ? 'true' : 'false');
    eye.setAttribute('aria-label', hid ? 'Értékek megmutatása' : 'Értékek elrejtése');

    /* An SVG element has no `hidden` IDL property (that lives on HTMLElement):
       `svg.hidden = true` sets a JS field, the attribute never lands, and the
       chart stays on screen while the code reads back `hidden === true`.
       Measured 2026-12-17 on a screenshot. Set the attribute itself. */
    if (hid) { $('weightChart').setAttribute('hidden', ''); } else { $('weightChart').removeAttribute('hidden'); }
    $('wTakart').hidden = !hid;

    if (hid) {
      $('wNow').textContent = '* * *';
      $('wUnit').hidden = true;
      $('wDelta').hidden = true;
      $('wTotal').hidden = true;
      $('wNote').textContent = 'A rögzítés ilyenkor is megy, csak nem látszik a szám.';
      return;
    }
    $('wUnit').hidden = false;

    if (!list.length) {
      $('wNow').textContent = '-';
      $('wDelta').hidden = true;
      $('wTotal').hidden = true;
      $('wNote').textContent = 'Még nincs súlyod rögzítve. Egy adat is elég a kezdéshez.';
      drawWeightChart([]);
      return;
    }

    var utolso = list[list.length - 1];
    $('wNow').textContent = kgTxt(utolso.kg);
    var d = weightDelta(list, 7);
    var dEl = $('wDelta');
    if (d) {
      dEl.hidden = false;
      var jel = d.diff > 0 ? '+' : (d.diff < 0 ? '-' : '');
      dEl.textContent = jel + kgTxt(Math.abs(d.diff)) + ' kg / ' + d.naprefr + ' nap';
      dEl.className = 'w-delta' + (d.diff < -0.05 ? ' is-le' : (d.diff > 0.05 ? ' is-fel' : ''));
    } else {
      dEl.hidden = true;
    }
    /* Az ELSO merestol szamitott valtozas: ez a TELJES listabol jon, nem a
       kirajzolt utolso 30-bol, kulonben egy regebbi kezdes csendben kimaradna. */
    var tEl = $('wTotal');
    if (list.length > 1) {
      var elso = list[0];
      var ossz = utolso.kg - elso.kg;
      var osszNap = Math.max(1, Math.round((utolso.t - elso.t) / 86400000));
      var mondat;
      if (ossz < -0.05) { mondat = 'Az első mérés óta <b>' + kgTxt(-ossz) + ' kg-ot fogytál</b>.'; }
      else if (ossz > 0.05) { mondat = 'Az első mérés óta <b>' + kgTxt(ossz) + ' kg-ot híztál</b>.'; }
      else { mondat = 'Az első mérés óta <b>nem változott</b> a súlyod.'; }
      tEl.hidden = false;
      tEl.className = 'w-osszes' + (ossz < -0.05 ? ' is-le' : (ossz > 0.05 ? ' is-fel' : ''));
      tEl.innerHTML = mondat + ' ' + kgTxt(elso.kg) + ' kg (' + wDatum(elso.t) + ') helyett most ' +
        kgTxt(utolso.kg) + ' kg, ' + osszNap + ' nap alatt.';
    } else {
      tEl.hidden = true;
    }

    var napja = Math.round((Date.now() - utolso.t) / 86400000);
    $('wNote').textContent = 'Utolsó mérés: ' + (napja <= 0 ? 'ma' : (napja === 1 ? 'tegnap' : napja + ' napja')) +
      '. Összesen ' + list.length + ' mérés. Koppints a grafikonra egy nap értékéért.';
    drawWeightChart(list.slice(-30));
  }

  /* A kivalasztott pont indexe a KIRAJZOLT listaban (max 30), vagy null.
     Erintesre es egerrel is ez all at, a rajzolo ebbol teszi ki az erteket. */
  var wPick = null;
  var wGeo = null;   /* az utolso rajzolas geometriaja, a talalat-kereseshez */

  function wDatum(t) {
    var d = new Date(t);
    return (d.getMonth() + 1) + '.' + d.getDate() + '.';
  }

  /* Olyan tengely-osztast valasztunk, ami leolvashato (0,2 / 0,5 / 1 kg ...),
     nem egy veletlen tizedes a min-max kozott: ettol lesz "pontosabb" a lap. */
  function wLepes(span) {
    var cel = span / 4;
    var l = [0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10];
    for (var i = 0; i < l.length; i++) { if (l[i] >= cel) { return l[i]; } }
    return 20;
  }

  function drawWeightChart(list) {
    var svg = $('weightChart');
    var W = 320, H = 182, L = 38, R = 310, T = 16, B = 138;
    if (!list.length) {
      wGeo = null;
      svg.innerHTML = '<text class="w-empty" x="160" y="80" text-anchor="middle">Nincs még mérés</text>';
      return;
    }
    var kgs = list.map(function (x) { return x.kg; });
    var min = Math.min.apply(null, kgs), max = Math.max.apply(null, kgs);
    var tart = max - min;
    if (tart < 0.4) { var kozep = (max + min) / 2; min = kozep - 0.2; max = kozep + 0.2; tart = 0.4; }
    var lepes = wLepes(tart * 1.25);
    var also = Math.floor((min - tart * 0.12) / lepes) * lepes;
    var felso = Math.ceil((max + tart * 0.12) / lepes) * lepes;
    if (felso - also < lepes) { felso = also + lepes; }
    var db = Math.round((felso - also) / lepes);

    var t0 = list[0].t, t1 = list[list.length - 1].t;
    var span = Math.max(1, t1 - t0);
    var X = function (t) { return list.length === 1 ? (L + R) / 2 : L + (t - t0) / span * (R - L); };
    var Y = function (kg) { return B - (kg - also) / (felso - also) * (B - T); };
    wGeo = { lista: list, X: X, Y: Y };

    var out = '';
    for (var n = 0; n <= db; n++) {
      var ertek = also + n * lepes;
      var y = Y(ertek);
      out += '<line class="w-grid" x1="' + L + '" y1="' + y.toFixed(1) + '" x2="' + R + '" y2="' + y.toFixed(1) + '"/>';
      out += '<text class="w-ax" x="4" y="' + (y + 4).toFixed(1) + '">' + kgTxt(ertek) + '</text>';
    }

    var pts = list.map(function (x) { return X(x.t).toFixed(1) + ',' + Y(x.kg).toFixed(1); });
    if (list.length > 1) {
      out += '<polygon class="w-area" points="' + X(t0).toFixed(1) + ',' + B + ' ' + pts.join(' ') + ' ' + X(t1).toFixed(1) + ',' + B + '"/>';
      out += '<polyline class="w-line" points="' + pts.join(' ') + '"/>';
    }
    list.forEach(function (x, i) {
      out += '<circle class="w-dot' + (i === list.length - 1 ? ' is-last' : '') + '" cx="' + X(x.t).toFixed(1) +
        '" cy="' + Y(x.kg).toFixed(1) + '" r="' + (i === list.length - 1 ? 5 : 3.2) + '"/>';
    });
    out += '<text class="w-ax" x="' + L + '" y="' + (B + 18) + '">' + wDatum(t0) + '</text>';
    if (list.length > 2) {
      var kt = list[Math.floor((list.length - 1) / 2)].t;
      out += '<text class="w-ax" x="' + X(kt).toFixed(1) + '" y="' + (B + 18) + '" text-anchor="middle">' + wDatum(kt) + '</text>';
    }
    if (list.length > 1) {
      out += '<text class="w-ax" x="' + R + '" y="' + (B + 18) + '" text-anchor="end">' + wDatum(t1) + '</text>';
    }
    out += '<text class="w-ax" x="160" y="' + (H - 6) + '" text-anchor="middle">' + list.length + ' mérés, kg</text>';

    /* A kiirt ertek. A dobozt a lap szelein BEFELE toljuk, kulonben levagodik. */
    if (wPick !== null && wPick >= 0 && wPick < list.length) {
      var p = list[wPick], px = X(p.t), py = Y(p.kg);
      var bw = 76, bh = 34;
      var bx = Math.min(W - 4 - bw, Math.max(4, px - bw / 2));
      var by = py - bh - 12;
      if (by < 2) { by = py + 12; }
      out += '<line class="w-pick-line" x1="' + px.toFixed(1) + '" y1="' + T + '" x2="' + px.toFixed(1) + '" y2="' + B + '"/>';
      out += '<circle class="w-pick-dot" cx="' + px.toFixed(1) + '" cy="' + py.toFixed(1) + '" r="6.2"/>';
      out += '<rect class="w-pick-box" x="' + bx.toFixed(1) + '" y="' + by.toFixed(1) + '" width="' + bw + '" height="' + bh + '" rx="9"/>';
      out += '<text class="w-pick-kg" x="' + (bx + bw / 2).toFixed(1) + '" y="' + (by + 15).toFixed(1) + '" text-anchor="middle">' + kgTxt(p.kg) + ' kg</text>';
      out += '<text class="w-pick-nap" x="' + (bx + bw / 2).toFixed(1) + '" y="' + (by + 27).toFixed(1) + '" text-anchor="middle">' + p.key + '</text>';
      svg.setAttribute('aria-label', 'Testsúly alakulása. Kiválasztva: ' + p.key + ', ' + kgTxt(p.kg) + ' kg.');
    } else {
      svg.setAttribute('aria-label', 'Testsúly alakulása');
    }
    svg.innerHTML = out;
  }

  /* Az erintes/eger helyebol a LEGKOZELEBBI merest keressuk ki. A viewBox 320
     szeles, a lap viszont rugalmas, ezert a kattintast at kell szamolni. */
  function wTalalat(e) {
    if (!wGeo || !wGeo.lista.length) { return; }
    var r = $('weightChart').getBoundingClientRect();
    if (!r.width) { return; }
    var x = (e.clientX - r.left) / r.width * 320;
    var best = 0, bd = Infinity;
    wGeo.lista.forEach(function (p, i) {
      var d = Math.abs(wGeo.X(p.t) - x);
      if (d < bd) { bd = d; best = i; }
    });
    if (wPick !== best) { wPick = best; drawWeightChart(wGeo.lista); }
  }

  function wTalalatTorol() {
    if (wPick === null) { return; }
    wPick = null;
    drawWeightChart(wGeo ? wGeo.lista : []);
  }

  function openWeightSheet() {
    var list = weightList();
    var utolso = list.length ? list[list.length - 1].kg : 80;
    var ma = dayKey(0);
    var sorok = list.slice(-5).reverse().map(function (x) {
      return '<div class="w-sor"><span>' + x.key + '</span><b>' + kgTxt(x.kg) + ' kg</b>' +
        '<button class="w-torol" type="button" data-wdel="' + x.key + '">Törlés</button></div>';
    }).join('');
    openSheet(
      '<h3>Súly rögzítése</h3>' +
      '<p class="sheet-sub">Reggel, evés előtt a legösszehasonlíthatóbb. Egy nap egy érték: ha ma már rögzítettél, ez felülírja.</p>' +
      '<div class="field-row">' +
      '<label class="field"><span class="field-lab">Súly (kg)</span>' +
      '<input class="inp" id="wInput" type="number" inputmode="decimal" step="0.1" min="25" max="350" value="' + utolso + '"></label>' +
      '<label class="field"><span class="field-lab">Nap</span>' +
      '<input class="inp" id="wDate" type="date" max="' + ma + '" value="' + ma + '"></label>' +
      '</div>' +
      '<button class="btn3d btn-wide" id="wSave" type="button">Mentés</button>' +
      (sorok ? '<h3 style="margin-top:18px">Legutóbbiak</h3>' + sorok : '')
    );
    $('wSave').addEventListener('click', function () {
      var kg = +$('wInput').value;
      var nap = $('wDate').value || ma;
      if (!(kg >= 25 && kg <= 350)) { toast('25 és 350 kg között fogadom el.'); return; }
      if (nap > ma) { toast('Jövőbeli napra nem tudok súlyt írni.'); return; }
      state.weights[nap] = Math.round(kg * 10) / 10;
      save();
      closeSheet();
      renderWeight();
      toast('Mentve: ' + kgTxt(kg) + ' kg.');
    });
    $('sheetBody').querySelectorAll('[data-wdel]').forEach(function (b) {
      b.addEventListener('click', function () {
        delete state.weights[b.dataset.wdel];
        save();
        closeSheet();
        renderWeight();
        toast('Törölve.');
      });
    });
  }

  /* ---------------- render: Profil ---------------- */
  function renderProfil() {
    var pr = state.profile;
    $('fiokNev').textContent = pr ? pr.nev : 'Nincs fiók';
    $('fiokMail').textContent = pr ? pr.email : '-';
    $('fiokKod').textContent = pr ? (suniNev() + ' a sünid, a kódod ' + pr.kod) : '';
    $('goalKcal').value = state.goals.kcal;
    $('goalP').value = state.goals.p;
    $('goalC').value = state.goals.c;
    $('goalF').value = state.goals.f;
    emlekElonezet();
    fiokKiir();
    $('remEve').checked = !!state.settings.remEve;
    $('remStreak').checked = !!state.settings.remStreak;
    updMacroHint();
  }
  function updMacroHint() {
    var p = +$('goalP').value || 0, c = +$('goalC').value || 0, f = +$('goalF').value || 0;
    var sum = p * 4 + c * 4 + f * 9;
    var k = +$('goalKcal').value || 0;
    var diff = sum - k;
    $('macroHint').textContent = 'A makrók együtt ' + sum + ' kcal. ' +
      (Math.abs(diff) <= 60 ? 'Ez illeszkedik a kalóriacélhoz.'
        : (diff > 0 ? 'Ez ' + diff + ' kcal-val több a kalóriacélodnál.' : 'Ez ' + Math.abs(diff) + ' kcal-val kevesebb a kalóriacélodnál.'));
  }

  /* A beallitasoknal latszik, mit fog mondani, es hogy ez meg csak az appban jelenik
     meg: levelet egyelore nem kuldunk, es ezt nem szepitjuk el. */
  function emlekElonezet() {
    var ul = $('emlekLista'), all = $('emlekAllapot');
    if (!ul || !window.EMLEK) { return; }
    EMLEK.betolt().then(function () {
      var cs = EMLEK.mindenCsoport();
      if (!cs.length) { all.textContent = 'Bogáncs üzenetei most nem elérhetők.'; return; }
      var db = cs.reduce(function (n, c) { return n + c.db; }, 0);
      all.innerHTML = 'Bogáncs ' + db + ' üzenetből válogat, négy hangnemben. ' +
        'Most az alkalmazásban jelennek meg, a Ma lapon. ' +
        '<b>E-mailt még nem küldünk</b>, ahhoz fiók kell.';
      ul.innerHTML = cs.map(function (c) {
        return '<li><span class="em-cim">' + c.cim + '<i>' + c.mikor + '</i></span>' +
          '<span class="em-szoveg">' + c.szoveg + '</span></li>';
      }).join('');
    });
  }

  /* ---------------- shell ---------------- */
  function goScreen(name) {
    document.querySelectorAll('.screen').forEach(function (s) {
      s.hidden = s.id !== 'screen-' + name;
    });
    document.querySelectorAll('.tab').forEach(function (t) {
      t.classList.toggle('is-on', t.dataset.screen === name);
    });
    window.scrollTo(0, 0);
    if (name === 'naplo') { renderFoodList(); chipFadeFrissit(); }
    if (name === 'stat') { renderStat(); }
    if (name === 'celok') { renderCelok(); }
    if (name === 'profil') { renderProfil(); }
  }

  var toastTimer = null;
  function toast(msg) {
    $('toastText').textContent = msg;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { $('toast').hidden = true; }, 2200);
  }

  function renderPiszkozat() {
    var card = $('piszkCard');
    if (!card) { return; }
    var lista = state.drafts || [];
    card.hidden = lista.length === 0;
    if (!lista.length) { $('piszkLista').innerHTML = ''; return; }
    var ossz = 0;
    lista.forEach(function (e) { ossz += e.kcal; });
    $('piszkSub').textContent = lista.length + ' tétel  ·  ' + ossz + ' kcal';
    var csoport = {};
    lista.forEach(function (e) { (csoport[e.meal] = csoport[e.meal] || []).push(e); });
    var html = '';
    MEALS.forEach(function (m) {
      var cs = csoport[m.id];
      if (!cs) { return; }
      var k = 0;
      cs.forEach(function (e) { k += e.kcal; });
      html += '<div class="piszk-grp">' +
        '<div class="piszk-grp-top"><b>' + m.name + '</b><span>' + k + ' kcal</span>' +
        '<button class="chip piszk-log" data-meal="' + m.id + '" type="button">Naplózom</button></div>' +
        '<ul class="piszk-ul">' + cs.map(function (e) {
          return '<li><span>' + e.name + '  ·  ' + e.grams + ' g</span>' +
            '<button class="fl-del" data-eid="' + e.eid + '" type="button" aria-label="Torles"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 4h4M6 7l1 13h10l1-13M10 11v6M14 11v6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></li>';
        }).join('') + '</ul></div>';
    });
    $('piszkLista').innerHTML = html;
    $('piszkLista').querySelectorAll('.piszk-log').forEach(function (b) {
      b.addEventListener('click', function () { piszkNaploz(b.dataset.meal); });
    });
    $('piszkLista').querySelectorAll('[data-eid]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.drafts = state.drafts.filter(function (e) { return e.eid !== b.dataset.eid; });
        save();
        renderPiszkozat();
      });
    });
  }

  function piszkNaploz(mealId) {
    var visz = (state.drafts || []).filter(function (e) { return e.meal === mealId; });
    if (!visz.length) { return; }
    var key = dayKey(0);
    if (!state.days[key]) { state.days[key] = { entries: [] }; }
    var wasEmpty = state.days[key].entries.length === 0;
    visz.forEach(function (e) {
      var uj = {};
      Object.keys(e).forEach(function (k) { uj[k] = e[k]; });
      /* Uj eid kell: a piszkozat tobbszor is naplozhato lenne, es ket azonos eid
         a szerveren ugyanaz a sor volna (on_conflict fiok_id,eid). */
      uj.eid = 'e' + Math.random().toString(36).slice(2, 9);
      state.days[key].entries.push(uj);
    });
    state.drafts = state.drafts.filter(function (e) { return e.meal !== mealId; });
    var xpBase = wasEmpty ? 15 : 5;
    addXp(xpBase);
    var questXp = settleQuests();
    var newBadges = checkBadges();
    save();
    renderAll();
    goScreen('ma');
    var msg = '+' + (xpBase + questXp) + ' XP';
    if (newBadges.length) { msg += '  ·  új jelvény: ' + badgeDef(newBadges[0]).name; }
    toast(msg);
  }

  function renderAll() {
    renderTop();
    renderMa();
    renderPiszkozat();
    if (!$('screen-stat').hidden) { renderStat(); }
    if (!$('screen-celok').hidden) { renderCelok(); }
  }

  function profilMentes(pr) {
    var uj = !state.profile;
    var szerver = pr.szerver || null;
    delete pr.szerver;
    state.profile = pr;

    /* Elso belepes ezen a keszuleken: a telefonon levo proba-naplo helyere a
       FIOK naploja kerul. Ezert nem toltjuk fel a demo-adatot egy valodi fiokba,
       es ezert latszik ugyanaz a naplo a masik keszuleken is. */
    var elsoSzinkron = !(state.sync && state.sync.ota);
    if (szerver && elsoSzinkron && window.FIOK && FIOK.belepve()) {
      state.days = {};
      state.weights = {};
      state.own = [];
      state.ownDeleted = [];
      state.drafts = [];
      state.sync = { napok: {}, alap: {}, suly: 0, sajat: 0, profil: 0, ota: null };
      if (szerver.celok) { state.goals = szerver.celok; }
      if (szerver.beallitasok) { state.settings = szerver.beallitasok; }
      if (typeof szerver.xp === 'number') { state.xp = szerver.xp; }
      if (Array.isArray(szerver.jelvenyek)) { state.badges = szerver.jelvenyek; }
      lenyomat = { napok: {}, suly: '', sajat: '', profil: '' };
      lenyomatokFrissit(false);
      tarol();
      FIOK.szinkron(state, szinkronAtvezet).then(function () { fiokKiir(); });
    } else {
      save();
    }
    refreshSuniSlots();
    renderAll();
    renderProfil();
    fiokKiir();
    toast(uj ? ('Kész, ' + pr.nev + '. Innentől együtt eszünk.') : 'Mentve.');
    /* Friss belepes: a kapu most zarodott be, tehat ez az elso pillanat, amikor
       a koszonto nem takar el semmit. Szerkesztesnel (uj === false) nem fut, mert
       a napi egyszeri szabalyt egy profil-modositas nem irja felul. */
    if (uj) { setTimeout(koszontoMutat, 260); }
  }

  /* ---------------- fiok a Profil kepernyon ---------------- */
  var szinkronAllapot = '';

  function fiokKiir() {
    var all = $('fiokAllapot'), sor = $('fiokSor'), sorKi = $('fiokSorKi');
    if (!all || !window.FIOK) { return; }
    if (!FIOK.belepve()) {
      all.textContent = szinkronAllapot ||
        'Nem vagy belépve, a napló csak ezen a készüléken él. Bogáncs levelet sem tud küldeni.';
      sor.hidden = true;
      if (sorKi) { sorKi.hidden = false; }
      return;
    }
    if (sorKi) { sorKi.hidden = true; }
    var a = FIOK.adat();
    var ota = state.sync && state.sync.ota ? new Date(state.sync.ota) : null;
    var mikor = ota
      ? ota.toLocaleString('hu-HU', { hour: '2-digit', minute: '2-digit', month: 'short', day: 'numeric' })
      : 'még nem';
    all.innerHTML = 'Belépve: <b>' + a.email + '</b>. ' +
      (szinkronAllapot || ('Utolsó szinkron: ' + mikor + '.')) +
      ' A naplód a szerveren is megvan, tehát más készüléken is ez látszik.';
    sor.hidden = false;
  }

  function szinkronNullazas() {
    state.sync = { napok: {}, alap: {}, suly: 0, sajat: 0, profil: 0, ota: null };
    tarol();
  }

  function fiokBekot() {
    if (!window.FIOK) { return; }
    FIOK.figyel(function (allapot) {
      if (allapot === 'kilepve' || allapot === 'lejart') { szinkronNullazas(); }
      if (allapot === 'szinkron-indul') { szinkronAllapot = 'Szinkronizálok...'; }
      else if (allapot === 'kesz') { szinkronAllapot = ''; }
      else if (allapot === 'offline') { szinkronAllapot = 'Most nem érem el a szervert, a napló a telefonon van meg.'; }
      else if (allapot === 'lejart') {
        szinkronAllapot = 'A belépésed már nem él (lejárt, vagy törölték a fiókot). Lépj be újra.';
        toast('Kiléptetett a szerver. A Profil lapon tudsz újra belépni.');
      }
      fiokKiir();
    });
    if ($('fiokSzinkron')) {
      $('fiokSzinkron').addEventListener('click', function () {
        FIOK.szinkron(state, szinkronAtvezet).then(function (r) {
          toast(r.ok ? 'Szinkron kész.' : 'Most nem sikerült, később újra próbálom.');
        });
      });
    }
    if ($('fiokBelep')) {
      $('fiokBelep').addEventListener('click', function () {
        szinkronAllapot = '';
        AUTH.indit({ profil: state.profile, szerkeszt: true, kesz: profilMentes });
      });
    }
    if ($('fiokKilep')) {
      $('fiokKilep').addEventListener('click', function () {
        FIOK.kilep();
        fiokKiir();
        toast('Kiléptél. A napló itt marad a készüléken.');
      });
    }
    /* Indulaskor egy lehuzas: ha a masik keszuleken tortent valami, az itt is latszik. */
    if (FIOK.belepve()) { FIOK.szinkron(state, szinkronAtvezet); }
  }

  /* ---------------- init ---------------- */
  /* A szurosor gorgetheto, ha nem fer ki: jelezzuk is, kulonben az utolso szuro rejtve marad. */
  function chipFadeFrissit() {
    var r = $('chipRow');
    /* Rejtett lapon minden meret 0, tehat ott a kerdes nem eldontheto: ilyenkor ne
       dontsunk. Ezert hivja a goScreen is, nem csak az init. */
    if (!r || !r.clientWidth) { return; }
    var tovabb = r.scrollWidth - r.clientWidth - r.scrollLeft > 4;
    r.classList.toggle('van-tovabb', tovabb);
  }

  /* ---------------- koszonto ----------------
     Napi ELSO megnyitaskor fut le, utana aznap tobbet nem. Egy naplozo appot
     naponta otszor is megnyit az ember: egy koszonto, ami mindig eljatszik, par
     nap alatt bosszantova valik, es onnantol nem elmeny, hanem kesleltetes.
     Ezert napi egyszer, 2,4 masodperc, es barhol koppintva azonnal kihagyhato. */
  var KO_IDO = 2400;

  function koszontoCim() {
    var h = new Date().getHours();
    var nev = (state.profile && state.profile.nev || '').trim().split(/\s+/)[0];
    var ko = h < 5 ? 'Jó éjt' : h < 10 ? 'Jó reggelt' : h < 18 ? 'Szia' : 'Jó estét';
    return nev ? ko + ', ' + nev + '.' : ko + '.';
  }

  /* A biztato mondat nem veletlen: az ELSO illeszkedo allapot nyer, a sorrend
     pedig a fontossag. Egy ures nap biztatast kap, egy futo sorozat elismerest,
     es a tegnapi jo nap kulon emlitest -- kulonben a dicseret mindig ugyanarra
     a dologra vonatkozna, es par nap alatt elveszitene az erteket. */
  function koszontoSor() {
    var sn = AUTH.avatarById(state.profile && state.profile.avatar).nev;
    var s7 = streak();
    var ma = dayTotals(dayKey(0));
    var tegnap = dayTotals(dayKey(-1));
    var h = new Date().getHours();
    var cel = state.goals.kcal;
    if (!Object.keys(state.days).length) {
      return sn + ' vagyok, és mostantól én számolok helyetted.';
    }
    if (ma.count > 0) {
      return 'Ma már ' + ma.count + ' tétel van a naplóban. Jó ütemben vagy.';
    }
    if (s7 >= 7) {
      return s7 + ' napja minden nap beírtad. Ezt már szokásnak hívják.';
    }
    if (s7 >= 2) {
      return s7 + ' napos sorozatban vagy. Ma is tartsd meg.';
    }
    if (tegnap.count > 0 && tegnap.kcal <= cel && tegnap.kcal >= cel * 0.7) {
      return 'Tegnap pont a kereten belül maradtál. Ma is menni fog.';
    }
    if (tegnap.count > 0) {
      return 'Tegnap megvolt a naplózás. Kezdjük a mait is.';
    }
    if (h >= 18) {
      return 'Még nincs késő beírni, amit ma ettél.';
    }
    return 'Üres a mai lap. Az első bejegyzés a legnehezebb.';
  }

  function koszontoHangulat() {
    var s7 = streak();
    if (s7 >= 7) { return 'cheer'; }
    if (!Object.keys(state.days).length) { return 'cheer'; }
    return 'happy';
  }

  /* ---------------- egyszeri ujdonsag-ablak ----------------
     A "mar lattam" jel keszulekenkent all es NEM a szinkronizalt allapotban:
     ket ember ket keszuleken hasznalja, es az egyikuk olvasottsaga nem mondhat
     semmit a masikerol. A verzio-sztring donti el, mi szamit ujnak -- ha kesobb
     ujabb lista jon, eleg ezt atirni, es mindenki egyszer ujra latja. */
  var UJD_KULCS = 'sunaplo.ujdonsag';
  var UJD_VERZIO = '2026-12-20';

  function ujdonsagLatta() {
    try { return localStorage.getItem(UJD_KULCS) === UJD_VERZIO; }
    catch (e) { return true; }   /* ha nem tudjuk megjegyezni, ne nyaggassuk minden inditaskor */
  }

  function ujdonsagMutat() {
    var el = $('ujdonsag');
    if (!el || el.dataset.futott) { return; }
    /* A kapu folott sosem: ott meg nincs fiok, es az ablak eltakarna a belepest. */
    var kapu = $('gate');
    if (kapu && !kapu.hidden && kapu.offsetParent !== null) { return; }
    if (ujdonsagLatta()) { return; }
    el.dataset.futott = '1';
    el.hidden = false;

    var zarva = false;
    function zar() {
      if (zarva) { return; }
      zarva = true;
      /* A jelet a BEZARASKOR irjuk, nem a megnyitaskor: ha az ablak kozben
         valamiert nem jelent meg (osszeomlas, ujratoltes), maradjon esedekes. */
      try { localStorage.setItem(UJD_KULCS, UJD_VERZIO); } catch (e) { /* private mode */ }
      el.hidden = true;
      document.removeEventListener('keydown', esc);
    }
    function esc(ev) { if (ev.key === 'Escape') { zar(); } }

    $('ujdOk').addEventListener('click', zar);
    $('ujdX').addEventListener('click', zar);
    document.addEventListener('keydown', esc);
    /* A hatterre kattintas szandekosan NEM zar: egy egyszer megjeleno lista
       konnyen eltunne egy felrekoppintastol, es nincs honnan visszahozni. */
  }

  function koszontoMutat() {
    var el = $('koszonto');
    if (!el || el.dataset.futott) { return; }
    /* A kapu folott sosem: ott meg nincs fiok, es a koszonto eltakarna a belepest. */
    var kapu = $('gate');
    if (kapu && !kapu.hidden && kapu.offsetParent !== null) { return; }
    var ma = dayKey(0);
    /* Ha ma mar koszontunk, a koszonto nem fut -- az ujdonsag-ablak viszont onalló
       dolog, ezert a lancot itt is tovabb kell vinni, kulonben a nap masodik
       inditasakor sosem jelenne meg. */
    if (state.koszontve === ma) { ujdonsagMutat(); return; }
    state.koszontve = ma;
    save();
    el.dataset.futott = '1';

    setSuniMood($('koSuni'), koszontoHangulat());
    $('koCim').textContent = koszontoCim();
    $('koSor').textContent = koszontoSor();
    el.hidden = false;

    var zarva = false;
    function zar() {
      if (zarva) { return; }
      zarva = true;
      el.classList.add('is-megy');
      setTimeout(function () {
        el.hidden = true;
        el.classList.remove('is-megy');
        ujdonsagMutat();
      }, 360);
      document.removeEventListener('keydown', gomb);
    }
    function gomb() { zar(); }
    el.addEventListener('click', zar);
    document.addEventListener('keydown', gomb);
    setTimeout(zar, KO_IDO);
  }

  function init() {
    load();
    settleQuests();
    checkBadges();
    /* Az elso lenyomat-felvetel NEM jelol valtozast: ami a lemezen volt, az nem
       most tortent, kulonben minden inditas feltoltene az egesz naplot. */
    lenyomatokFrissit(false);
    tarol();

    fillSuniSlots(document);
    renderAll();

    if (!state.profile) {
      AUTH.indit({ kesz: profilMentes });
    } else {
      koszontoMutat();
    }
    fiokBekot();
    fiokKiir();

    document.querySelectorAll('.tab').forEach(function (t) {
      t.addEventListener('click', function () { goScreen(t.dataset.screen); });
    });
    $('goLogBtn').addEventListener('click', function () { goScreen('naplo'); });
    $('scanBtn').addEventListener('click', openScanSheet);
    $('ownBtn').addEventListener('click', function () { openOwnSheet(); });
    $('rcpBtn').addEventListener('click', openReceptSheet);
    $('profBtn').addEventListener('click', openProfSheet);
    $('searchInput').addEventListener('input', renderFoodList);
    if (window.EMLEK) { EMLEK.betolt().then(function () { renderMa(); }); }
    $('chipRow').addEventListener('scroll', chipFadeFrissit);
    window.addEventListener('resize', chipFadeFrissit);
    $('chipRow').querySelectorAll('.chip').forEach(function (c) {
      c.addEventListener('click', function () {
        $('chipRow').querySelectorAll('.chip').forEach(function (x) { x.classList.remove('is-on'); });
        c.classList.add('is-on');
        curFilter = c.dataset.filter;
        renderFoodList();
      });
    });
    $('sheetClose').addEventListener('click', closeSheet);
    $('sheetBack').addEventListener('click', closeSheet);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeSheet(); } });

    ['goalKcal', 'goalP', 'goalC', 'goalF'].forEach(function (id) {
      $(id).addEventListener('input', updMacroHint);
    });
    $('saveGoals').addEventListener('click', function () {
      state.goals = {
        kcal: Math.max(800, +$('goalKcal').value || 2000),
        p: Math.max(0, +$('goalP').value || 0),
        c: Math.max(0, +$('goalC').value || 0),
        f: Math.max(0, +$('goalF').value || 0)
      };
      save(); renderAll(); toast('Célok mentve.');
    });
    $('remEve').addEventListener('change', function () { state.settings.remEve = $('remEve').checked; save(); });
    $('remStreak').addEventListener('change', function () { state.settings.remStreak = $('remStreak').checked; save(); });
    $('wAdd').addEventListener('click', openWeightSheet);
    var wSvg = $('weightChart');
    wSvg.addEventListener('pointerdown', wTalalat);
    wSvg.addEventListener('pointermove', function (e) {
      /* Egerrel hoverre is kovet, ujjal csak huzas kozben: igy a fuggoleges
         gorgetes nem akad meg a grafikonon. */
      if (e.pointerType === 'mouse' || e.buttons) { wTalalat(e); }
    });
    wSvg.addEventListener('pointerleave', function (e) {
      if (e.pointerType === 'mouse') { wTalalatTorol(); }
    });
    $('wEye').addEventListener('click', function () {
      state.settings.wHide = !state.settings.wHide;
      save();
      renderWeight();
    });
    $('fiokEdit').addEventListener('click', function () {
      AUTH.indit({ profil: state.profile, szerkeszt: true, kesz: profilMentes });
    });
    $('resetBtn').addEventListener('click', function () {
      state = defaultState(); seedDemo(); rollQuests(); save();
      renderAll(); renderProfil(); toast('Demó adatok visszaállítva.');
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
