/* ==========================================================================
   Sunaplo - tapertek-ellenorzes (Atwater)
   Az Open Food Facts adatait emberek toltik fel, es egy elgepelt tizedesjegy
   ugyanugy 200-at ad, mint egy helyes ertek. Ez a reteg nem javit semmit, csak
   megmondja, hogy a negy szam (kcal, feherje, szenhidrat, zsir) osszefer-e.
   ========================================================================== */
window.ELLENORZES = (function () {
  'use strict';

  /* Atwater-egyutthatok, kcal/g. Az alkoholnak nincs mezoje egyik tablankban
     sem -- ebbol kovetkezik az alabbi aszimmetria. A ROSTNAK van (USDA), es ez
     nem reszletkerdes: a rost a szenhidraton BELUL all, de nem 4, hanem kb. 2
     kcal/g. Rost-korrekcio nelkul a detektor 23 USDA-sort jelzett, es mind a
     negy elso talalat FUSZER volt (babérlevel, fahej, majoranna, fekete bors),
     vagyis hibatlan adat -- a korrekcioval 2 marad, es az a ketto valoban hibas.
     Merve 2026-12-20, 6871 soron. */
  var KCAL_P = 4, KCAL_C = 4, KCAL_F = 9, KCAL_ROST = 2;

  /* Ket iranyban MAS a bizonyito ereje egy elteresnek, es ezt nem szabad egy
     kuszobbe osszevonni:

     - Ha a makrokbol SZAMOLT ertek TOBB, mint a feltuntetett kaloria, az adat
       biztosan rossz: harom tapanyag nem fer bele kevesebb energiaba, mint
       amennyit onmaguk adnak. Ezt jelezzuk.

     - Ha KEVESEBB, az lehet hiba, de lehet valodi is: az alkohol 7 kcal/g, es
       egyik tablankban sincs kulon mezoje. Egy vilagos sor 3,6 g szenhidrattal
       43 kcal-t ad, ebbol a makrok csak 14-et magyaraznak, es az adat HELYES.
       Ugyanigy a rost es a cukoralkoholok. Ezt tehat nem nevezzuk hibanak.

     Vagyis a detektor szandekosan FELOLDALAS. Egy ketoldalas kuszob minden
     alkoholos italt megjelolne, es harom nap alatt leszoknank a jelzesrol. */
  var TUL_ARANY = 1.25;   /* 25 szazalek + */
  var TUL_ABSZ = 12;      /* kis szamoknal az arany onmagaban tul erzekeny */

  function szamol(f) {
    if (!f) { return null; }
    var kcal = +f.kcal || 0;
    var p = +f.p || 0, c = +f.c || 0, zs = +f.f || 0;
    var rost = Math.max(0, Math.min(+f.rost || 0, c));
    var sz = KCAL_P * p + KCAL_C * (c - rost) + KCAL_ROST * rost + KCAL_F * zs;
    return { megadott: kcal, szamolt: Math.round(sz * 10) / 10, p: p, c: c, f: zs, rost: rost };
  }

  /* -> null, ha nincs kifogas; kulonben { ok:false, miert, szamolt, megadott } */
  function ellenoriz(f) {
    var r = szamol(f);
    if (!r) { return null; }
    /* Nulla kaloria mellett barmilyen makro ellentmondas, de a 0 kcal-s tetelek
       (kavé, cukormentes udito) jellemzoen 0-0-0 makroval allnak: azok rendben. */
    if (r.megadott <= 0) {
      return r.szamolt > TUL_ABSZ
        ? { ok: false, miert: 'nulla-kaloria', szamolt: r.szamolt, megadott: r.megadott }
        : null;
    }
    /* A USDA-ban a szenhidrat "kulonbsegbol" szamolt mezo, ezert husoknal
       rendszeresen -0,5 g korul all. Az nem adathiba, hanem kerekites: csak az
       erdemben negativ erteket jelezzuk. Merve: 10 ilyen sor, mind -0,06 es
       -0,47 kozott. */
    if (r.p < -1 || r.c < -1 || r.f < -1) {
      return { ok: false, miert: 'negativ', szamolt: r.szamolt, megadott: r.megadott };
    }
    /* 100 g-ban nem fer el 100 g-nal tobb tapanyag. */
    if (r.p + r.c + r.f > 100.5) {
      return { ok: false, miert: 'tomeg', szamolt: r.szamolt, megadott: r.megadott };
    }
    if (r.szamolt > r.megadott * TUL_ARANY + TUL_ABSZ) {
      return { ok: false, miert: 'tobb-mint-a-kaloria', szamolt: r.szamolt, megadott: r.megadott };
    }
    return null;
  }

  function uzenet(e) {
    if (!e) { return ''; }
    if (e.miert === 'tomeg') { return 'Ebben a tételben 100 grammra több mint 100 g tápanyag van megadva.'; }
    if (e.miert === 'negativ') { return 'Negatív tápérték szerepel benne.'; }
    if (e.miert === 'nulla-kaloria') { return 'Nulla kalória van megadva, de a makrókból ' + e.szamolt + ' kcal jönne ki.'; }
    return 'A makrókból ' + e.szamolt + ' kcal jön ki, a terméken ' + e.megadott + ' áll. Valamelyik szám hibás.';
  }

  return { ellenoriz: ellenoriz, uzenet: uzenet, szamol: szamol };
})();
