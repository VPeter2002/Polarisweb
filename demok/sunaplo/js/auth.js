/* ==========================================================================
   Sunaplo - registration gate + hedgehog avatars (prototype)

   The invite code is checked HERE, in the browser. That is enough for a
   demo that only has to keep strangers from filling the screen with their
   own data, and it is NOT security: anyone can read this file. A real
   closed circle needs the code in a server-side table (Supabase), the way
   the naptar app does it. The UI says this out loud on the first screen.
   ========================================================================== */
(function () {
  'use strict';

  var KODOK = ['SUNI26', 'BOGANCS', 'TUSKE1'];

  /* Six hedgehogs: colour variants, two of them with an accessory.
     The colours come from CSS custom properties (.av-<id> in style.css),
     so one SVG template serves all of them. */
  var AVATARS = [
    { id: 'bogancs', nev: 'Bogáncs', sub: 'a klasszikus, levéllel' },
    { id: 'mogyoro', nev: 'Mogyoró', sub: 'vörösesbarna' },
    { id: 'dio', nev: 'Dió', sub: 'sötét tüskék' },
    { id: 'szeder', nev: 'Szeder', sub: 'szürkéslila' },
    { id: 'fahej', nev: 'Fahéj', sub: 'meleg fahéjszín' },
    { id: 'ho', nev: 'Hó', sub: 'téli, sállal' }
  ];

  function norm(s) {
    return (s || '').toString().toUpperCase().replace(/[^A-Z0-9]/g, '');
  }
  function kodOk(s) { return KODOK.indexOf(norm(s)) !== -1; }
  function emailOk(s) {
    var v = (s || '').trim();
    return v.length <= 120 && /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(v);
  }
  function avatarById(id) {
    for (var i = 0; i < AVATARS.length; i++) { if (AVATARS[i].id === id) { return AVATARS[i]; } }
    return AVATARS[0];
  }

  /* One SVG factory for the whole app: mood class + avatar class. */
  function suniSvg(mood, avatarId) {
    var tpl = document.getElementById('tpl-suni');
    var node = tpl.content.firstElementChild.cloneNode(true);
    node.classList.add('is-' + (mood || 'happy'));
    node.classList.add('av-' + (avatarId || 'bogancs'));
    return node;
  }

  /* ---------------- gate ---------------- */
  var kesz = null;
  var valasztott = 'bogancs';

  function el(id) { return document.getElementById(id); }

  function hiba(txt) {
    var e = el('gateErr');
    e.textContent = txt || '';
    e.hidden = !txt;
  }

  function lepes(n) {
    [1, 2, 3, 4].forEach(function (i) { el('gateStep' + i).hidden = (i !== n); });
    el('gateDots').innerHTML = [1, 2, 3, 4].map(function (i) {
      return '<span class="gate-dot' + (i === n ? ' is-on' : '') + '"></span>';
    }).join('');
    hiba('');
    window.scrollTo(0, 0);
  }

  function kodBeker() {
    var boxok = el('gateKod').querySelectorAll('input');
    boxok.forEach(function (b, i) {
      b.addEventListener('input', function () {
        b.value = b.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 1);
        if (b.value && boxok[i + 1]) { boxok[i + 1].focus(); }
      });
      b.addEventListener('keydown', function (ev) {
        if (ev.key === 'Backspace' && !b.value && boxok[i - 1]) { boxok[i - 1].focus(); }
      });
      b.addEventListener('paste', function (ev) {
        var t = norm((ev.clipboardData || window.clipboardData).getData('text')).slice(0, 6);
        if (!t) { return; }
        ev.preventDefault();
        boxok.forEach(function (x, j) { x.value = t[j] || ''; });
        boxok[Math.min(t.length, 5)].focus();
      });
    });
  }

  /* Ugyanaz a hat doboz, de szamjegyekre: a telefon igy ajanlja fel az SMS/level
     kodot is (autocomplete="one-time-code" az elso mezon). */
  function mailKodBeker() {
    var boxok = el('gateMailKod').querySelectorAll('input');
    boxok.forEach(function (b, i) {
      b.addEventListener('input', function () {
        b.value = b.value.replace(/\D/g, '').slice(0, 1);
        if (b.value && boxok[i + 1]) { boxok[i + 1].focus(); }
      });
      b.addEventListener('keydown', function (ev) {
        if (ev.key === 'Backspace' && !b.value && boxok[i - 1]) { boxok[i - 1].focus(); }
      });
      b.addEventListener('paste', function (ev) {
        var t = String((ev.clipboardData || window.clipboardData).getData('text')).replace(/\D/g, '').slice(0, 6);
        if (!t) { return; }
        ev.preventDefault();
        boxok.forEach(function (x, j) { x.value = t[j] || ''; });
        boxok[Math.min(t.length, 5)].focus();
      });
    });
  }

  function mailKodErtek() {
    var out = '';
    el('gateMailKod').querySelectorAll('input').forEach(function (b) { out += b.value; });
    return out;
  }

  function mailKodTorol() {
    el('gateMailKod').querySelectorAll('input').forEach(function (b) { b.value = ''; });
  }

  function kodErtek() {
    var out = '';
    el('gateKod').querySelectorAll('input').forEach(function (b) { out += b.value; });
    return out;
  }

  function avatarRacs() {
    var box = el('gateAvatars');
    box.innerHTML = '';
    AVATARS.forEach(function (a) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'av-card' + (a.id === valasztott ? ' is-on' : '');
      b.dataset.av = a.id;
      b.setAttribute('aria-pressed', a.id === valasztott ? 'true' : 'false');
      var slot = document.createElement('span');
      slot.className = 'av-pic';
      slot.appendChild(suniSvg('happy', a.id));
      b.appendChild(slot);
      var nev = document.createElement('span');
      nev.className = 'av-nev';
      nev.textContent = a.nev;
      b.appendChild(nev);
      var sub = document.createElement('span');
      sub.className = 'av-sub';
      sub.textContent = a.sub;
      b.appendChild(sub);
      b.addEventListener('click', function () {
        valasztott = a.id;
        box.querySelectorAll('.av-card').forEach(function (x) {
          var on = x.dataset.av === valasztott;
          x.classList.toggle('is-on', on);
          x.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        el('gateAvNev').textContent = a.nev;
      });
      box.appendChild(b);
    });
    el('gateAvNev').textContent = avatarById(valasztott).nev;
  }

  /* The listeners are attached once. A second indit() call (profile edit)
     only re-opens the gate; wiring them again would fire every handler twice. */
  var bekotve = false;

  /* opts: { profil: <meglevo vagy null>, szerkeszt: bool, kesz: function(profil) } */
  function indit(opts) {
    kesz = opts.kesz;
    var pr = opts.profil || null;
    valasztott = (pr && pr.avatar) || 'bogancs';
    el('gate').hidden = false;
    document.body.classList.add('gate-open');
    avatarRacs();

    if (opts.szerkeszt && pr) {
      el('gateNev').value = pr.nev || '';
      el('gateMail').value = pr.email || '';
      (pr.kod || '').split('').forEach(function (ch, i) {
        var b = el('gateKod').querySelectorAll('input')[i];
        if (b) { b.value = ch; }
      });
      el('gateAvBack').hidden = true;
      lepes(2);
    } else {
      el('gateAvBack').hidden = false;
      lepes(1);
    }

    if (bekotve) { return; }
    bekotve = true;
    kodBeker();
    mailKodBeker();

    el('gateKodGo').addEventListener('click', function () {
      var k = kodErtek();
      if (k.length < 6) { hiba('Hat karakter kell, ennyi van: ' + k.length + '.'); return; }
      if (!kodOk(k)) { hiba('Ezt a kódot nem ismerem. Attól kérd, aki meghívott.'); return; }
      lepes(2);
    });
    el('gateAvGo').addEventListener('click', function () { lepes(3); });
    el('gateAvBack').addEventListener('click', function () { lepes(1); });
    el('gateAdatBack').addEventListener('click', function () { lepes(2); });

    el('gateGo').addEventListener('click', function () {
      var nev = (el('gateNev').value || '').trim();
      var mail = (el('gateMail').value || '').trim();
      if (!kodOk(kodErtek())) { hiba('A kód közben elveszett. Kezdd elölről.'); lepes(1); return; }
      if (nev.length < 2) { hiba('Írd be a neved, elég a keresztnév is.'); el('gateNev').focus(); return; }
      if (!emailOk(mail)) { hiba('Ez az e-mail cím nem jó. Példa: nev@valami.hu'); el('gateMail').focus(); return; }
      kodKuldes(nev, mail);
    });

    el('gateMailBack').addEventListener('click', function () { lepes(3); });
    el('gateMailUjra').addEventListener('click', function () {
      kodKuldes((el('gateNev').value || '').trim(), (el('gateMail').value || '').trim());
    });

    el('gateMailGo').addEventListener('click', function () {
      var kod = mailKodErtek();
      var mail = (el('gateMail').value || '').trim();
      if (kod.length < 6) { hiba('Hat számjegy kell, ennyi van: ' + kod.length + '.'); return; }
      var gomb = el('gateMailGo');
      gomb.disabled = true;
      gomb.textContent = 'Nézem...';
      window.FIOK.belep(mail, kod).then(function (r) {
        gomb.disabled = false;
        gomb.textContent = 'Belépek';
        if (!r.ok) { hiba(r.uzenet); mailKodTorol(); return; }
        el('gate').hidden = true;
        document.body.classList.remove('gate-open');
        kesz({
          nev: (r.fiok && r.fiok.nev) || (el('gateNev').value || '').trim(),
          email: (r.fiok && r.fiok.email) || mail,
          avatar: (r.fiok && r.fiok.avatar) || valasztott,
          kod: norm(kodErtek()),
          regAt: Date.now(),
          szerver: r.fiok || null
        });
      });
    });
  }

  /* A kodot a szerver kuldi e-mailben. Ha a szerver nem elerheto, NEM engedjuk
     tovabb a felhasznalot egy latszolagos fiokba: inkabb megmondjuk, mi a baj. */
  function kodKuldes(nev, mail) {
    var gomb = el('gateGo');
    gomb.disabled = true;
    gomb.textContent = 'Küldöm...';
    window.FIOK.kodKer(mail, nev, norm(kodErtek())).then(function (r) {
      gomb.disabled = false;
      gomb.textContent = 'Kérek egy kódot';
      if (!r.ok) { hiba(r.uzenet); return; }
      el('gateMailKi').textContent = mail;
      mailKodTorol();
      lepes(4);
      var elso = el('gateMailKod').querySelector('input');
      if (elso) { elso.focus(); }
    });
  }

  window.AUTH = {
    AVATARS: AVATARS,
    KODOK: KODOK,
    kodOk: kodOk,
    emailOk: emailOk,
    avatarById: avatarById,
    suniSvg: suniSvg,
    indit: indit
  };
})();
