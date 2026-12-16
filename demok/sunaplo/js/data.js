/* ==========================================================================
   Sunaplo - demo data layer
   Every nutrition value here is PROTOTYPE data, rounded from common tables.
   The production build replaces this file with the Open Food Facts (barcode)
   + USDA FoodData Central (ingredients) import. Do not quote these numbers
   as measured facts.
   ========================================================================== */

/* Values are per 100 g unless the food has `serving`.
   serving = { label, g } -> the default portion offered in the sheet. */
const FOODS = [
  // --- magyar fogasok ---
  {id:'f01', name:'Rakott krumpli',        kcal:160, p:7,   c:14,  f:8,   serving:{label:'1 adag', g:300}, tags:['fogas']},
  {id:'f02', name:'Lecsó',                 kcal:70,  p:2,   c:6,   f:4,   serving:{label:'1 adag', g:350}, tags:['fogas']},
  {id:'f03', name:'Gulyásleves',           kcal:65,  p:5,   c:5,   f:3,   serving:{label:'1 tányér', g:400}, tags:['fogas']},
  {id:'f04', name:'Sertéspörkölt',         kcal:180, p:16,  c:3,   f:11,  serving:{label:'1 adag', g:250}, tags:['fogas']},
  {id:'f05', name:'Csirkepaprikás',        kcal:170, p:14,  c:4,   f:11,  serving:{label:'1 adag', g:250}, tags:['fogas']},
  {id:'f06', name:'Nokedli',               kcal:160, p:5,   c:30,  f:2,   serving:{label:'1 adag', g:150}, tags:['fogas']},
  {id:'f07', name:'Rántott csirkemell',    kcal:240, p:20,  c:14,  f:12,  serving:{label:'1 szelet', g:150}, tags:['fogas']},
  {id:'f08', name:'Bableves',              kcal:90,  p:5,   c:12,  f:2,   serving:{label:'1 tányér', g:400}, tags:['fogas']},
  {id:'f09', name:'Káposztás tészta',      kcal:210, p:5,   c:30,  f:8,   serving:{label:'1 adag', g:250}, tags:['fogas']},
  {id:'f10', name:'Lángos, sajtos tejfölös', kcal:320, p:7, c:40,  f:15,  serving:{label:'1 db', g:180}, tags:['fogas']},
  {id:'f11', name:'Lekváros palacsinta',   kcal:230, p:5,   c:36,  f:7,   serving:{label:'1 db', g:70}, tags:['edes']},
  {id:'f12', name:'Bolognai spagetti',     kcal:140, p:7,   c:18,  f:4,   serving:{label:'1 adag', g:350}, tags:['fogas']},

  // --- alapanyag ---
  {id:'f20', name:'Csirkemell, sült natúr', kcal:165, p:31, c:0,   f:3.6, serving:{label:'1 szelet', g:120}, tags:['alap']},
  {id:'f21', name:'Főtt rizs',             kcal:130, p:2.7, c:28,  f:0.3, serving:{label:'1 adag', g:150}, tags:['alap']},
  {id:'f22', name:'Főtt burgonya',         kcal:86,  p:2,   c:20,  f:0.1, serving:{label:'1 adag', g:200}, tags:['alap']},
  {id:'f23', name:'Főtt tojás',            kcal:155, p:13,  c:1.1, f:11,  serving:{label:'1 db', g:55}, tags:['alap']},
  {id:'f24', name:'Darált sertéshús',      kcal:260, p:17,  c:0,   f:21,  tags:['alap']},
  {id:'f25', name:'Olívaolaj',             kcal:884, p:0,   c:0,   f:100, serving:{label:'1 evőkanál', g:12}, tags:['alap']},
  {id:'f26', name:'Vaj',                   kcal:740, p:0.7, c:0.6, f:82,  serving:{label:'1 kanál', g:10}, tags:['alap']},
  {id:'f27', name:'Paradicsom',            kcal:18,  p:0.9, c:3.9, f:0.2, serving:{label:'1 db', g:120}, tags:['alap']},
  {id:'f28', name:'Alma',                  kcal:52,  p:0.3, c:14,  f:0.2, serving:{label:'1 db', g:180}, tags:['alap']},
  {id:'f29', name:'Banán',                 kcal:89,  p:1.1, c:23,  f:0.3, serving:{label:'1 db', g:120}, tags:['alap']},
  {id:'f30', name:'Mandula',               kcal:579, p:21,  c:22,  f:50,  serving:{label:'1 marék', g:30}, tags:['alap']},

  // --- bolti, vonalkodos (DEMO kodok) ---
  {id:'f40', name:'Túró Rudi',             brand:'demó márka', kcal:330, p:9,  c:38, f:16, serving:{label:'1 db', g:30}, code:'DEMO-5901', tags:['bolti']},
  {id:'f41', name:'Trappista sajt',        brand:'demó márka', kcal:350, p:25, c:2,  f:27, serving:{label:'1 szelet', g:25}, code:'DEMO-5902', tags:['bolti']},
  {id:'f42', name:'Tej 2,8%',              brand:'demó márka', kcal:60,  p:3.3,c:4.7,f:2.8, serving:{label:'1 pohár', g:250}, code:'DEMO-5903', tags:['bolti']},
  {id:'f43', name:'Natúr joghurt',         brand:'demó márka', kcal:60,  p:4,  c:5,  f:3,  serving:{label:'1 pohár', g:150}, code:'DEMO-5904', tags:['bolti']},
  {id:'f44', name:'Teljes kiőrlésű kenyér',brand:'demó márka', kcal:250, p:9,  c:44, f:3,  serving:{label:'1 szelet', g:40}, code:'DEMO-5905', tags:['bolti']},
  {id:'f45', name:'Zsemle',                brand:'demó márka', kcal:280, p:9,  c:55, f:2,  serving:{label:'1 db', g:50}, code:'DEMO-5906', tags:['bolti']},
  {id:'f46', name:'Virsli',                brand:'demó márka', kcal:290, p:11, c:2,  f:26, serving:{label:'1 pár', g:100}, code:'DEMO-5907', tags:['bolti']},
  {id:'f47', name:'Gépsonka',              brand:'demó márka', kcal:145, p:20, c:1,  f:7,  serving:{label:'2 szelet', g:40}, code:'DEMO-5908', tags:['bolti']},
  {id:'f48', name:'Müzli, gyümölcsös',     brand:'demó márka', kcal:380, p:9,  c:60, f:10, serving:{label:'1 adag', g:50}, code:'DEMO-5909', tags:['bolti']},
  {id:'f49', name:'Fehérjeszelet',         brand:'demó márka', kcal:350, p:30, c:30, f:11, serving:{label:'1 db', g:60}, code:'DEMO-5910', tags:['bolti']},
  {id:'f50', name:'Kakaós csiga',          brand:'demó márka', kcal:390, p:7,  c:50, f:18, serving:{label:'1 db', g:90}, code:'DEMO-5911', tags:['bolti']},
  {id:'f51', name:'Kóla, cukormentes',     brand:'demó márka', kcal:0.3, p:0,  c:0,  f:0,  serving:{label:'1 doboz', g:330}, code:'DEMO-5912', tags:['bolti']},

  // --- ital ---
  {id:'f60', name:'Fekete kávé',           kcal:2,   p:0.1, c:0,   f:0,   serving:{label:'1 csésze', g:150}, tags:['ital']},
  {id:'f61', name:'Világos sör',           kcal:43,  p:0.5, c:3.6, f:0,   serving:{label:'1 korsó', g:500}, tags:['ital']},
  {id:'f62', name:'Narancslé',             kcal:45,  p:0.7, c:10,  f:0.2, serving:{label:'1 pohár', g:250}, tags:['ital']}
];

