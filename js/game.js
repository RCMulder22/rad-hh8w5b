/* Spellogica zonder schermcode: data inlezen, raden samenstellen, beurten,
   scores en ranglijst. Alles wat met het scherm te maken heeft staat in app.js. */
(function () {
  'use strict';
  var APP = window.APP = window.APP || {};

  /* ---------- Data inlezen ---------- */

  // Leest of een knop bij een item hoort. Geeft terug:
  //   null             de knop verschijnt niet
  //   true             de knop verschijnt; de hoogte komt uit de instellingen
  //   { fixed: n }     eigen vaste waarde voor dit item
  //   { percent: x }   eigen percentage voor dit item
  function parseOption(value, warn) {
    if (value === undefined || value === null || value === false) { return null; }
    if (value === true) { return true; }
    if (typeof value === 'number' && isFinite(value) && value >= 0) { return { fixed: Math.round(value) }; }
    if (typeof value === 'string') {
      var text = value.trim();
      var percent = /^(\d+(?:[.,]\d+)?)\s*%$/.exec(text);
      if (percent) { return { percent: parseFloat(percent[1].replace(',', '.')) }; }
      var number = Number(text.replace(',', '.'));
      if (text !== '' && isFinite(number) && number >= 0) { return { fixed: Math.round(number) }; }
    }
    warn('heeft een onleesbare bonus of aftrek: ' + JSON.stringify(value));
    return null;
  }

  function validPoints(value) {
    if (value === undefined || value === null || value === '') { return null; }
    var number = Number(value);
    return isFinite(number) && number >= 0 ? Math.round(number) : null;
  }

  // Waar je een item doet. Alles zonder `place` is voor de trampoline. De
  // andere plekken doen alleen mee als ze bij het instellen zijn aangevinkt.
  var EXTRA_PLACES = ['floor', 'freerun'];

  function loadData(raw) {
    var warnings = [];
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.categories)) {
      return { ok: false, warnings: ['GAME_DATA ontbreekt of heeft geen categories'] };
    }
    var defaultPoints = validPoints(raw.points);
    var known = {};
    var categories = [];
    raw.categories.forEach(function (c) {
      if (!c || c.id === undefined || known[c.id]) { warnings.push('Level overgeslagen: ' + JSON.stringify(c)); return; }
      var category = {
        id: String(c.id),
        name: String(c.name || c.id),
        color: typeof c.color === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c.color.trim()) ? c.color.trim() : null
      };
      if (c.color && !category.color) { warnings.push('Level ' + category.name + ' heeft een onleesbare kleur: ' + c.color); }
      known[category.id] = category;
      categories.push(category);
    });

    function convert(list, kind, prefix) {
      var out = [];
      (Array.isArray(list) ? list : []).forEach(function (r, i) {
        var where = kind + ' ' + (i + 1) + ' (' + (r && r.name ? r.name : 'zonder naam') + ')';
        function warn(message) { warnings.push(where + ' ' + message); }
        if (!r || !r.name) { warn('heeft geen naam en is overgeslagen'); return; }
        var category = known[r.category];
        if (!category) { warn('heeft een onbekend level "' + r.category + '" en is overgeslagen'); return; }
        // Eigen punten gaan voor; anders de algemene punten.
        var points = r.points === undefined || r.points === null ? defaultPoints : validPoints(r.points);
        if (points === null) { warn('heeft geen geldige punten en is overgeslagen'); return; }
        var place = r.place === undefined || r.place === null ? 'trampoline' : String(r.place).toLowerCase();
        if (place !== 'trampoline' && EXTRA_PLACES.indexOf(place) === -1) { warn('heeft een onbekende place "' + r.place + '" en is overgeslagen'); return; }
        // NDB en DB bestaan alleen op de trampoline.
        var bounce = null;
        if (place === 'trampoline') {
          bounce = r.bounce === undefined || r.bounce === null ? 'ndb' : String(r.bounce).toLowerCase();
          if (bounce !== 'ndb' && bounce !== 'db') { warn('heeft een onbekende bounce "' + r.bounce + '"; behandeld als ndb'); bounce = 'ndb'; }
        }
        var dbPenalty = parseOption(r.doubleBouncePenalty, warn);
        if (bounce !== 'ndb' && dbPenalty !== null) { warn('is geen NDB-item; doubleBouncePenalty is genegeerd'); dbPenalty = null; }
        out.push({
          id: prefix + i,
          kind: kind,
          name: String(r.name),
          category: category.id,
          place: place,
          bounce: bounce,
          points: points,
          landingBonus: parseOption(r.landingBonus, warn),
          foamPenalty: parseOption(r.foamPenalty, warn),
          doubleBouncePenalty: dbPenalty
        });
      });
      return out;
    }

    return {
      ok: categories.length > 0,
      sampleData: !!raw.sampleData,
      points: defaultPoints,
      categories: categories,
      tricks: convert(raw.tricks, 'trick', 't'),
      combos: convert(raw.combos, 'combo', 'c'),
      warnings: warnings
    };
  }

  // De items van één soort in één level.
  //   bounce  welke trampolinelijsten meedoen, bv. ['ndb', 'db']; weglaten = alle
  //   places  welke extra plekken meedoen, bv. ['floor']; weglaten = geen
  // Items van een extra plek hebben geen NDB of DB: staat de plek aan, dan
  // komen ze in elk rad van hun soort (tricks of combo's).
  // `kind` is 'trick', 'combo' of 'any' (tricks en combo's door elkaar).
  function pool(data, kind, categoryId, bounce, places) {
    var list = kind === 'combo' ? data.combos : (kind === 'any' ? data.tricks.concat(data.combos) : data.tricks);
    return list.filter(function (item) {
      if (item.category !== categoryId) { return false; }
      if (item.place !== 'trampoline') { return !!places && places.indexOf(item.place) !== -1; }
      return !bounce || bounce.indexOf(item.bounce) !== -1;
    });
  }

  function counts(data, categoryId, bounce, places) {
    return {
      trick: pool(data, 'trick', categoryId, bounce, places).length,
      combo: pool(data, 'combo', categoryId, bounce, places).length
    };
  }

  // Per rondesoort hoeveel items dit level heeft:
  //   { id: { total, base, ndb, db } }
  // `base` is wat de trampolinelijst zelf heeft; `total` is inclusief de
  // extra plekken die aan staan.
  function poolCounts(data, categoryId, roundTypes, places) {
    var out = {};
    roundTypes.forEach(function (type) {
      var items = pool(data, type.kind, categoryId, type.bounce, places);
      var ndb = items.filter(function (item) { return item.bounce === 'ndb'; }).length;
      var db = items.filter(function (item) { return item.bounce === 'db'; }).length;
      out[type.id] = { total: items.length, base: ndb + db, ndb: ndb, db: db };
    });
    return out;
  }

  // Hoeveel items een extra plek in totaal heeft: { trick, combo }, en per
  // level: byLevel[categoryId] = { trick, combo }.
  function placeCounts(data, place) {
    var out = { trick: 0, combo: 0, byLevel: {} };
    data.tricks.concat(data.combos).forEach(function (item) {
      if (item.place !== place) { return; }
      out[item.kind] += 1;
      if (!out.byLevel[item.category]) { out.byLevel[item.category] = { trick: 0, combo: 0 }; }
      out.byLevel[item.category][item.kind] += 1;
    });
    return out;
  }

  // Kan er met DB-items van deze soort een echt rad gemaakt worden? Pas dan
  // gaan de rondesoorten met DB aan. Eén los DB-item is nog geen lijst.
  function dbReady(data, kind, minWheelItems) {
    var perLevel = {};
    var list = kind === 'combo' ? data.combos : data.tricks;
    list.forEach(function (item) {
      if (item.bounce === 'db') { perLevel[item.category] = (perLevel[item.category] || 0) + 1; }
    });
    return Object.keys(perLevel).some(function (id) { return perLevel[id] >= Math.max(1, minWheelItems || 1); });
  }

  /* ---------- Het rad van de serie ---------- */

  // Hoort dit item bij dit onderdeel? Een onderdeel is een trampolinelijst
  // ({ kind, bounce }) of een extra plek ({ place }, tricks en combo's samen).
  function inPart(item, part) {
    if (part.place) { return item.place === part.place; }
    return item.place === 'trampoline' && item.kind === part.kind && item.bounce === part.bounce;
  }

  // De items van één soort in één level die bij een van de onderdelen horen.
  function partPool(data, kind, categoryId, parts) {
    var list = kind === 'combo' ? data.combos : data.tricks;
    return list.filter(function (item) {
      return item.category === categoryId && parts.some(function (part) { return inPart(item, part); });
    });
  }

  // Hoeveel items een onderdeel in een level heeft: { trick, combo }.
  function partCount(data, part, categoryId) {
    return {
      trick: partPool(data, 'trick', categoryId, [part]).length,
      combo: partPool(data, 'combo', categoryId, [part]).length
    };
  }

  // Heeft dit onderdeel in welk level dan ook al items?
  function partFilled(data, part) {
    return data.tricks.concat(data.combos).some(function (item) { return inPart(item, part); });
  }

  // De beste bonus die bij een item te halen is: de knop die meer oplevert
  // dan "Gehaald" ('landed', 'ndb'), of 'plain' als er geen is.
  function bonusClass(item, scoring) {
    var best = 'plain';
    var most = item.points;
    outcomesFor(item, scoring).forEach(function (o) {
      if (o.points > most) { best = o.key; most = o.points; }
    });
    return best;
  }

  /* Wat er met deze onderdelen op het rad van de serie komt.
       series   de instellingen van de spelvorm (js/config.js, `series`)
       scoring  hoe de punten gerekend worden; dat bepaalt bij welke items
                een bonus te halen is
     Geeft terug:
       { trick, combo }  hoeveel je er van elke soort uitvoert
       total             hoeveel je er in totaal uitvoert
       show              hoeveel er van elke soort op het rad staan
       slots             het aantal vakken op het rad
       have              hoeveel het level er van elke soort heeft
       classes           de groepen waaruit het rad bestaat, per soort en per
                         bonus: [{ kind, bonus, execute, show, have, wanted,
                         byLevel, extra }]. `bonus` is 'landed', 'ndb' of
                         'plain'; `byLevel` zegt per level hoeveel er van die
                         groep uitgevoerd zouden worden; `extra` is wat de
                         bonus per item meer oplevert dan "Gehaald".
       bonusPoints       wat er bovenop de gewone punten hoogstens te halen is
       foam, foamHave    hoeveel tricks met foam pit / airbag er minstens op
                         het rad komen, en hoeveel het level er heeft

     Eerlijke bonussen: `series.bonus` zegt hoeveel van de tricks en combo's
     die je uitvoert een bonus hebben. Elk spel krijgt er precies zoveel, dus
     het hoogst haalbare hangt niet af van geluk met het rad. Heeft een level
     er minder, dan krijgt dat level wat het heeft; met
     `series.bonusSameForAllLevels` krijgt elk level het laagste aantal dat
     alle levels kunnen leveren. Items met een bonus waar `series.bonus` niets
     over zegt, komen niet op het rad.

     Op het rad staan er meer dan je uitvoert (`series.wheel`), in dezelfde
     verhouding. Heeft het level minder dan gevraagd, dan komt alles wat er is
     erop. */
  function seriesPlan(data, categoryId, parts, series, scoring) {
    var quota = series.quota || {};
    var wheel = series.wheel || {};
    var wanted = series.bonus || {};
    var out = { have: {}, show: {}, total: 0, slots: 0, classes: [], bonusPoints: 0 };

    ['trick', 'combo'].forEach(function (kind) {
      var execute = Math.max(0, quota[kind] || 0);
      var slots = Math.max(execute, wheel[kind] || 0);
      // Per level: hoeveel items er van elke bonus zijn.
      var counts = {};
      data.categories.forEach(function (c) {
        counts[c.id] = {};
        partPool(data, kind, c.id, parts).forEach(function (item) {
          var bonus = bonusClass(item, scoring);
          counts[c.id][bonus] = (counts[c.id][bonus] || 0) + 1;
        });
      });
      var own = counts[categoryId] || {};
      var left = execute;
      var shown = 0;
      var done = 0;

      Object.keys(wanted[kind] || {}).forEach(function (bonus) {
        if (bonus === 'plain') { return; }
        var target = Math.max(0, Math.round(Number(wanted[kind][bonus])) || 0);
        var byLevel = {};
        var lowest = Infinity;
        data.categories.forEach(function (c) {
          byLevel[c.id] = Math.min(target, counts[c.id][bonus] || 0);
          lowest = Math.min(lowest, byLevel[c.id]);
        });
        if (series.bonusSameForAllLevels) {
          data.categories.forEach(function (c) { byLevel[c.id] = lowest; });
        }
        var n = Math.min(left, byLevel[categoryId] || 0);
        var show = n === 0 ? 0 : Math.min(own[bonus] || 0, Math.max(n, execute ? Math.round(n * slots / execute) : n));
        out.classes.push({ kind: kind, bonus: bonus, execute: n, show: show, have: own[bonus] || 0, wanted: target, byLevel: byLevel, extra: 0 });
        left -= n;
        shown += show;
        done += n;
      });

      // De rest zijn items zonder bonus.
      var plainHave = own.plain || 0;
      var plain = Math.min(plainHave, left);
      var plainShow = plain === 0 ? 0 : Math.min(plainHave, Math.max(plain, slots - shown));
      out.classes.push({ kind: kind, bonus: 'plain', execute: plain, show: plainShow, have: plainHave, wanted: left, byLevel: null, extra: 0 });

      out.have[kind] = partPool(data, kind, categoryId, parts).length;
      out[kind] = done + plain;
      out.show[kind] = shown + plainShow;
      out.total += out[kind];
      out.slots += out.show[kind];
    });

    // Wat een bonus per item extra oplevert, en wat er dus hoogstens bij kan.
    out.foamHave = 0;
    out.classes.forEach(function (group) {
      var items = partPool(data, group.kind, categoryId, parts).filter(function (item) { return bonusClass(item, scoring) === group.bonus; });
      if (group.bonus !== 'plain' && items.length) {
        var most = items[0].points;
        outcomesFor(items[0], scoring).forEach(function (o) { most = Math.max(most, o.points); });
        group.extra = most - items[0].points;
        out.bonusPoints += group.execute * group.extra;
      }
      if (group.kind === 'trick' && group.show > 0) {
        out.foamHave += items.filter(function (item) { return item.foamPenalty !== null; }).length;
      }
    });
    out.foam = Math.min(out.foamHave, out.show.trick, Math.max(0, series.minFoam || 0));
    return out;
  }

  /* ---------- Punten ---------- */

  // Scores zijn altijd hele getallen: naar boven afgerond en nooit onder 0.
  function whole(value) { return Math.max(0, Math.ceil(value - 1e-9)); }

  // Punten bij "Geland". `own` is true (instellingen) of een eigen waarde.
  function withBonus(points, own, setting) {
    if (own && own !== true) {
      return own.fixed !== undefined ? whole(points + own.fixed) : whole(points * (1 + own.percent / 100));
    }
    return setting.mode === 'times' ? whole(points * setting.times) : whole(points + setting.fixed);
  }

  // Punten bij "Foam pit / airbag" en "Met double bounce gedaan".
  function withPenalty(points, own, setting) {
    if (own && own !== true) {
      return own.fixed !== undefined ? whole(points - own.fixed) : whole(points * (1 - own.percent / 100));
    }
    return setting.mode === 'part' ? whole(points * setting.part) : whole(points - setting.fixed);
  }

  /* De knoppen die bij een item horen, met wat ze opleveren.
     scoring: { adjustments: { landed, foam, dbounce, ndb }, allowDoubleBounce, ndbBonusFor } */
  /* Elke knop heeft een `key` en de punten. Met double bounce gedaan is een
     aanpassing op een ander resultaat: 'dbounce' is gehaald met double
     bounce, 'landed-db' en 'foam-db' zijn geland en foam pit met double
     bounce. Die hebben `db: true` en `base` (het resultaat zonder double
     bounce). De aftrek voor double bounce gaat over de punten van dat
     resultaat (bij "deel van de punten": geland 15 wordt 6), en wie hem
     gehaald heeft houdt altijd minstens 1 punt.
     Staat bij een trick naast double bounce ook geland of foam pit, dan
     toont het spel een vinkje "met double bounce" in plaats van een losse
     knop (zie `dbToggle`). */
  function outcomesFor(item, scoring) {
    var adj = scoring.adjustments;
    var list = [
      { key: 'fail', points: 0 },
      { key: 'done', points: item.points }
    ];
    if (item.landingBonus !== null) {
      list.push({ key: 'landed', points: withBonus(item.points, item.landingBonus, adj.landed) });
    }
    if (item.foamPenalty !== null) {
      list.push({ key: 'foam', points: withPenalty(item.points, item.foamPenalty, adj.foam) });
    }
    if (scoring.allowDoubleBounce && item.bounce === 'ndb' && item.doubleBouncePenalty !== null) {
      var db = function (points) { return Math.max(1, withPenalty(points, item.doubleBouncePenalty, adj.dbounce)); };
      list.slice().forEach(function (o) {
        if (o.key === 'fail') { return; }
        list.push({ key: o.key === 'done' ? 'dbounce' : o.key + '-db', points: db(o.points), db: true, base: o.key });
      });
    }
    // Het omgekeerde: een item dat voor double bounce bedoeld is, zonder
    // gedaan. Dat is moeilijker en levert een bonus op. `ndbBonusFor` zegt
    // voor welke soorten dat geldt, bv. ['combo'].
    if (item.bounce === 'db' && adj.ndb && (scoring.ndbBonusFor || []).indexOf(item.kind) !== -1) {
      list.push({ key: 'ndb', points: withBonus(item.points, true, adj.ndb) });
    }
    return list;
  }

  // Krijgt deze lijst knoppen een vinkje "met double bounce"? Alleen als er
  // naast gehaald nog een resultaat met double bounce kan (geland of foam
  // pit); anders is "Met double bounce gedaan" gewoon een losse knop.
  function dbToggle(outcomes) {
    return outcomes.some(function (o) { return o.db && o.base !== 'done'; });
  }

  function pointsFor(item, outcomeKey, scoring) {
    var found = null;
    outcomesFor(item, scoring).forEach(function (o) { if (o.key === outcomeKey) { found = o; } });
    if (!found) { throw new Error('Resultaat "' + outcomeKey + '" kan niet bij ' + item.name); }
    return found.points;
  }

  /* ---------- Instellingen passend maken bij een level ---------- */

  function clampInt(value, min, max) {
    value = Math.round(Number(value));
    if (!isFinite(value)) { value = min; }
    return Math.max(min, Math.min(max, value));
  }

  /* Geeft instellingen terug die bij de gekozen levels passen, plus meldingen
     over wat er is ingekort. `desired` blijft ongewijzigd.
       desired     { rounds: { <id>: aantal }, trick: { visible, execute }, combo: { ... } }
       levels      de levels die meedoen: [{ id, pools, sharing }]
                   pools    uitkomst van poolCounts voor dat level
                   sharing  het aantal spelers dat samen één vak "opmaakt" (alleen
                            groter dan 1 als een gevallen vak voor iedereen wegvalt)
       roundTypes  de rondesoorten, in speelvolgorde

     Elk level heeft per ronde zijn eigen rad, maar iedereen voert evenveel items
     uit: het krapste level bepaalt dat aantal. Heeft een level voor een
     rondesoort niets, dan kan die soort niet gespeeld worden. */
  function fitSettings(desired, levels, roundTypes, limits) {
    var notes = [];
    var out = { rounds: [], totals: {} };
    // De soorten raden die voorkomen: 'trick' en 'combo', of 'any' (door elkaar).
    var kinds = [];
    roundTypes.forEach(function (type) { if (kinds.indexOf(type.kind) === -1) { kinds.push(type.kind); } });

    function totals(type) { return levels.map(function (level) { return level.pools[type.id].total; }); }
    function wanted(type) { return clampInt(desired.rounds[type.id] || 0, 0, limits.maxRounds); }
    // Een rondesoort kan alleen als elk level er zelf items voor heeft; de
    // extra plekken (vloer, freerun) vullen een rad aan, ze dragen het niet.
    function playable(type) {
      return Math.min.apply(null, levels.map(function (level) { return level.pools[type.id].base; })) > 0;
    }

    var maxSharing = 1;
    levels.forEach(function (level) { maxSharing = Math.max(maxSharing, level.sharing || 1); });

    kinds.forEach(function (kind) {
      out.totals[kind] = 0;
      var types = roundTypes.filter(function (type) { return type.kind === kind; });
      var active = types.filter(function (type) { return wanted(type) > 0 && playable(type); });
      // Het grootste rad dat een gekozen rondesoort kan vullen bepaalt de bovengrens.
      var largest = 0;
      (active.length ? active : types).forEach(function (type) {
        largest = Math.max(largest, Math.max.apply(null, totals(type)));
      });
      var max = Math.min(largest, limits.maxWheelItems);
      var min = Math.min(limits.minWheelItems, max);
      var visible = clampInt(desired[kind].visible, min, Math.max(min, max));
      var maxExecute = Math.max(Math.min(1, visible), Math.floor(visible / maxSharing));
      var execute = clampInt(desired[kind].execute, Math.min(1, visible), maxExecute);
      out[kind] = { visible: visible, execute: execute, min: min, max: max, maxExecute: maxExecute, active: active.length > 0 };
    });

    roundTypes.forEach(function (type) {
      var wheel = out[type.kind];
      var ok = playable(type);
      var count = ok ? wanted(type) : 0;
      var visibleByLevel = {};
      var execute = wheel.execute;
      var tightest = null;     // het level dat het aantal uit te voeren items beperkt
      var smallest = null;     // het level met de minste items
      var empty = [];

      levels.forEach(function (level) {
        var have = level.pools[type.id].total;
        var visible = Math.min(wheel.visible, have);
        visibleByLevel[level.id] = visible;
        if (level.pools[type.id].base === 0) { empty.push(level.id); }
        if (smallest === null || have < smallest.pools[type.id].total) { smallest = level; }
        var can = visible > 0 ? Math.max(1, Math.floor(visible / (level.sharing || 1))) : 0;
        if (can < execute) { execute = can; tightest = level; }
      });

      if (wanted(type) > 0 && !ok) {
        notes.push({ key: 'none', type: type.id, levels: empty });
      } else if (count > 0) {
        if (tightest) {
          notes.push({
            key: 'limited', type: type.id, levels: [tightest.id],
            n: tightest.pools[type.id].total, visible: visibleByLevel[tightest.id], execute: execute
          });
        }
        levels.forEach(function (level) {
          var have = level.pools[type.id];
          if (level !== tightest && visibleByLevel[level.id] < wheel.visible) {
            notes.push({ key: 'fewer', type: type.id, levels: [level.id], n: have.total, visible: visibleByLevel[level.id] });
          }
          if (type.bounce.length > 1 && have.db === 0) { notes.push({ key: 'mixNoDb', type: type.id, levels: [level.id] }); }
          if (type.bounce.length > 1 && have.ndb === 0) { notes.push({ key: 'mixNoNdb', type: type.id, levels: [level.id] }); }
        });
      }

      out.rounds.push({
        type: type,
        count: count,
        max: ok ? limits.maxRounds : 0,
        available: smallest ? smallest.pools[type.id].total : 0,
        smallestLevel: smallest ? smallest.id : null,
        emptyLevels: empty,
        visibleByLevel: visibleByLevel,
        execute: ok ? execute : 0
      });
      out.totals[type.kind] += count * (ok ? execute : 0);
    });

    var total = 0;
    out.rounds.forEach(function (round) { total += round.count; });
    if (total === 0) { notes.push({ key: 'noRounds' }); }
    out.notes = notes;
    out.canStart = total > 0;
    return out;
  }

  /* ---------- Het spel ---------- */

  function shuffle(list, rng) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  /* opts: {
       data,
       players:  [{ name, categoryId }],
       rounds:   [{ type: { id, kind, bounce }, count, execute, visibleByLevel }]
                 in speelvolgorde (de uitkomst van fitSettings). Het rad van de
                 serie heeft in `type` ook { parts, series }: de onderdelen
                 die meedoen en de instellingen van de spelvorm (seriesPlan),
       scoring:  { adjustments, allowDoubleBounce },
       places:   de extra plekken die meedoen, bv. ['floor'] (weglaten = geen),
       endless:  { lives } voor Infinity (weglaten = een gewoon spel). Er komt
                 dan steeds een nieuwe ronde bij, gemaakt naar rounds[0]. Elke
                 "Niet gehaald" kost een leven; zijn ze op, dan is het spel uit.
       rules:    { usedItemBlocks: 'player' | 'everyone' },
       rng }

     Verloop: elke speler speelt in zijn eigen level. Per ronde is er één rad
     per level dat meedoet; spelers van hetzelfde level delen dat rad. De
     beurten gaan in de volgorde van de spelerslijst: elke speler draait zelf
     aan het rad van zijn level en krijgt zijn eigen item. Als iedereen geweest
     is volgt de volgende draaibeurt, tot iedereen `execute` items van die
     ronde heeft gedaan. Dat aantal is voor alle spelers gelijk. */
  function createGame(opts) {
    var data = opts.data;
    var rng = opts.rng || Math.random;
    var scoring = opts.scoring;
    var places = (opts.places || []).filter(function (place) { return EXTRA_PLACES.indexOf(place) !== -1; });
    var blockForEveryone = !!opts.rules && opts.rules.usedItemBlocks === 'everyone';
    var players = opts.players.map(function (p) { return { name: p.name, categoryId: p.categoryId }; });

    var endless = opts.endless ? { lives: clampInt(opts.endless.lives || 1, 1, 99) } : null;

    // `ofType` is het aantal rondes van deze soort, of null als er geen einde is.
    // Het rad van de serie heeft `parts` (de onderdelen die meedoen) en
    // `series` (de instellingen van de spelvorm); de rest van het spel is gelijk.
    function makeRound(setup, number, ofType) {
      return {
        typeId: setup.type.id,
        kind: setup.type.kind,
        bounce: setup.type.bounce.slice(),
        mixed: setup.type.bounce.length > 1,
        parts: setup.type.parts || null,
        series: setup.type.series || null,
        quota: setup.type.series ? setup.type.series.quota : null,
        number: number,
        ofType: ofType,
        visibleByLevel: setup.visibleByLevel,
        execute: setup.execute
      };
    }

    // Infinity begint zonder rondes: startRound maakt er steeds een bij.
    var rounds = [];
    if (!endless) {
      opts.rounds.forEach(function (setup) {
        for (var i = 0; i < setup.count; i++) { rounds.push(makeRound(setup, i + 1, setup.count)); }
      });
    }

    // De levels die meedoen, in de volgorde waarin ze in de spelerslijst voorkomen.
    var levelsInPlay = [];
    players.forEach(function (p) { if (levelsInPlay.indexOf(p.categoryId) === -1) { levelsInPlay.push(p.categoryId); } });

    var state = {
      players: players,
      rounds: rounds,
      roundIndex: -1,
      wheels: {},         // per level het rad van deze ronde
      wheel: null,        // het rad van de speler die aan de beurt is:
                          // { kind, categoryId, items: [item], takenBy: [[spelerindex]] }
      execute: 0,         // hoeveel items iedereen deze ronde uitvoert
      pass: 0,            // hoeveelste draaibeurt van deze ronde (vanaf 0)
      turn: 0,            // index van de speler die aan de beurt is
      selected: null,     // index van het aangewezen vak, of null
      phase: 'ready',     // 'ready' (draaien) | 'result' (resultaat invoeren) | 'done'
      stopped: false,     // Infinity: de speler is zelf gestopt
      endedBy: null,      // Infinity: 'record' of 'correction' als de levens op zijn
      log: [],            // elk ingevoerd resultaat
      playedAny: {},      // id's van items die al bij iemand gevallen zijn
      playedBy: players.map(function () { return {}; })   // idem, per speler
    };

    // Het rad van de serie: per groep (soort en bonus, zie seriesPlan)
    // willekeurig het aantal dat op het rad hoort. Bij de tricks eerst het
    // minimum aan tricks die naar foam pit of airbag mogen, daarna aanvullen.
    function seriesItems(round, categoryId) {
      var plan = seriesPlan(data, categoryId, round.parts, round.series, scoring);
      var foamLeft = plan.foam;
      var picked = [];
      plan.classes.forEach(function (group) {
        if (!group.show) { return; }
        var items = shuffle(partPool(data, group.kind, categoryId, round.parts).filter(function (item) {
          return bonusClass(item, scoring) === group.bonus;
        }), rng);
        var first = [];
        if (group.kind === 'trick' && foamLeft > 0) {
          first = items.filter(function (item) { return item.foamPenalty !== null; }).slice(0, Math.min(foamLeft, group.show));
          foamLeft -= first.length;
        }
        var rest = items.filter(function (item) { return first.indexOf(item) === -1; });
        picked = picked.concat(first, rest.slice(0, group.show - first.length));
      });
      return { items: picked, plan: plan };
    }

    // Trekt het rad van één level: eerst items die nog bij niemand gevallen
    // zijn, en pas als die op zijn weer items die al aan de beurt waren.
    function buildWheel(round, categoryId) {
      var picked;
      var plan = null;
      if (round.series) {
        var drawn = seriesItems(round, categoryId);
        picked = drawn.items;
        plan = drawn.plan;
      } else {
        var all = pool(data, round.kind, categoryId, round.bounce, places);
        var fresh = all.filter(function (item) { return !state.playedAny[item.id]; });
        var seen = all.filter(function (item) { return state.playedAny[item.id]; });
        var visible = round.visibleByLevel ? round.visibleByLevel[categoryId] : all.length;
        var wanted = Math.min(visible === undefined ? all.length : visible, all.length);
        picked = shuffle(fresh, rng).concat(shuffle(seen, rng)).slice(0, wanted);
      }
      picked = shuffle(picked, rng);
      var wheel = {
        kind: round.kind,
        categoryId: categoryId,
        items: picked,
        takenBy: picked.map(function () { return []; })
      };
      if (plan) {
        // De serie: bij welke groep elk vak hoort en hoeveel de speler er van
        // elke groep uitvoert. Is een groep vol, dan vallen de overige vakken
        // van die groep af (blockedFor).
        wheel.groupOf = picked.map(function (item) { return item.kind + '|' + bonusClass(item, scoring); });
        wheel.groupQuota = {};
        plan.classes.forEach(function (group) { wheel.groupQuota[group.kind + '|' + group.bonus] = group.execute; });
        wheel.executeByKind = { trick: plan.trick, combo: plan.combo };
      }
      return wheel;
    }

    // Het rad dat nu in beeld hoort: dat van de speler die aan de beurt is.
    function syncWheel() { state.wheel = state.wheels[players[state.turn].categoryId]; }

    function startRound(index) {
      state.roundIndex = index;
      state.pass = 0;
      state.turn = 0;
      state.selected = null;
      // Infinity: er komt altijd een volgende ronde bij.
      if (endless && index >= rounds.length) { rounds.push(makeRound(opts.rounds[0], index + 1, null)); }
      if (index >= rounds.length) {
        state.phase = 'done';
        return;
      }
      var round = rounds[index];
      var smallest = Infinity;
      state.wheels = {};
      levelsInPlay.forEach(function (categoryId) {
        var wheel = buildWheel(round, categoryId);
        state.wheels[categoryId] = wheel;
        smallest = Math.min(smallest, wheel.items.length);
      });
      // Het rad van de serie meldt alleen of iets DB of NDB is als ze allebei
      // op dit rad staan; anders zegt dat label niets.
      if (round.quota) {
        var onWheel = {};
        levelsInPlay.forEach(function (categoryId) {
          state.wheels[categoryId].items.forEach(function (item) { if (item.bounce) { onWheel[item.bounce] = true; } });
        });
        round.mixed = !!(onWheel.ndb && onWheel.db);
      }
      // Heeft een level voor deze ronde niets, dan vervalt de ronde voor iedereen.
      if (smallest === 0) {
        if (endless) { state.phase = 'done'; return; }   // niets om mee te spelen
        startRound(index + 1);
        return;
      }
      state.execute = Math.max(1, Math.min(round.execute, smallest));
      state.phase = 'ready';
      syncWheel();
    }

    // Welke vakken kan deze speler deze ronde niet meer krijgen (op het rad van zijn level)?
    // Welke vakken deze speler deze ronde al gehad heeft (of, als een gevallen
    // vak voor iedereen wegvalt, die iemand al had). Die staan grijs op het rad.
    function playedFor(player) {
      var wheel = state.wheels[players[player].categoryId];
      var own = wheel.items.map(function (item, index) { return wheel.takenBy[index].indexOf(player) !== -1; });
      if (!blockForEveryone) { return own; }
      var all = wheel.items.map(function (item, index) { return wheel.takenBy[index].length > 0; });
      // Is het rad voor iedereen op, dan telt alleen nog wat de speler zelf al had.
      return all.indexOf(false) === -1 ? own : all;
    }

    // Welke vakken het rad voor deze speler overslaat: wat hij al gehad heeft,
    // en in de serie ook de vakken van een groep (bv. tricks zonder bonus, of
    // tricks met landingsbonus) waarvan hij zijn aantal al gehad heeft. Die
    // laatste blijven er op het rad gewoon uitzien als een vak (het rad
    // moet lijken alsof het nog op meer kan stoppen); alleen landt het er niet.
    function blockedFor(player) {
      var wheel = state.wheels[players[player].categoryId];
      var played = playedFor(player);
      if (!wheel.groupQuota) { return played; }
      var had = {};
      wheel.items.forEach(function (item, index) {
        if (wheel.takenBy[index].indexOf(player) !== -1) { had[wheel.groupOf[index]] = (had[wheel.groupOf[index]] || 0) + 1; }
      });
      return wheel.items.map(function (item, index) {
        return played[index] || (had[wheel.groupOf[index]] || 0) >= (wheel.groupQuota[wheel.groupOf[index]] || 0);
      });
    }

    // Wijst willekeurig een vak aan voor de speler die aan de beurt is.
    function spin() {
      if (state.phase !== 'ready') { throw new Error('Het rad kan nu niet draaien'); }
      var player = state.turn;
      var blocked = blockedFor(player);
      var open = [];
      var openFresh = [];
      state.wheel.items.forEach(function (item, index) {
        if (blocked[index]) { return; }
        open.push(index);
        // Liefst een item dat deze speler in een eerdere ronde nog niet had.
        if (!state.playedBy[player][item.id]) { openFresh.push(index); }
      });
      var choices = openFresh.length ? openFresh : open;
      var index = choices[Math.floor(rng() * choices.length)];
      var item = state.wheel.items[index];
      state.selected = index;
      state.wheel.takenBy[index].push(player);
      state.playedAny[item.id] = true;
      state.playedBy[player][item.id] = true;
      state.phase = 'result';
      return index;
    }

    function currentItem() {
      return state.selected === null ? null : state.wheel.items[state.selected];
    }

    // Voert het resultaat in van de speler die aan de beurt is.
    function record(outcomeKey) {
      if (state.phase !== 'result') { throw new Error('Er is geen item om een resultaat bij in te voeren'); }
      var item = currentItem();
      var entry = {
        player: state.turn,
        roundIndex: state.roundIndex,
        pass: state.pass,
        item: item,
        outcome: outcomeKey,
        points: pointsFor(item, outcomeKey, scoring)
      };
      state.log.push(entry);
      var result = { entry: entry, passComplete: false, roundComplete: false, finished: false };

      state.selected = null;
      // Infinity: zijn de levens op, dan is het spel uit. De beurt schuift nog
      // niet door, zodat het spel na een correctie verder kan waar het was.
      if (endless && livesLeft() === 0) {
        state.phase = 'done';
        state.endedBy = 'record';
        result.finished = true;
        return result;
      }
      advance(result);
      return result;
    }

    // Schuift door naar de volgende beurt, draaibeurt of ronde.
    function advance(result) {
      state.turn += 1;
      state.phase = 'ready';
      if (state.turn >= players.length) {
        result.passComplete = true;
        state.turn = 0;
        state.pass += 1;
        if (state.pass >= state.execute) {
          result.roundComplete = true;
          startRound(state.roundIndex + 1);
          result.finished = state.phase === 'done';
        }
      }
      if (state.phase !== 'done') { syncWheel(); }
    }

    function lastEntry() {
      return state.log.length ? state.log[state.log.length - 1] : null;
    }

    // Infinity: hoeveel levens er nog zijn (elke "Niet gehaald" kost er één).
    // In een gewoon spel null.
    function livesLeft() {
      if (!endless) { return null; }
      var lost = state.log.filter(function (entry) { return entry.outcome === 'fail'; }).length;
      return Math.max(0, endless.lives - lost);
    }

    // Past het laatst ingevoerde resultaat aan; het spel zelf loopt gewoon door.
    // In Infinity telt de correctie ook voor de levens: was het laatste leven
    // onterecht weg, dan loopt het spel weer; kost de correctie juist het
    // laatste leven, dan is het spel uit.
    function correctLast(outcomeKey) {
      var entry = lastEntry();
      if (!entry) { return null; }
      entry.points = pointsFor(entry.item, outcomeKey, scoring);
      entry.outcome = outcomeKey;
      if (endless && !state.stopped) {
        if (livesLeft() === 0 && state.phase !== 'done') {
          state.phase = 'done';
          state.selected = null;
          state.endedBy = 'correction';
        } else if (livesLeft() > 0 && state.phase === 'done') {
          var how = state.endedBy;
          state.endedBy = null;
          if (how === 'record') { advance({}); } else { state.phase = 'ready'; syncWheel(); }
        }
      }
      return entry;
    }

    // Infinity: zelf stoppen en naar de eindscore.
    function stop() {
      if (state.phase === 'done') { return; }
      state.phase = 'done';
      state.selected = null;
      state.stopped = true;
    }

    function scores() {
      var totals = players.map(function () { return 0; });
      state.log.forEach(function (entry) { totals[entry.player] += entry.points; });
      return totals;
    }

    // Hoogste score eerst; gelijke scores delen een plaats (1, 1, 3).
    function ranking() {
      var totals = scores();
      var rows = players.map(function (p, index) { return { player: index, name: p.name, score: totals[index], rank: 0 }; });
      rows.sort(function (a, b) { return b.score - a.score || a.player - b.player; });
      rows.forEach(function (row, index) {
        row.rank = index > 0 && rows[index - 1].score === row.score ? rows[index - 1].rank : index + 1;
      });
      return rows;
    }

    startRound(0);

    return {
      state: state,
      places: places,
      endless: !!endless,
      series: rounds.some(function (round) { return !!round.quota; }),
      lives: endless ? endless.lives : null,
      livesLeft: livesLeft,
      stop: stop,
      spin: spin,
      record: record,
      correctLast: correctLast,
      lastEntry: lastEntry,
      currentItem: currentItem,
      blockedFor: blockedFor,
      playedFor: playedFor,
      outcomesFor: function (item) { return outcomesFor(item, scoring); },
      currentPlayer: function () { return players[state.turn]; },
      currentRound: function () { return rounds[state.roundIndex] || null; },
      scores: scores,
      ranking: ranking
    };
  }

  APP.Game = {
    loadData: loadData,
    extraPlaces: EXTRA_PLACES,
    counts: counts,
    poolCounts: poolCounts,
    placeCounts: placeCounts,
    dbReady: dbReady,
    partCount: partCount,
    partFilled: partFilled,
    seriesPlan: seriesPlan,
    bonusClass: bonusClass,
    outcomesFor: outcomesFor,
    dbToggle: dbToggle,
    pointsFor: pointsFor,
    fitSettings: fitSettings,
    create: createGame
  };
})();