const MEALS = [
  {id:'reggeli', name:'Reggeli',  icon:'M12 5a6 6 0 016 6H6a6 6 0 016-6zM2 13h20v2H2zM4.9 5.3l1.4-1.4 1.9 1.9-1.4 1.4zM15.8 5.8l1.9-1.9 1.4 1.4-1.9 1.9zM11 1h2v3h-2z'},
  {id:'tizorai', name:'Tízórai',  icon:'M12 7c3 0 5.2 2.6 5.2 5.9S14.8 21 12 21s-5.2-4.8-5.2-8.1S9 7 12 7zM12.6 6.2c0-2.1 1.6-3.7 3.7-3.7 0 2.1-1.6 3.7-3.7 3.7z'},
  {id:'ebed',    name:'Ebéd',     icon:'M6 2h1.6v6H9V2h1.6v6.1c0 1.4-.8 2.5-2 3V22H7.2V11.1c-1.2-.5-2-1.6-2-3V2zM16.4 2c2 1.6 3 4.1 3 7.1 0 2.4-.8 3.9-2 4.6V22h-1.6V2z'},
  {id:'uzsonna', name:'Uzsonna',  icon:'M12 3l9 4.2V9H3V7.2zM3 11h18v2.2H3zM3 15.4h18c0 2.2-1.3 3.6-3.4 3.6H6.4C4.3 19 3 17.6 3 15.4z'},
  {id:'vacsora', name:'Vacsora',  icon:'M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17zm0 3.2a5.3 5.3 0 110 10.6 5.3 5.3 0 010-10.6z'}
];

/* Contextual lines for Bogancs. Each rule gets tested in order; the first
   match wins. mood maps to the SVG face variant. */
const SUNI_LINES = [
  {when:'noLogToday_evening', mood:'sleep', text:[
    'Este van, és még semmit nem írtál be. Nem kritika, csak egy puha bökés a tüskémmel.',
    'A nap mindjárt vége, a naplód üres. Egy sor is sor.'
  ]},
  {when:'noLogToday', mood:'happy', text:[
    'Üres a mai nap. Kezdd a reggelivel, az a legkönnyebb.',
    'Még nincs semmi a mai lapon. Az első bejegyzés a legnehezebb, a többi megy magától.'
  ]},
  {when:'streakRisk', mood:'sad', text:[
    'A sorozatod ma lejár, ha nem írsz be semmit. Kár lenne érte.',
    'Napok óta tartod. Ma még nincs bejegyzés, és ettől ideges leszek.'
  ]},
  {when:'overGoal', mood:'happy', text:[
    'Túlléptük a célt. Ettől még naplóztál, és pont ez volt a dolgod.',
    'Fölötte vagy a keretnek. Holnap új nap, ma viszont pontos voltál.'
  ]},
  {when:'nearGoal', mood:'cheer', text:[
    'Ez pont jó. A cél közelében vagy, és nem éhezted ki magad.',
    'Szép nap. A keret majdnem tele, és minden étkezés benne van.'
  ]},
  {when:'lowProtein', mood:'happy', text:[
    'A fehérje elmarad a céltól. Egy tojás vagy egy adag túró behozza.',
    'Kalóriában rendben vagy, fehérjében nem. Ez a leggyakoribb csúszás.'
  ]},
  {when:'streak7', mood:'cheer', text:[
    'Hét nap egymás után. Ezt már szokásnak hívják, nem lelkesedésnek.',
    'Egy hete minden nap beírtad. Büszke vagyok, és én egy süni vagyok.'
  ]},
  {when:'default', mood:'happy', text:[
    'Jól haladsz. Csak írd be, amit megettél, a többit elintézem.',
    'Itt vagyok. Te eszel, én számolok.',
    'A mai nap alakul. Semmi drámát nem látok.'
  ]}
];

/* Badges. `ico` is an SVG path on a 24x24 grid. */
const BADGES = [
  {id:'b1', name:'Első falat',    sub:'Az első bejegyzés',        ico:'M12 2l2 7h7l-5.5 4.2L17.5 21 12 16.8 6.5 21l2-7.8L3 9h7z'},
  {id:'b2', name:'Három nap',     sub:'3 napos sorozat',          ico:'M4 13h4v8H4zM10 8h4v13h-4zM16 3h4v18h-4z'},
  {id:'b3', name:'Egy hét',       sub:'7 napos sorozat',          ico:'M12 2a10 10 0 100 20 10 10 0 000-20zm1 5v5l4 2-.8 1.7L11 13V7z'},
  {id:'b4', name:'Vonalkódász',   sub:'10 szkennelt termék',      ico:'M3 5h2v14H3zM7 5h1v14H7zM10 5h2v14h-2zM14 5h1v14h-1zM17 5h4v14h-4z'},
  {id:'b5', name:'Saját szakács', sub:'5 saját étel felvéve',     ico:'M12 3c2 0 3.6 1.1 4.2 2.6 2 .1 3.4 1.7 3.4 3.6 0 1.6-1 3-2.4 3.5V15H6.8v-2.3C5.4 12.2 4.4 10.8 4.4 9.2c0-1.9 1.4-3.5 3.4-3.6C8.4 4.1 10 3 12 3zM6.8 17h10.4v3H6.8z'},
  {id:'b6', name:'Pontos hét',    sub:'5 célon belüli nap',       ico:'M12 2l9 5v6c0 5-3.8 8.3-9 9-5.2-.7-9-4-9-9V7zm-1 13l6-6-1.4-1.4L11 12.2 8.9 10 7.5 11.4z'},
  {id:'b7', name:'Korán kelő',    sub:'10 naplózott reggeli',     ico:'M12 5a5 5 0 015 5H7a5 5 0 015-5zM2 12h20v2H2zm2-6.6l1.4-1.4 2 2L6 7.4zM16.6 6l2-2L20 5.4l-2 2zM11 1h2v3h-2z'},
  {id:'b8', name:'Harminc nap',   sub:'30 napos sorozat',         ico:'M12 1l3 6 6 .9-4.4 4.2 1 6-5.6-3-5.6 3 1-6L3 7.9 9 7z'},
  {id:'b9', name:'Fehérjebajnok', sub:'7 nap a fehérjecélon',     ico:'M6 7h3v10H6zm9 0h3v10h-3zM9 11h6v2H9zM3 9h2v6H3zm16 0h2v6h-2z'}
];

/* Daily quests. `kind` is read by the engine in app.js. */
const QUEST_POOL = [
  {id:'q1', name:'Naplózz reggelit',            kind:'mealLogged', arg:'reggeli', target:1, xp:20},
  {id:'q2', name:'Három étkezés a mai napon',   kind:'mealCount',  target:3, xp:30},
  {id:'q3', name:'Maradj a kalóriacélon belül', kind:'withinGoal', target:1, xp:40},
  {id:'q4', name:'Érd el a fehérjecél 80%-át',  kind:'proteinPct', target:80, xp:30},
  {id:'q5', name:'Naplózz öt tételt',           kind:'itemCount',  target:5, xp:25}
];

const LEVELS = [
  {n:1,  name:'Kezdő süni',    xp:0},
  {n:2,  name:'Tüskés újonc',  xp:100},
  {n:3,  name:'Szorgos süni',  xp:260},
  {n:4,  name:'Avargyűjtő',    xp:480},
  {n:5,  name:'Kitartó süni',  xp:780},
  {n:6,  name:'Makkőrző',      xp:1180},
  {n:7,  name:'Erdőjáró',      xp:1700},
  {n:8,  name:'Bölcs tüske',   xp:2400},
  {n:9,  name:'Sünmester',     xp:3300},
  {n:10, name:'Legenda',       xp:4500}
];
