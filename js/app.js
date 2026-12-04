/* De schermen: start, instellingen, spelers, spel instellen, spelen en eindstand.
   Spelregels en scores staan in game.js, het rad in wheel.js. */
(function () {
  'use strict';
  var APP = window.APP;
  var t = APP.t;
  var cfg = APP.config;
  var Game = APP.Game;

  var root = null;
  var data = null;

  // Wat de gebruiker voor een spel heeft gekozen; blijft staan voor een
  // volgend spel, maar wordt niet opgeslagen.
  var session = {
    mode: 'single',
    players: [],          // multiplayer: [{ name, categoryId }], elk met een eigen level
    newPlayerLevel: null, // het level dat klaarstaat voor de volgende speler
    categoryId: null,     // singleplayer: het gekozen level
    desired: JSON.parse(JSON.stringify(cfg.defaults)),
    // Infinity: { type, lives, visible, execute }. Level, double bounce en de
    // extra plekken deelt het met een gewoon spel (categoryId en desired).
    infinity: JSON.parse(JSON.stringify(cfg.infinity.defaults)),
    // De serie: welke onderdelen aangevinkt zijn, { <id>: true | false }.
    series: { parts: {} },
    game: null
  };
  cfg.series.parts.forEach(function (part) { session.series.parts[part.id] = !!part.on; });

  /* ---------- Hulpjes ---------- */

  function el(tag, props, children) {
    var node = document.createElement(tag);
    props = props || {};
    Object.keys(props).forEach(function (key) {
      var value = props[key];
      if (value === undefined || value === null || value === false) { return; }
      if (key === 'class') { node.className = value; }
      else if (key === 'text') { node.textContent = value; }
      else if (key === 'on') { Object.keys(value).forEach(function (name) { node.addEventListener(name, value[name]); }); }
      else if (key === 'disabled') { node.disabled = true; }
      else if (key === 'vars') { Object.keys(value).forEach(function (name) { if (value[name]) { node.style.setProperty(name, value[name]); } }); }
      else { node.setAttribute(key, value === true ? '' : value); }
    });
    (children || []).forEach(function (child) {
      if (child === null || child === undefined || child === false) { return; }
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    });
    return node;
  }

  function button(label, className, onClick, props) {
    props = props || {};
    props.type = 'button';
    props['class'] = 'btn ' + (className || '');
    props.on = { click: onClick };
    return el('button', props, typeof label === 'string' ? [label] : label);
  }

  function show(screen) {
    closeModal();
    root.innerHTML = '';
    root.appendChild(screen);
    window.scrollTo(0, 0);
  }

  function sampleBadge() {
    return data.sampleData ? el('p', { 'class': 'sample-badge', text: t('sample.badge') }) : null;
  }

  function category(id) {
    var found = null;
    data.categories.forEach(function (c) { if (c.id === id) { found = c; } });
    return found || { id: id, name: id, color: null };
  }

  // Een naamplaatje van een level in zijn eigen kleur.
  function levelChip(id) {
    var c = category(id);
    return el('span', { 'class': 'level-chip', text: c.name, vars: { '--level': c.color } });
  }

  function outcomeLabel(key) { return t('outcome.' + key); }

  // Hoe een spel de punten rekent: de instellingen van dit moment, of double
  // bounce bij NDB-items mag, en bij welke DB-items de knop "NDB uitgevoerd" staat.
  function scoringFor(allowDoubleBounce) {
    return { adjustments: APP.Settings.get(), allowDoubleBounce: !!allowDoubleBounce, ndbBonusFor: cfg.rules.ndbBonusFor };
  }

  // Een voorbeelditem uit de DB-lijst waar de knop "NDB uitgevoerd" bij staat,
  // of null als die knop bij geen enkele soort hoort.
  function dbSample(points) {
    var kinds = cfg.rules.ndbBonusFor || [];
    if (!kinds.length) { return null; }
    return { name: '', kind: kinds[0], bounce: 'db', points: points, landingBonus: null, foamPenalty: null, doubleBouncePenalty: null };
  }

  function signed(points) { return points > 0 ? '+' + points : String(points); }

  // "10 punten", "1 punt": wat een resultaat oplevert, zonder plusteken.
  // Een plus leest als bonus, en dat klopt niet bij een knop met aftrek.
  function pointsText(points) {
    return points === 1 ? t('play.point') : t('play.points', { n: points });
  }

  function roundText(round) {
    // Infinity heeft geen vast aantal rondes.
    if (round.ofType === null) { return t('play.round.endless', { type: t('round.' + round.typeId), n: round.number }); }
    return t('play.round', { type: t('round.' + round.typeId), n: round.number, total: round.ofType });
  }

  // De serie: hoeveel van de uit te voeren tricks en combo's al gedaan zijn.
  function seriesProgress(game) {
    var total = { trick: 0, combo: 0 };
    var done = { trick: 0, combo: 0 };
    var planned = game.state.wheel.executeByKind || {};
    ['trick', 'combo'].forEach(function (kind) { total[kind] = planned[kind] || 0; });
    game.state.log.forEach(function (entry) { done[entry.item.kind] += 1; });
    var parts = [];
    ['trick', 'combo'].forEach(function (kind) {
      if (total[kind]) { parts.push(t('play.series.' + kind, { n: done[kind], total: total[kind] })); }
    });
    return parts.join(' · ');
  }

  function entryText(entry) {
    var game = session.game;
    return t(game.state.players.length > 1 ? 'entry.multi' : 'entry.single', {
      name: game.state.players[entry.player].name,
      item: entry.item.name,
      outcome: outcomeLabel(entry.outcome),
      points: pointsText(entry.points)
    });
  }

  // Lange namen krijgen een kleinere letter, zodat ze in beeld blijven.
  function lengthClass(name) {
    return name.length > 50 ? ' is-very-long' : (name.length > 28 ? ' is-long' : '');
  }

  // `soon`: tekst voor een optie die nog niet te bedienen is ("komt binnenkort").
  function stepper(label, value, min, max, onChange, name, sub, soon) {
    if (soon) {
      return el('div', { 'class': 'stepper is-soon', 'data-stepper': name, title: soon, 'aria-disabled': 'true' }, [
        el('span', { 'class': 'stepper-label' }, [el('span', { text: label }), el('small', { text: soon })]),
        el('div', { 'class': 'stepper-control' }, [
          button('−', 'btn-step', function () {}, { disabled: true, title: soon, 'aria-label': label + ' −' }),
          el('output', { 'class': 'stepper-value', text: '0' }),
          button('+', 'btn-step', function () {}, { disabled: true, title: soon, 'aria-label': label + ' +' })
        ])
      ]);
    }
    return el('div', { 'class': 'stepper' + (max <= min ? ' is-fixed' : ''), 'data-stepper': name }, [
      el('span', { 'class': 'stepper-label' }, [
        el('span', { text: label }),
        sub ? el('small', { text: sub }) : null
      ]),
      el('div', { 'class': 'stepper-control' }, [
        button('−', 'btn-step', function () { onChange(value - 1); }, { disabled: value <= min, 'aria-label': label + ' −' }),
        el('output', { 'class': 'stepper-value', text: String(value) }),
        button('+', 'btn-step', function () { onChange(value + 1); }, { disabled: value >= max, 'aria-label': label + ' +' })
      ])
    ]);
  }

  /* ---------- Venster over het scherm ---------- */

  var modal = null;

  function closeModal() {
    if (modal && modal.parentNode) { modal.parentNode.removeChild(modal); }
    modal = null;
  }

  function openModal(title, bodyNodes) {
    closeModal();
    modal = el('div', { 'class': 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, [
      el('div', { 'class': 'modal-box' }, [el('h2', { text: title })].concat(bodyNodes))
    ]);
    modal.addEventListener('click', function (event) { if (event.target === modal) { closeModal(); } });
    document.body.appendChild(modal);
  }

  // De resultaatknoppen van één item. Elke knop toont hoeveel punten je er in
  // totaal voor krijgt, en bij bonus of aftrek ook het verschil met "Gehaald"
  // ("5 minder", "5 extra"), zodat aftrek niet als bonus gelezen wordt.
  // `onPick` krijgt de sleutel van het resultaat.
  // `labelKey`: een andere naam op de knop dan die van het resultaat (bij het
  // vinkje double bounce staat er bv. "Geland" op de knop voor 'landed-db').
  function outcomeParts(o, basePoints, labelKey) {
    var diff = o.key === 'fail' || o.key === 'done' ? 0 : o.points - basePoints;
    return [
      el('span', { 'class': 'outcome-label', text: outcomeLabel(labelKey || o.key) }),
      el('span', { 'class': 'outcome-points' }, [
        String(o.points),
        el('small', { text: ' ' + (o.points === 1 ? t('outcome.unit.one') : t('outcome.unit')) })
      ]),
      diff !== 0 ? el('span', { 'class': 'outcome-diff', text: t(diff < 0 ? 'outcome.less' : 'outcome.more', { n: Math.abs(diff) }) }) : null
    ];
  }

  // De kleur van een resultaat: met double bounce de kleur van double bounce.
  function outcomeColor(key) { return /-db$/.test(key) ? 'dbounce' : key; }

  // Stand van het vinkje "met double bounce" voor het item dat nu aan de
  // beurt is; bij een nieuwe draai staat het weer uit.
  var dbState = { id: null, on: false };

  // De resultaatknoppen van een item. Kan een trick met double bounce en
  // daarnaast geland of naar de foam pit, dan staat er een vinkje boven de
  // knoppen: aan = de knoppen rekenen met double bounce.
  //   currentKey  bij corrigeren: het resultaat dat er nu staat
  function outcomeButtons(item, onPick, currentKey) {
    var all = session.game.outcomesFor(item);
    function make(o, labelKey) {
      return button(outcomeParts(o, item.points, labelKey),
        'btn-outcome outcome-' + outcomeColor(o.key) + (currentKey === o.key ? ' is-current' : ''), function () { onPick(o.key); },
      { 'data-outcome': o.key });
    }
    if (!Game.dbToggle(all)) {
      return el('div', { 'class': 'outcomes' }, all.map(function (o) { return make(o); }));
    }

    var state;
    if (currentKey !== undefined) {
      var isDb = all.some(function (o) { return o.key === currentKey && o.db; });
      state = { on: isDb };
    } else {
      if (dbState.id !== item.id) { dbState = { id: item.id, on: false }; }
      state = dbState;
    }
    var holder = el('div', { 'class': 'outcomes-db' });
    function draw() {
      holder.innerHTML = '';
      holder.appendChild(toggle('db-toggle', state.on, t('play.dbToggle'), t('play.dbToggle.sub'), function () {
        state.on = !state.on;
        draw();
      }));
      var shown = all.filter(function (o) { return o.key === 'fail' || !!o.db === state.on; });
      holder.appendChild(el('div', { 'class': 'outcomes' + (state.on ? ' is-db' : '') }, shown.map(function (o) {
        return make(o, o.db ? o.base : null);
      })));
    }
    draw();
    return holder;
  }

  // Na een correctie: meestal alleen het scherm bijwerken. In Infinity kan een
  // correctie het spel beëindigen (laatste leven weg) of juist weer laten
  // doorlopen (het laatste leven was onterecht weg).
  function afterCorrection() {
    if (session.game.state.phase === 'done') { renderEnd(); }
    else if (!play) { renderPlay(); }
    else { updatePlay(); }
  }

  function openCorrection(afterChange) {
    var entry = session.game.lastEntry();
    if (!entry) { return; }
    openModal(t('correct.title'), [
      el('p', { 'class': 'modal-text', text: entryText(entry) }),
      outcomeButtons(entry.item, function (key) {
        session.game.correctLast(key);
        closeModal();
        afterChange();
      }, entry.outcome),
      button(t('common.cancel'), 'btn-ghost btn-wide', closeModal)
    ]);
  }

  /* ---------- Klikgeluid bij elke knop ---------- */

  // Verder en starten klinken omhoog, terug en stoppen omlaag, de rest is een
  // korte tik. De resultaatknoppen en het rad hebben hun eigen geluid.
  document.addEventListener('click', function (event) {
    var node = event.target && event.target.closest ? event.target.closest('button') : null;
    if (!node || node.disabled) { return; }
    var action = node.getAttribute('data-action') || '';
    if (node.classList.contains('btn-outcome') || action === 'spin' || action === 'hub') { return; }
    var label = node.textContent;
    var kind = 'tap';
    if (/^(start|next|unlock|again|add-player)$/.test(action) || node.classList.contains('btn-mode')) { kind = 'go'; }
    else if (/^(back|back-top|stop|confirm-stop|new-game)$/.test(action) || label === t('common.back') || label === t('common.cancel')) { kind = 'back'; }
    APP.Sound.unlock();
    APP.Sound.click(kind);
  }, true);

  /* ---------- Knoppen voor geluid en muziek ---------- */

  var AUDIO_ICONS = {
    sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" fill="currentColor"/>' +
      '<path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    music: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 17.5V6l10-2v11.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle cx="6.5" cy="17.5" r="2.6" fill="currentColor"/><circle cx="16.5" cy="15.5" r="2.6" fill="currentColor"/></svg>'
  };

  // Twee knoppen naast elkaar: geluidjes en achtergrondmuziek, elk apart aan
  // of uit. Uit = het pictogram doorgestreept. Geeft { list, refresh } terug;
  // `refresh` zet de knoppen naar de huidige stand. Zonder muziekbestand is
  // er alleen de knop voor geluid.
  function audioButtons() {
    var kinds = APP.Sound.hasMusic() ? ['sound', 'music'] : ['sound'];
    var nodes = {};
    function isOn(kind) { return kind === 'sound' ? APP.Sound.enabled : APP.Sound.music; }
    function refresh() {
      kinds.forEach(function (kind) {
        var on = isOn(kind);
        var label = t('play.' + kind + (on ? '.on' : '.off'));
        nodes[kind].className = 'btn btn-ghost btn-small btn-icon' + (on ? '' : ' is-off');
        nodes[kind].setAttribute('aria-pressed', on ? 'true' : 'false');
        nodes[kind].setAttribute('aria-label', label);
        nodes[kind].title = label;
      });
    }
    kinds.forEach(function (kind) {
      nodes[kind] = button('', 'btn-ghost btn-small btn-icon', function () {
        var on = !isOn(kind);
        if (kind === 'sound') { APP.Sound.enabled = on; } else { APP.Sound.music = on; }
        APP.Sound.unlock();
        // Laat horen dat het geluid weer aan staat.
        if (kind === 'sound' && on) { APP.Sound.click('tap'); }
        refresh();
      }, { 'data-action': kind });
      nodes[kind].innerHTML = '<span class="btn-icon-art">' + AUDIO_ICONS[kind] + '</span>';
      nodes[kind].appendChild(el('span', { 'class': 'btn-icon-label', text: t('audio.' + kind) }));
    });
    refresh();
    return { list: kinds.map(function (kind) { return nodes[kind]; }), refresh: refresh };
  }

  /* ---------- Toegangscode ---------- */

  // Het eerste scherm op een apparaat dat de code nog niet kent. De
  // tricklijst is dan nog versleuteld; met de juiste code opent js/access.js
  // hem, onthoudt het apparaat dat en start het spel. `blocked`: deze browser
  // kan de code niet controleren, dus er valt niets in te vullen.
  function renderGate(message, blocked) {
    var busy = false;
    var input = el('input', {
      'class': 'name-input code-input', type: 'text', inputmode: 'numeric', maxlength: '64',
      placeholder: t('gate.placeholder'), autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
      enterkeyhint: 'go', 'aria-label': t('gate.placeholder'), 'data-field': 'code', disabled: !!blocked
    });
    var go = button(t('common.next'), 'btn-accent btn-wide', submit, { 'data-action': 'unlock', disabled: !!blocked });
    function submit() {
      if (busy || blocked) { return; }
      if (!input.value.trim()) { input.focus(); return; }
      // De sleutel uitrekenen duurt bewust even: laat zien dat er iets gebeurt.
      busy = true;
      go.disabled = true;
      go.textContent = t('gate.busy');
      APP.Access.unlock(input.value).then(function (ok) {
        if (ok) { boot(); } else { renderGate(t('gate.wrong')); }
      });
    }
    input.addEventListener('keydown', function (event) { if (event.key === 'Enter') { event.preventDefault(); submit(); } });
    show(el('main', { 'class': 'screen screen-start screen-gate' }, [
      el('h1', { 'class': 'logo', text: t('app.title') }),
      el('p', { 'class': 'tagline', text: t('app.tagline') }),
      el('section', { 'class': 'card' }, [
        el('h2', { text: t('gate.title') }),
        el('p', { 'class': 'hint', text: t('gate.hint') }),
        input,
        message ? el('p', { 'class': 'hint hint-warn', 'data-info': 'gate-error', role: 'alert', text: message }) : null,
        go
      ])
    ]));
    if (!blocked) { input.focus(); }
  }

  /* ---------- Startscherm ---------- */

  function renderStart() {
    session.game = null;
    function choose(mode) {
      session.mode = mode;
      if (mode === 'multi') { renderPlayers(); }
      else if (mode === 'infinity') { renderInfinity(); }
      else if (mode === 'series') { renderSeries(); }
      else { renderSetup(); }
    }
    var quota = cfg.series.quota;
    show(el('main', { 'class': 'screen screen-start' }, [
      el('h1', { 'class': 'logo', text: t('app.title') }),
      el('p', { 'class': 'tagline', text: t('app.tagline') }),
      el('div', { 'class': 'mode-buttons' }, [
        button([el('strong', { text: t('start.series') }), el('small', { text: t('start.series.sub', { tricks: quota.trick, combos: quota.combo }) })],
          'btn-mode', function () { choose('series'); }, { 'data-mode': 'series' }),
        button([el('strong', { text: t('start.single') }), el('small', { text: t('start.single.sub') })],
          'btn-mode', function () { choose('single'); }, { 'data-mode': 'single' }),
        button([el('strong', { text: t('start.multi') }), el('small', { text: t('start.multi.sub') })],
          'btn-mode', function () { choose('multi'); }, { 'data-mode': 'multi' }),
        button([el('strong', { text: t('start.infinity') }), el('small', { text: t('start.infinity.sub') })],
          'btn-mode', function () { choose('infinity'); }, { 'data-mode': 'infinity' })
      ]),
      button(t('start.settings'), 'btn-ghost btn-settings', renderSettings, { 'data-action': 'settings' }),
      button(t('start.rules'), 'btn-ghost btn-settings', renderRules, { 'data-action': 'rules' }),
      el('div', { 'class': 'audio-row' }, audioButtons().list),
      sampleBadge()
    ]));
  }

  /* ---------- Instellingen: hoeveel elke knop oplevert ---------- */

  function choiceLabel(group, value, percent) {
    var n = percent ? Math.round(value * 100) : value;
    var key = 'settings.' + group + '.' + n;
    return APP.hasText(key) ? t(key) : t('settings.' + group + '.other', { n: n });
  }

  function renderSettings() {
    var scroll = window.scrollY;
    var values = APP.Settings.get();
    var choices = cfg.adjustmentChoices;
    var samplePoints = data.points === null || data.points === undefined ? 10 : data.points;
    // Een voorbeelditem waarbij elke knop mag, om de uitkomst te laten zien.
    var sample = { name: '', bounce: 'ndb', points: samplePoints, landingBonus: true, foamPenalty: true, doubleBouncePenalty: true };
    // En een voor de knop "NDB uitgevoerd": die staat alleen bij een DB-item.
    var sampleDb = dbSample(samplePoints);

    function change(kind, changes) {
      APP.Settings.update(kind, changes);
      renderSettings();
    }

    function card(kind) {
      var v = values[kind];
      var bonus = kind === 'landed' || kind === 'ndb';
      var otherMode = bonus ? 'times' : 'part';       // de rekenwijze naast "vast aantal"
      var list = bonus ? choices.times : choices.part;
      var fixedWord = bonus ? 'bonus' : 'penalty';

      var modes = el('div', { 'class': 'segmented' }, [otherMode, 'fixed'].map(function (mode) {
        var label = mode === 'fixed' ? t('settings.mode.fixed.' + fixedWord) : t('settings.mode.' + mode);
        return button(label, 'btn-segment' + (v.mode === mode ? ' is-selected' : ''), function () { change(kind, { mode: mode }); },
          { 'data-mode-choice': mode, 'aria-pressed': v.mode === mode ? 'true' : 'false' });
      }));

      var control;
      if (v.mode === 'fixed') {
        control = stepper(t('settings.fixed.' + fixedWord), v.fixed, 0, choices.maxFixed,
          function (value) { change(kind, { fixed: value }); }, kind + '-fixed');
      } else {
        // Staat er een waarde in die niet (meer) in de keuzelijst staat, toon die dan ook.
        var options = list.indexOf(v[otherMode]) === -1 ? list.concat([v[otherMode]]) : list;
        control = el('div', { 'class': 'choice-row' }, options.map(function (value) {
          var changes = {}; changes[otherMode] = value;
          return button(choiceLabel(otherMode, value, !bonus), 'btn-choice' + (v[otherMode] === value ? ' is-selected' : ''),
            function () { change(kind, changes); },
            { 'data-value': String(value), 'aria-pressed': v[otherMode] === value ? 'true' : 'false' });
        }));
      }

      var result = Game.pointsFor(kind === 'ndb' ? sampleDb : sample, kind,
        { adjustments: values, allowDoubleBounce: true, ndbBonusFor: cfg.rules.ndbBonusFor });
      return el('section', { 'class': 'card', 'data-adjust': kind }, [
        el('h2', { 'class': 'adjust-title adjust-' + kind, text: outcomeLabel(kind) }),
        modes,
        control,
        el('p', { 'class': 'hint example', text: t('settings.example', { points: samplePoints, result: t('play.points', { n: result }) }) })
      ]);
    }

    show(el('main', { 'class': 'screen screen-settings' }, [
      el('h1', { 'class': 'screen-title', text: t('settings.title') }),
      el('p', { 'class': 'hint', text: t('settings.intro') }),
      card('dbounce'),
      card('foam'),
      card('landed'),
      sampleDb ? card('ndb') : null,
      el('p', { 'class': 'hint' + (APP.Settings.isStored() ? '' : ' hint-warn'), 'data-stored': APP.Settings.isStored() ? 'yes' : 'no',
        text: t(APP.Settings.isStored() ? 'settings.stored' : 'settings.notStored') }),
      el('div', { 'class': 'nav-row' }, [
        button(t('common.back'), 'btn-accent btn-grow', renderStart, { 'data-action': 'back' }),
        button(t('settings.reset'), 'btn-ghost', function () { APP.Settings.reset(); renderSettings(); }, { 'data-action': 'reset' })
      ])
    ]));
    window.scrollTo(0, scroll);
  }

  /* ---------- Spelregels ---------- */

  // Zelfde inhoud en volgorde als de spelregels-PDF (map spelregels/).
  // Alle teksten staan in texts.js onder 'rules.'; getallen als het aantal
  // spelers en de punten komen uit de instellingen, zodat ze altijd kloppen.
  function renderRules() {
    var points = data.points === null || data.points === undefined ? 10 : data.points;
    var cats = data.categories;
    var vars = {
      points: points,
      min: cfg.limits.minPlayers,
      max: cfg.limits.maxPlayers,
      visible: cfg.defaults.trick.visible,
      execute: cfg.defaults.trick.execute,
      first: cats[0].name,
      last: cats[cats.length - 1].name,
      tricks: cfg.series.quota.trick,
      combos: cfg.series.quota.combo,
      foam: cfg.series.minFoam
    };
    // Een voorbeelditem waarbij elke knop mag: zo tonen de tegels wat de
    // knoppen met de instellingen van dit apparaat opleveren.
    var sample = { name: '', bounce: 'ndb', points: points, landingBonus: true, foamPenalty: true, doubleBouncePenalty: true };
    // De varianten met double bounce (geland, foam pit) staan er niet los bij:
    // de tekst bij double bounce legt ze uit.
    var outcomes = Game.outcomesFor(sample, scoringFor(true)).filter(function (o) { return !o.db || o.base === 'done'; });
    // De bonus voor een DB-combo zonder double bounce hoort erbij, na "Geland".
    var sampleDb = dbSample(points);
    if (sampleDb) {
      Game.outcomesFor(sampleDb, scoringFor(true)).forEach(function (o) {
        if (o.key === 'ndb') { outcomes.splice(3, 0, o); }
      });
    }
    var hasDb = dbReady('trick') || dbReady('combo');
    // De extra plekken: een lijst die nog leeg is krijgt "komt binnenkort".
    var placeTerms = Game.extraPlaces.map(function (place) {
      var have = Game.placeCounts(data, place);
      return el('div', { 'class': 'rules-term is-' + place }, [
        el('b', { text: t('place.' + place) }),
        el('p', { text: t('rules.places.' + place) + (have.trick + have.combo ? '' : ' ' + t('rules.places.soon')) })
      ]);
    });

    function card(titleKey, children) {
      return el('section', { 'class': 'card rules-card' }, [el('h2', { text: t(titleKey) })].concat(children));
    }
    function bullets(prefix, count) {
      var items = [];
      for (var i = 1; i <= count; i++) { items.push(el('li', { text: t(prefix + i, vars) })); }
      return el('ul', { 'class': 'rules-list' }, items);
    }
    function term(prefix, extraClass, extraText) {
      return el('div', { 'class': 'rules-term' + (extraClass ? ' ' + extraClass : '') }, [
        el('b', { text: t(prefix + '.t') }),
        el('p', { text: t(prefix + '.b', vars) + (extraText || '') })
      ]);
    }

    var steps = [];
    for (var s = 1; s <= 6; s++) {
      steps.push(el('li', {}, [el('div', {}, [
        el('b', { text: t('rules.play.' + s + '.t') }),
        el('span', { text: t('rules.play.' + s + '.b') })
      ])]));
    }

    var outcomeRows = outcomes.map(function (o) {
      return el('div', { 'class': 'rules-outcome' }, [
        el('div', { 'class': 'rules-tile outcome-' + o.key }, outcomeParts(o, points)),
        el('div', { 'class': 'rules-text' }, [
          el('b', { text: t('rules.points.' + o.key + '.t') }),
          el('span', { text: t('rules.points.' + o.key + '.b', vars) })
        ])
      ]);
    });

    // De drie manieren om je pogingen te gebruiken.
    var ways = [['set', 'set', 'real'], ['set', 'real', 'real'], ['real', 'real']].map(function (sequence, index) {
      var pills = [];
      sequence.forEach(function (kind, i) {
        if (i) { pills.push(el('i', { text: '→', 'aria-hidden': 'true' })); }
        pills.push(el('span', { 'class': 'rules-pill' + (kind === 'real' ? ' is-real' : ''), text: t('rules.attempts.' + kind + '.t') }));
      });
      return el('div', { 'class': 'rules-way' }, [
        el('div', { 'class': 'rules-pills' }, pills),
        el('span', { text: t('rules.attempts.way.' + (index + 1)) })
      ]);
    });

    show(el('main', { 'class': 'screen screen-rules' }, [
      el('div', { 'class': 'rules-head' }, [
        el('h1', { 'class': 'screen-title', text: t('rules.title') }),
        button(t('common.back'), 'btn-ghost btn-small', renderStart, { 'data-action': 'back-top' })
      ]),
      el('p', { 'class': 'rules-lead', text: t('rules.lead', vars) }),
      card('rules.play.title', [el('ol', { 'class': 'rules-steps' }, steps)]),
      card('rules.levels.title', [
        el('div', { 'class': 'rules-levels' }, cats.map(function (c) { return levelChip(c.id); })),
        el('p', { text: t('rules.levels.a') }),
        el('p', { 'class': 'rules-strong', text: t('rules.levels.b', vars) })
      ]),
      card('rules.rounds.title', [bullets('rules.rounds.', 3)]),
      card('rules.points.title', outcomeRows.concat([el('p', { 'class': 'rules-note', text: t('rules.points.note') })])),
      card('rules.terms.title', [el('div', { 'class': 'rules-terms' }, [
        term('rules.terms.trick'),
        term('rules.terms.combo'),
        term('rules.terms.ndb'),
        term('rules.terms.db', 'is-db', hasDb ? '' : ' ' + t('rules.terms.db.soon'))
      ])]),
      card('rules.places.title', [
        el('p', { text: t('rules.places.intro', vars) }),
        el('div', { 'class': 'rules-terms' }, placeTerms),
        bullets('rules.places.', 3)
      ]),
      card('rules.series.title', [bullets('rules.series.', 5)]),
      card('rules.multi.title', [bullets('rules.multi.', 4)]),
      card('rules.infinity.title', [bullets('rules.infinity.', 4)]),
      card('rules.attempts.title', [
        el('p', { text: t('rules.attempts.intro') }),
        el('div', { 'class': 'rules-terms' }, [term('rules.attempts.set'), term('rules.attempts.real', 'is-real')]),
        el('p', { 'class': 'rules-strong', text: t('rules.attempts.ways') }),
        el('div', { 'class': 'rules-ways' }, ways),
        el('p', { 'class': 'rules-note', text: t('rules.attempts.note') })
      ]),
      card('rules.inside.title', [bullets('rules.inside.', 4)]),
      card('rules.tips.title', [bullets('rules.tips.', 4)]),
      el('div', { 'class': 'nav-row' }, [
        button(t('common.back'), 'btn-accent btn-grow', renderStart, { 'data-action': 'back' })
      ])
    ]));
  }

  /* ---------- Spelers (multiplayer): naam en level per speler ---------- */

  // Een rij levelknoppen in de levelkleuren. `onPick` krijgt het id.
  function levelPicker(selectedId, onPick) {
    return el('div', { 'class': 'category-grid level-picker' }, data.categories.map(function (c) {
      return button([el('strong', { text: c.name })],
        'btn-category' + (c.id === selectedId ? ' is-selected' : ''), function () { onPick(c.id); },
        { 'data-level': c.id, 'aria-pressed': c.id === selectedId ? 'true' : 'false', vars: { '--level': c.color } });
    }));
  }

  function renderPlayers(message, keepFocus, draft) {
    var limits = cfg.limits;
    if (!session.newPlayerLevel) { session.newPlayerLevel = data.categories[0].id; }
    var input = el('input', {
      'class': 'name-input', type: 'text', maxlength: String(limits.maxNameLength),
      placeholder: t('players.placeholder'), autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'done',
      'aria-label': t('players.placeholder')
    });

    function add() {
      var name = input.value.replace(/\s+/g, ' ').trim();
      if (!name) { input.focus(); return; }
      if (session.players.length >= limits.maxPlayers) { renderPlayers(t('players.max', { n: limits.maxPlayers }), true); return; }
      var exists = session.players.some(function (p) { return p.name.toLowerCase() === name.toLowerCase(); });
      if (exists) { renderPlayers(t('players.duplicate'), true, name); return; }
      session.players.push({ name: name, categoryId: session.newPlayerLevel });
      renderPlayers(null, true);
    }

    function changeLevel(player) {
      openModal(t('players.level.title', { name: player.name }), [
        levelPicker(player.categoryId, function (id) {
          player.categoryId = id;
          closeModal();
          renderPlayers();
        }),
        button(t('common.cancel'), 'btn-ghost btn-wide', closeModal)
      ]);
    }

    input.addEventListener('keydown', function (event) { if (event.key === 'Enter') { event.preventDefault(); add(); } });

    var list = session.players.length
      ? el('ol', { 'class': 'player-list' }, session.players.map(function (player, index) {
          var level = category(player.categoryId);
          return el('li', { 'data-player-row': String(index) }, [
            el('span', { 'class': 'player-number', text: String(index + 1) }),
            el('span', { 'class': 'player-name', text: player.name }),
            button(level.name, 'btn-level', function () { changeLevel(player); }, {
              'data-action': 'change-level', vars: { '--level': level.color },
              'aria-label': t('players.level.change', { name: player.name, category: level.name })
            }),
            button('×', 'btn-remove', function () {
              session.players.splice(index, 1);
              renderPlayers();
            }, { 'aria-label': t('players.remove', { name: player.name }) })
          ]);
        }))
      : el('p', { 'class': 'hint', text: t('players.empty') });

    var enough = session.players.length >= limits.minPlayers;
    var hint = message || (enough ? t('players.order') : t('players.min', { n: limits.minPlayers }));

    show(el('main', { 'class': 'screen screen-players' }, [
      el('h1', { 'class': 'screen-title', text: t('players.title') }),
      el('section', { 'class': 'card' }, [
        input,
        el('p', { 'class': 'hint', text: t('players.level') }),
        levelPicker(session.newPlayerLevel, function (id) {
          var typed = input.value;
          session.newPlayerLevel = id;
          renderPlayers(null, true, typed);
        }),
        button(t('players.add'), 'btn-accent btn-wide', add, { 'data-action': 'add-player' })
      ]),
      list,
      el('p', { 'class': 'hint' + (message ? ' hint-warn' : ''), text: hint }),
      el('div', { 'class': 'nav-row' }, [
        button(t('common.back'), 'btn-ghost', renderStart),
        button(t('common.next'), 'btn-accent btn-grow', renderSetup, { disabled: !enough, 'data-action': 'next' })
      ])
    ]));
    if (draft) { input.value = draft; }
    if (keepFocus) { input.focus(); }
  }

  /* ---------- Spel instellen ---------- */

  // Wie er meespeelt, elk met zijn level. Singleplayer is één naamloze speler.
  function gamePlayers() {
    if (session.mode === 'multi') {
      return session.players.map(function (p) { return { name: p.name, categoryId: p.categoryId }; });
    }
    return [{ name: '', categoryId: session.categoryId }];
  }

  // Een rondesoort met DB is nog niet te kiezen zolang er van de DB-items van
  // die soort nog geen rad te maken is (in geen enkel level genoeg items).
  // Zodra de lijst gevuld is gaat de optie vanzelf aan.
  function dbReady(kind) { return Game.dbReady(data, kind, cfg.limits.minWheelItems); }

  function comingSoon(type) {
    return type.bounce.indexOf('db') !== -1 && !dbReady(type.kind);
  }

  // De extra plekken (vloer, freerun / parkour) die aangevinkt zijn en
  // waarvoor de lijst ook echt items heeft.
  function activePlaces() {
    var wanted = session.desired.places || {};
    return Game.extraPlaces.filter(function (place) {
      var n = Game.placeCounts(data, place);
      return !!wanted[place] && n.trick + n.combo > 0;
    });
  }

  // Wat een level te bieden heeft met de huidige keuzes: de lijsten die al
  // te spelen zijn, plus de extra plekken die aan staan.
  function levelCounts(categoryId, places) {
    var out = {};
    ['trick', 'combo'].forEach(function (kind) {
      out[kind] = Game.counts(data, categoryId, dbReady(kind) ? ['ndb', 'db'] : ['ndb'], places)[kind];
    });
    return out;
  }

  // Een vinkje op het instelscherm. `soon`: tekst voor een optie die nog niet
  // te kiezen is ("komt binnenkort").
  function toggle(name, on, title, sub, onClick, soon) {
    var checked = on && !soon;
    return button([
      el('span', { 'class': 'check', 'aria-hidden': 'true', text: checked ? '✓' : '' }),
      el('span', { 'class': 'toggle-text' }, [
        el('strong', { text: title }),
        el('small', { text: soon || sub })
      ])
    ], 'btn-toggle' + (checked ? ' is-on' : '') + (soon ? ' is-soon' : ''), soon ? function () {} : onClick, {
      'data-action': name, role: 'checkbox', 'aria-checked': checked ? 'true' : 'false',
      disabled: !!soon, title: soon || null
    });
  }

  function levelNames(ids) { return ids.map(function (id) { return category(id).name; }).join(', '); }

  // De levelkeuze voor één speler, met per level wat er te spelen valt.
  // `countsFor` geeft voor een level { trick, combo } terug.
  function levelCard(countsFor, rerender) {
    return el('section', { 'class': 'card' }, [
      el('h2', { text: t('setup.category') }),
      el('div', { 'class': 'category-grid' }, data.categories.map(function (c) {
        var n = countsFor(c.id);
        return button([
          el('strong', { text: c.name }),
          el('small', { text: t('setup.category.count', { tricks: n.trick, combos: n.combo }) })
        ], 'btn-category' + (c.id === session.categoryId ? ' is-selected' : ''), function () {
          session.categoryId = c.id;
          rerender();
        }, { 'data-category': c.id, 'aria-pressed': c.id === session.categoryId ? 'true' : 'false', vars: { '--level': c.color } });
      }))
    ]);
  }

  // De kaart "Wat doet er mee?": double bounce en per extra plek een vinkje
  // (doen de tricks van die lijst mee?). Is een lijst nog leeg, dan staat het
  // vinkje er wel maar is het niet te kiezen. Geeft { card, notes } terug;
  // de notes melden levels die voor een aangevinkte plek niets hebben.
  //   levelIds  de levels die meedoen
  //   kinds     de soorten die gespeeld kunnen worden: 'trick' en/of 'combo'
  //   rerender  tekent het scherm opnieuw na een wijziging
  function optionsCard(levelIds, kinds, rerender) {
    var desired = session.desired;
    var allow = !!desired.allowDoubleBounce;
    var toggles = [toggle('allow-db', allow, t('setup.allowDb'), t('setup.allowDb.sub'), function () {
      desired.allowDoubleBounce = !allow;
      rerender();
    })];
    if (!desired.places) { desired.places = {}; }
    var notes = [];
    Game.extraPlaces.forEach(function (place) {
      var have = Game.placeCounts(data, place);
      var on = !!desired.places[place];
      var soon = have.trick + have.combo === 0 ? t('setup.rounds.soon') : null;
      var sub = t('setup.place.sub.' + (have.trick && have.combo ? 'both' : (have.combo ? 'combo' : 'trick')));
      toggles.push(toggle('place-' + place, on, t('setup.place.' + place), sub, function () {
        desired.places[place] = !on;
        rerender();
      }, soon));
      if (!on || soon) { return; }
      // Een level zonder items van deze plek krijgt ze ook niet op het rad.
      kinds.forEach(function (kind) {
        if (!have[kind]) { return; }
        var without = levelIds.filter(function (id) { return !(have.byLevel[id] && have.byLevel[id][kind]); });
        if (without.length) {
          notes.push(t('setup.note.placeNone.' + kind, { place: t('place.' + place), category: levelNames(without) }));
        }
      });
    });
    return {
      card: el('section', { 'class': 'card', 'data-card': 'options' }, [
        el('h2', { text: t('setup.options') }),
        el('p', { 'class': 'hint', text: t('setup.options.hint') }),
        el('div', { 'class': 'toggle-list' }, toggles)
      ]),
      notes: notes
    };
  }

  // De meldingen van fitSettings als tekst.
  function fitNotes(fit) {
    return fit.notes.map(function (note) {
      if (note.key === 'noRounds') { return t('setup.note.noRounds'); }
      return t('setup.note.' + note.key, {
        type: t('round.' + note.type), category: levelNames(note.levels), n: note.n, visible: note.visible, execute: note.execute
      });
    });
  }

  function renderSetup() {
    var scroll = window.scrollY;
    var multi = session.mode === 'multi';
    if (!session.categoryId) { session.categoryId = data.categories[0].id; }
    var desired = session.desired;
    var players = gamePlayers();
    var places = activePlaces();

    // De levels die meedoen, met per level wat er per rondesoort beschikbaar is.
    var levels = [];
    players.forEach(function (p) {
      var found = null;
      levels.forEach(function (level) { if (level.id === p.categoryId) { found = level; } });
      if (found) { found.players += 1; return; }
      levels.push({ id: p.categoryId, players: 1, pools: Game.poolCounts(data, p.categoryId, cfg.roundTypes, places) });
    });
    // Valt een vak voor iedereen weg, dan moet het rad groot genoeg zijn voor
    // alle spelers van dat level.
    levels.forEach(function (level) { level.sharing = cfg.rules.usedItemBlocks === 'everyone' ? level.players : 1; });

    // Rondesoorten die nog niet te kiezen zijn tellen niet mee.
    var wanted = { rounds: {}, trick: desired.trick, combo: desired.combo };
    cfg.roundTypes.forEach(function (type) { wanted.rounds[type.id] = comingSoon(type) ? 0 : (desired.rounds[type.id] || 0); });
    var fit = Game.fitSettings(wanted, levels, cfg.roundTypes, cfg.limits);

    function change(apply) {
      return function (value) { apply(value); renderSetup(); };
    }

    // Bovenaan: het level (singleplayer) of de spelers met hun level (multiplayer).
    var who;
    if (multi) {
      who = el('section', { 'class': 'card' }, [
        el('h2', { text: t('setup.players') }),
        el('ul', { 'class': 'setup-players' }, players.map(function (p) {
          return el('li', {}, [el('span', { 'class': 'score-name', text: p.name }), levelChip(p.categoryId)]);
        })),
        el('p', { 'class': 'hint', text: t('setup.players.hint') })
      ]);
    } else {
      who = levelCard(function (id) { return levelCounts(id, places); }, renderSetup);
    }

    // Zes tellers: per rondesoort het aantal rondes.
    var roundSteppers = fit.rounds.map(function (round) {
      var id = round.type.id;
      if (comingSoon(round.type)) {
        return stepper(t('round.' + id), 0, 0, 0, function () {}, 'round-' + id, null, t('setup.rounds.soon'));
      }
      var sub;
      if (round.emptyLevels.length) { sub = t('setup.rounds.empty', { category: levelNames(round.emptyLevels) }); }
      else if (levels.length > 1) { sub = t('setup.rounds.smallest', { n: round.available, category: category(round.smallestLevel).name }); }
      else { sub = t('setup.rounds.available', { n: round.available }); }
      return stepper(t('round.' + id), round.count, 0, round.max,
        change(function (v) { desired.rounds[id] = v; }), 'round-' + id, sub);
    });

    function wheelBlock(kind, title) {
      var w = fit[kind];
      return el('section', { 'class': 'card' + (w.active ? '' : ' is-off') }, [
        el('h2', { text: title }),
        stepper(t('setup.visible.' + kind), w.visible, w.min, w.max,
          change(function (v) { desired[kind].visible = v; if (desired[kind].execute > v) { desired[kind].execute = v; } }),
          kind + '-visible'),
        stepper(t('setup.execute'), w.execute, Math.min(1, w.visible), w.maxExecute,
          change(function (v) { desired[kind].execute = v; }), kind + '-execute')
      ]);
    }

    var options = optionsCard(levels.map(function (level) { return level.id; }), ['trick', 'combo'], renderSetup);
    var notes = fitNotes(fit).concat(options.notes);

    show(el('main', { 'class': 'screen screen-setup' }, [
      el('h1', { 'class': 'screen-title', text: t('setup.title') }),
      who,
      el('section', { 'class': 'card' }, [
        el('h2', { text: t('setup.rounds') }),
        el('p', { 'class': 'hint', text: t('setup.rounds.hint') })
      ].concat(roundSteppers)),
      wheelBlock('trick', t('setup.trickWheel')),
      wheelBlock('combo', t('setup.comboWheel')),
      options.card,
      el('div', { 'class': 'setup-notes' }, notes.map(function (text) { return el('p', { 'class': 'hint hint-warn', text: text }); })),
      el('p', { 'class': 'hint summary', text: t('setup.summary', { tricks: fit.totals.trick, combos: fit.totals.combo }) }),
      el('div', { 'class': 'nav-row' }, [
        button(t('common.back'), 'btn-ghost', function () { if (multi) { renderPlayers(); } else { renderStart(); } }),
        button(t('setup.start'), 'btn-accent btn-grow', function () { startGame(fit); }, { disabled: !fit.canStart, 'data-action': 'start' })
      ]),
      sampleBadge()
    ]));
    window.scrollTo(0, scroll);
  }

  /* ---------- Infinity instellen ---------- */

  // Wat er met de huidige keuzes gespeeld wordt: de soort rad, de extra
  // plekken en de instellingen passend gemaakt bij het gekozen level.
  function infinitySetup() {
    if (!session.categoryId) { session.categoryId = data.categories[0].id; }
    var inf = session.infinity;
    var places = activePlaces();
    var type = cfg.infinity.types[0];
    cfg.infinity.types.forEach(function (candidate) { if (candidate.id === inf.type) { type = candidate; } });
    var level = { id: session.categoryId, players: 1, sharing: 1, pools: Game.poolCounts(data, session.categoryId, [type], places) };
    var wanted = { rounds: {} };
    wanted.rounds[type.id] = 1;
    wanted[type.kind] = { visible: inf.visible, execute: inf.execute };
    var fit = Game.fitSettings(wanted, [level], [type], cfg.limits);
    return { type: type, places: places, fit: fit, wheel: fit[type.kind], lives: Math.max(1, Math.min(cfg.infinity.maxLives, inf.lives)) };
  }

  function renderInfinity() {
    var scroll = window.scrollY;
    var inf = session.infinity;
    var setup = infinitySetup();
    var w = setup.wheel;

    function change(apply) {
      return function (value) { apply(value); renderInfinity(); };
    }

    // Tricks, combo's of door elkaar; eronder hoeveel het level ervan heeft.
    var typeButtons = cfg.infinity.types.map(function (type) {
      var selected = type.id === setup.type.id;
      return button(t('infinity.kind.' + type.id), 'btn-segment' + (selected ? ' is-selected' : ''), function () {
        inf.type = type.id;
        renderInfinity();
      }, { 'data-type': type.id, 'aria-pressed': selected ? 'true' : 'false' });
    });
    var available = setup.fit.rounds[0].available;

    // Voor de vinkjes: welke soorten er op het rad kunnen komen.
    var kinds = setup.type.kind === 'any' ? ['trick', 'combo'] : [setup.type.kind];
    var options = optionsCard([session.categoryId], kinds, renderInfinity);
    var notes = fitNotes(setup.fit).filter(function (text) { return text !== t('setup.note.noRounds'); }).concat(options.notes);

    show(el('main', { 'class': 'screen screen-setup screen-infinity' }, [
      el('h1', { 'class': 'screen-title', text: t('infinity.title') }),
      el('p', { 'class': 'hint', text: t('infinity.intro') }),
      levelCard(function (id) { return levelCounts(id, setup.places); }, renderInfinity),
      el('section', { 'class': 'card' }, [
        el('h2', { text: t('infinity.type') }),
        el('div', { 'class': 'segmented segmented-3' }, typeButtons),
        el('p', { 'class': 'hint', 'data-info': 'available', text: t('infinity.available', { n: available }) })
      ]),
      el('section', { 'class': 'card' }, [
        el('h2', { text: t('infinity.lives.title') }),
        stepper(t('infinity.lives'), setup.lives, 1, cfg.infinity.maxLives, change(function (v) { inf.lives = v; }), 'inf-lives'),
        el('p', { 'class': 'hint', text: t('infinity.lives.hint') })
      ]),
      el('section', { 'class': 'card' + (setup.fit.canStart ? '' : ' is-off') }, [
        el('h2', { text: t('infinity.wheel') }),
        stepper(t('infinity.visible'), w.visible, w.min, w.max,
          change(function (v) { inf.visible = v; if (inf.execute > v) { inf.execute = v; } }), 'inf-visible'),
        stepper(t('infinity.execute'), w.execute, Math.min(1, w.visible), w.maxExecute,
          change(function (v) { inf.execute = v; }), 'inf-execute'),
        el('p', { 'class': 'hint', text: t('infinity.wheel.hint') })
      ]),
      options.card,
      el('div', { 'class': 'setup-notes' }, notes.map(function (text) { return el('p', { 'class': 'hint hint-warn', text: text }); })),
      el('div', { 'class': 'nav-row' }, [
        button(t('common.back'), 'btn-ghost', renderStart),
        button(t('setup.start'), 'btn-accent btn-grow', startInfinity, { disabled: !setup.fit.canStart, 'data-action': 'start' })
      ])
    ]));
    window.scrollTo(0, scroll);
  }

  function startInfinity() {
    var setup = infinitySetup();
    if (!setup.fit.canStart) { renderInfinity(); return; }
    var round = setup.fit.rounds[0];
    session.mode = 'infinity';
    session.game = Game.create({
      data: data,
      players: gamePlayers(),
      // Het voorbeeld voor elke ronde; het spel maakt er steeds een bij.
      rounds: [{ type: round.type, count: 1, execute: round.execute, visibleByLevel: round.visibleByLevel }],
      endless: { lives: setup.lives },
      scoring: scoringFor(!!session.desired.allowDoubleBounce),
      places: setup.places,
      rules: cfg.rules
    });
    APP.Sound.unlock();
    keepAwake();
    renderPlay();
  }

  /* ---------- De spelvorm van de serie instellen ---------- */

  // Wat er met de huidige vinkjes op het rad van de serie komt.
  //   rows    per onderdeel: hoeveel het gekozen level ervan heeft, of de
  //           lijst al gevuld is en of het meedoet
  //   active  de onderdelen die meedoen (aangevinkt en in dit level gevuld)
  //   chosen  alles wat aangevinkt is, ook wat dit level niet heeft
  //   plan    hoeveel tricks en combo's er op het rad staan en hoeveel je er
  //           uitvoert (Game.seriesPlan)
  function seriesSetup() {
    if (!session.categoryId) { session.categoryId = data.categories[0].id; }
    var wanted = session.series.parts;
    var rows = cfg.series.parts.map(function (part) {
      var n = Game.partCount(data, part, session.categoryId);
      return { part: part, n: n, filled: Game.partFilled(data, part), on: !!wanted[part.id] && n.trick + n.combo > 0 };
    });
    var active = rows.filter(function (row) { return row.on; }).map(function (row) { return row.part; });
    // Het plan rekent met alles wat aangevinkt is, ook wat dit level niet
    // heeft: zo is te zien of andere levels dezelfde bonussen krijgen.
    var chosen = seriesWanted();
    var plan = Game.seriesPlan(data, session.categoryId, chosen, cfg.series, scoringFor(!!session.desired.allowDoubleBounce));
    return { rows: rows, active: active, chosen: chosen, plan: plan, canStart: plan.total >= cfg.limits.minWheelItems };
  }

  // De onderdelen die aangevinkt zijn, los van het gekozen level.
  function seriesWanted() {
    return cfg.series.parts.filter(function (part) { return !!session.series.parts[part.id]; });
  }

  // Wat er in dit spel hoogstens te halen is, en welk deel daarvan bonus is.
  function seriesMaxText(plan) {
    var points = data.points === null || data.points === undefined ? 10 : data.points;
    var base = plan.total * points;
    var bonus = plan.classes.filter(function (group) { return group.bonus !== 'plain' && group.execute > 0; });
    if (!bonus.length) { return t('series.max.plain', { max: base }); }
    return t('series.max.bonus', {
      max: base + plan.bonusPoints, base: base, extra: plan.bonusPoints,
      list: bonus.map(function (group) {
        return t('series.max.' + group.kind + (group.execute === 1 ? '.one' : ''), { n: group.execute, bonus: outcomeLabel(group.bonus) });
      }).join(', ')
    });
  }

  function renderSeries() {
    var scroll = window.scrollY;
    var setup = seriesSetup();
    var plan = setup.plan;
    var quota = cfg.series.quota;
    var level = category(session.categoryId);
    var wanted = seriesWanted();

    // Per onderdeel een vinkje, met hoeveel het gekozen level ervan heeft.
    var toggles = setup.rows.map(function (row) {
      var id = row.part.id;
      var sub = row.n.trick && row.n.combo
        ? t('setup.category.count', { tricks: row.n.trick, combos: row.n.combo })
        : t('series.part.count', { n: row.n.trick + row.n.combo });
      var soon = null;
      if (!row.filled) { soon = t('setup.rounds.soon'); }
      else if (row.n.trick + row.n.combo === 0) { soon = t('series.part.none', { category: level.name }); }
      return toggle('part-' + id, !!session.series.parts[id], t('series.part.' + id), sub, function () {
        session.series.parts[id] = !session.series.parts[id];
        renderSeries();
      }, soon);
    });

    var notes = [];
    if (plan.total === 0) {
      notes.push(t('series.note.none'));
    } else {
      ['trick', 'combo'].forEach(function (kind) {
        // Te weinig om uit te voeren, of alleen te weinig om het rad te vullen.
        if (plan[kind] < quota[kind]) {
          notes.push(t('series.note.short.' + kind, { category: level.name, n: plan.have[kind], execute: plan[kind], quota: quota[kind] }));
        } else if (plan.show[kind] < cfg.series.wheel[kind]) {
          notes.push(t('series.note.fewer.' + kind, { category: level.name, n: plan.have[kind], wheel: cfg.series.wheel[kind] }));
        }
      });
      if (plan.trick > 0 && plan.foam < cfg.series.minFoam) {
        notes.push(plan.foamHave === 0
          ? t('series.note.foam.none', { min: cfg.series.minFoam })
          : t('series.note.foam.short', { category: level.name, n: plan.foamHave, min: cfg.series.minFoam }));
      }
      // Eerlijke bonussen: krijgt niet elk level evenveel items met een
      // bonus, dan kan nog niet iedereen even hoog eindigen.
      plan.classes.forEach(function (group) {
        if (!group.byLevel) { return; }
        var other = data.categories.filter(function (c) { return group.byLevel[c.id] !== group.execute; });
        if (!other.length) { return; }
        notes.push(t('series.note.bonus.' + group.kind, {
          bonus: outcomeLabel(group.bonus), category: level.name, n: group.execute,
          others: other.map(function (c) { return c.name + ' ' + group.byLevel[c.id]; }).join(', ')
        }));
      });
    }

    var allow = !!session.desired.allowDoubleBounce;

    show(el('main', { 'class': 'screen screen-setup screen-series' }, [
      el('h1', { 'class': 'screen-title', text: t('series.title') }),
      el('p', { 'class': 'hint', text: t('series.intro', { tricks: quota.trick, combos: quota.combo, total: quota.trick + quota.combo }) }),
      levelCard(function (id) {
        var have = Game.seriesPlan(data, id, wanted, cfg.series, scoringFor(!!session.desired.allowDoubleBounce)).have;
        return { trick: have.trick, combo: have.combo };
      }, renderSeries),
      el('section', { 'class': 'card', 'data-card': 'parts' }, [
        el('h2', { text: t('series.parts') }),
        el('p', { 'class': 'hint', text: t('series.parts.hint') }),
        el('div', { 'class': 'toggle-list' }, toggles),
        el('p', { 'class': 'hint', text: t('series.foam.hint', { min: cfg.series.minFoam }) })
      ]),
      // Helemaal onderaan: mag een NDB-trick ook met double bounce?
      el('section', { 'class': 'card', 'data-card': 'options' }, [
        el('div', { 'class': 'toggle-list' }, [
          toggle('allow-db', allow, t('setup.allowDb'), t('setup.allowDb.sub'), function () {
            session.desired.allowDoubleBounce = !allow;
            renderSeries();
          })
        ])
      ]),
      el('div', { 'class': 'setup-notes' }, notes.map(function (text) { return el('p', { 'class': 'hint hint-warn', text: text }); })),
      plan.total ? el('p', { 'class': 'hint summary', 'data-info': 'series-summary',
        text: t('series.summary', { slots: plan.slots, tricks: plan.trick, combos: plan.combo, total: plan.total }) }) : null,
      plan.total ? el('p', { 'class': 'hint summary', 'data-info': 'series-max', text: seriesMaxText(plan) }) : null,
      el('div', { 'class': 'nav-row' }, [
        button(t('common.back'), 'btn-ghost', renderStart),
        button(t('setup.start'), 'btn-accent btn-grow', startSeries, { disabled: !setup.canStart, 'data-action': 'start' })
      ])
    ]));
    window.scrollTo(0, scroll);
  }

  function startSeries() {
    var setup = seriesSetup();
    if (!setup.canStart) { renderSeries(); return; }
    // Staan NDB en DB allebei op het rad, dan meldt het spel bij elke trick
    // welke van de twee het is.
    var bounce = [];
    var places = [];
    setup.active.forEach(function (part) {
      if (part.place) { places.push(part.place); }
      else if (bounce.indexOf(part.bounce) === -1) { bounce.push(part.bounce); }
    });
    session.mode = 'series';
    session.game = Game.create({
      data: data,
      players: gamePlayers(),
      // Eén ronde met één rad; je voert alles uit wat erop staat.
      rounds: [{
        type: { id: 'series', kind: 'any', bounce: bounce, parts: setup.chosen, series: cfg.series },
        count: 1,
        execute: setup.plan.total
      }],
      scoring: scoringFor(!!session.desired.allowDoubleBounce),
      places: places,
      rules: cfg.rules
    });
    APP.Sound.unlock();
    keepAwake();
    renderPlay();
  }

  /* ---------- Spelen ---------- */

  var play = null;   // verwijzingen naar de onderdelen van het speelscherm

  function startGame(fit) {
    session.game = Game.create({
      data: data,
      players: gamePlayers(),
      rounds: fit.rounds.filter(function (round) { return round.count > 0; }).map(function (round) {
        return { type: round.type, count: round.count, execute: round.execute, visibleByLevel: round.visibleByLevel };
      }),
      // De instellingen van dit moment gelden voor het hele spel.
      scoring: scoringFor(!!session.desired.allowDoubleBounce),
      places: activePlaces(),
      rules: cfg.rules
    });
    APP.Sound.unlock();
    keepAwake();
    renderPlay();
  }

  function keepAwake() {
    try {
      if (navigator.wakeLock && navigator.wakeLock.request) {
        navigator.wakeLock.request('screen').catch(function () { /* niet beschikbaar */ });
      }
    } catch (e) { /* niet beschikbaar */ }
  }

  // Waar doe je dit item? Bij een item van een extra plek staat dat er altijd
  // bij. Bij een trampoline-item alleen als er in dit spel ook andere plekken
  // meedoen; anders is alles trampoline en zegt het label niets.
  function placeOf(item) {
    if (item.place !== 'trampoline') { return item.place; }
    return session.game && session.game.places.length ? 'trampoline' : null;
  }

  // Wat het rad per vak moet weten. Een vak van de vloer of van freerun /
  // parkour krijgt altijd een label. Het DB-label staat alleen op het rad in
  // rondes waar NDB en DB door elkaar staan; anders is elk vak hetzelfde.
  function wheelItems(game) {
    var round = game.currentRound();
    return game.state.wheel.items.map(function (item) {
      var tag = null;
      if (item.place !== 'trampoline') { tag = t('play.tag.' + item.place); }
      // Tricks en combo's door elkaar: een combo krijgt een label.
      else if (round && round.kind === 'any' && item.kind === 'combo') {
        tag = t(round.mixed && item.bounce === 'db' ? 'play.tag.dbcombo' : 'play.tag.combo');
      }
      else if (round && round.mixed && item.bounce === 'db') { tag = t('play.tag.db'); }
      return { name: item.name, tag: tag };
    });
  }

  // Zet het rad van de speler die aan de beurt is in beeld. Is dat een ander
  // rad dan er stond (nieuwe ronde, of een speler van een ander level), dan
  // wordt het opnieuw opgebouwd in de kleur van dat level. Grijs is wat deze
  // speler deze ronde al gehad heeft. (Vakken die het rad in de serie overslaat
  // omdat een groep vol is, blijven er gewoon uitzien als een vak.) Geeft terug of het rad wisselde.
  function showWheelForTurn() {
    var game = session.game;
    var state = game.state;
    var levelId = game.currentPlayer().categoryId;
    var level = category(levelId);
    var key = state.roundIndex + ':' + levelId;
    var blocked = game.playedFor(state.turn);
    if (play.wheelKey === key) {
      play.wheel.setUsed(blocked);
      play.wheel.setHighlight(null);
      return false;
    }
    play.wheelKey = key;
    play.screen.style.setProperty('--level', level.color || '');
    play.levelChip.textContent = level.name;
    play.levelChip.style.setProperty('--level', level.color || '');
    play.wheel.setColors(level.color ? APP.Wheel.shades(level.color) : null);
    play.wheel.setItems(wheelItems(game), blocked);
    return true;
  }

  function renderPlay() {
    var game = session.game;
    var multi = game.state.players.length > 1;
    play = { phase: 'ready', locked: false, toastTimer: null, wheelKey: null };
    play.levelChip = levelChip(game.currentPlayer().categoryId);

    play.roundLabel = el('span', { 'class': 'round-label' });
    play.spinLabel = el('span', { 'class': 'spin-label' });
    play.bannerSmall = el('span', { 'class': 'banner-small' });
    play.bannerBig = el('span', { 'class': 'banner-big' });
    play.bounceBig = el('span', { 'class': 'bounce-big' });
    play.lives = el('div', { 'class': 'lives', role: 'img' });   // Infinity: de levens
    play.audio = audioButtons();

    play.hub = el('button', { type: 'button', 'class': 'wheel-hub', text: t('play.hub'), on: { click: doSpin }, 'data-action': 'hub' });
    play.pointer = el('div', { 'class': 'wheel-pointer', 'aria-hidden': 'true' });
    play.wheelEl = el('div', { 'class': 'wheel' }, [el('canvas', { 'aria-hidden': 'true' }), play.hub]);
    play.toast = el('div', { 'class': 'toast', 'aria-live': 'polite' });

    play.spinButton = button(t('play.spinButton'), 'btn-accent btn-spin', doSpin, { 'data-action': 'spin' });
    play.readyBox = el('div', { 'class': 'panel-ready' }, [play.spinButton]);
    play.spinningBox = el('div', { 'class': 'panel-spinning', text: t('play.spinning') });
    play.itemKind = el('span', { 'class': 'item-kind' });
    play.itemTag = el('span', { 'class': 'item-tag', text: t('play.tag.db.long') });
    play.itemPlace = el('span', { 'class': 'item-place' });
    play.itemName = el('h2', { 'class': 'item-name' });
    play.itemPlaceNote = el('p', { 'class': 'item-place-note' });
    play.itemPoints = el('span', { 'class': 'item-points' });
    play.outcomeHolder = el('div', {});
    play.resultBox = el('div', { 'class': 'panel-result' }, [
      el('div', { 'class': 'item-meta' }, [play.itemKind, play.itemTag, play.itemPlace]),
      play.itemName, play.itemPlaceNote, play.itemPoints, play.outcomeHolder
    ]);

    play.lastText = el('span', { 'class': 'last-text' });
    play.lastBox = el('div', { 'class': 'last-result' }, [
      play.lastText,
      button(t('play.correct'), 'btn-ghost btn-small', function () { openCorrection(afterCorrection); }, { 'data-action': 'correct' })
    ]);
    play.scoreboard = el('div', { 'class': 'scoreboard' });

    play.screen = el('main', { 'class': 'screen screen-play' + (multi ? ' is-multi' : ' is-single') }, [
      el('header', { 'class': 'play-top' }, [
        el('div', { 'class': 'round-info' }, [
          el('div', { 'class': 'round-line' }, [play.levelChip, play.roundLabel]),
          play.spinLabel
        ]),
        el('div', { 'class': 'banner' }, [
          play.bannerSmall,
          el('div', { 'class': 'banner-main' }, [play.bannerBig, play.bounceBig]),
          play.lives
        ]),
        el('div', { 'class': 'top-actions' }, play.audio.list.concat([
          button(t('play.stop'), 'btn-ghost btn-small', confirmStop, { 'data-action': 'stop' })
        ]))
      ]),
      el('div', { 'class': 'stage' }, [
        el('div', { 'class': 'wheel-wrap' }, [play.wheelEl, play.pointer, play.toast]),
        el('div', { 'class': 'panel' }, [play.readyBox, play.spinningBox, play.resultBox, play.lastBox, play.scoreboard])
      ])
    ]);
    show(play.screen);

    play.wheel = new APP.Wheel(play.wheelEl);
    showWheelForTurn();
    updatePlay();
  }

  function updatePlay() {
    var game = session.game;
    var state = game.state;
    var multi = state.players.length > 1;
    var round = game.currentRound();
    var item = game.currentItem();
    var totals = game.scores();
    if (!round) { return; }

    play.roundLabel.textContent = round.quota ? seriesProgress(game) : roundText(round);
    play.spinLabel.textContent = t('play.spin.' + round.kind, {   // kind: trick, combo of any
      n: Math.min(state.pass + 1, state.execute), total: state.execute
    });
    play.audio.refresh();

    // Bovenin: wie is er aan de beurt (multi) of de score (single).
    if (multi) {
      play.bannerSmall.textContent = t('play.turn');
      play.bannerBig.textContent = game.currentPlayer().name;
    } else {
      play.bannerSmall.textContent = t('play.score');
      play.bannerBig.textContent = String(totals[0]);
    }

    // Infinity: de levens als hartjes, de verloren levens grijs.
    var livesLeft = game.livesLeft();
    play.lives.hidden = livesLeft === null;
    if (livesLeft !== null) {
      play.lives.innerHTML = '';
      for (var life = 0; life < game.lives; life++) {
        play.lives.appendChild(el('span', { 'class': 'life' + (life < livesLeft ? '' : ' is-lost'), text: '♥', 'aria-hidden': 'true' }));
      }
      play.lives.setAttribute('aria-label', t('play.lives', { n: livesLeft, total: game.lives }));
    }

    // Bovenin, groot: wat voor item is aangewezen? Een item van de vloer of
    // van freerun / parkour meldt zijn plek. Op de trampoline: in een gemengde
    // ronde of het DB of NDB is, en anders (als er andere plekken meedoen)
    // dat het een trampoline-item is.
    var where = play.phase === 'result' && item ? placeOf(item) : null;
    var big = null;
    if (where && where !== 'trampoline') { big = { text: t('play.place.' + where), cls: where }; }
    else if (play.phase === 'result' && item && round.mixed) { big = { text: t('play.bounce.' + item.bounce + '.' + item.kind), cls: item.bounce }; }
    else if (where) { big = { text: t('play.place.trampoline'), cls: 'trampoline' }; }
    play.bounceBig.hidden = !big;
    if (big) {
      play.bounceBig.textContent = big.text;
      play.bounceBig.className = 'bounce-big is-' + big.cls;
    }

    play.readyBox.hidden = play.phase !== 'ready';
    play.spinningBox.hidden = play.phase !== 'spinning';
    play.resultBox.hidden = play.phase !== 'result';
    play.hub.disabled = play.phase !== 'ready';
    play.spinButton.disabled = play.phase !== 'ready';

    if (play.phase === 'result' && item) {
      play.itemKind.textContent = t('play.kind.' + item.kind);
      // Tricks en combo's door elkaar: laat duidelijk zien wat dit is.
      play.itemKind.className = 'item-kind' + (round.kind === 'any' ? ' is-marked is-' + item.kind : '');
      play.itemTag.hidden = item.bounce !== 'db';
      play.itemPlace.hidden = !where;
      play.itemPlaceNote.hidden = !where || where === 'trampoline';
      if (where) {
        play.itemPlace.textContent = t('play.place.' + where);
        play.itemPlace.className = 'item-place is-' + where;
        play.itemPlaceNote.textContent = where === 'trampoline' ? '' :
          t('play.place.' + where + '.note', { what: t('play.kind.' + item.kind).toLowerCase() });
      }
      play.itemName.textContent = item.name;
      play.itemName.className = 'item-name' + lengthClass(item.name);
      play.itemPoints.textContent = t('play.points', { n: item.points });
      play.outcomeHolder.innerHTML = '';
      play.outcomeHolder.appendChild(outcomeButtons(item, doResult));
    }

    var last = game.lastEntry();
    play.lastBox.hidden = !last;
    if (last) { play.lastText.textContent = t('play.last', { entry: entryText(last) }); }

    // Tussenstand
    play.scoreboard.innerHTML = '';
    if (multi) {
      play.scoreboard.appendChild(el('h3', { text: t('play.standings') }));
      // Wat heeft iedereen in deze draaibeurt al gehaald?
      var doneNow = {};
      state.log.forEach(function (entry) {
        if (entry.roundIndex === state.roundIndex && entry.pass === state.pass) { doneNow[entry.player] = entry; }
      });
      play.scoreboard.appendChild(el('ol', { 'class': 'score-list' }, state.players.map(function (p, index) {
        return el('li', { 'class': index === state.turn ? 'is-active' : '', 'data-player': String(index) }, [
          el('span', { 'class': 'level-dot', title: category(p.categoryId).name, vars: { '--level': category(p.categoryId).color } }),
          el('span', { 'class': 'score-name', text: p.name }),
          doneNow[index] ? el('span', { 'class': 'score-chip', text: signed(doneNow[index].points) }) : null,
          el('span', { 'class': 'score-value', text: String(totals[index]) })
        ]);
      })));
    }
  }

  function doSpin() {
    var game = session.game;
    if (!play || play.phase !== 'ready' || play.locked || game.state.phase !== 'ready') { return; }
    APP.Sound.unlock();
    var index = game.spin();
    dbState = { id: null, on: false };
    play.phase = 'spinning';
    play.wheel.setHighlight(null);
    updatePlay();
    var pointer = play.pointer;
    var lastWiggle = 0;
    play.wheel.spinTo(index, {
      onTick: function () {
        APP.Sound.tick();
        var now = Date.now();
        if (now - lastWiggle > 70) {
          lastWiggle = now;
          pointer.classList.remove('is-ticking');
          void pointer.offsetWidth;
          pointer.classList.add('is-ticking');
        }
      },
      onDone: function () {
        if (!play || session.game !== game) { return; }
        play.phase = 'result';
        play.wheel.setHighlight(index);
        APP.Sound.land();
        updatePlay();
      }
    });
  }

  function toast(text) {
    play.toast.textContent = text;
    play.toast.classList.remove('is-visible');
    void play.toast.offsetWidth;
    play.toast.classList.add('is-visible');
    window.clearTimeout(play.toastTimer);
    var holder = play;
    play.toastTimer = window.setTimeout(function () { holder.toast.classList.remove('is-visible'); }, 1600);
  }

  function doResult(outcomeKey) {
    var game = session.game;
    if (!play || play.phase !== 'result' || play.locked) { return; }
    var multi = game.state.players.length > 1;
    var result = game.record(outcomeKey);
    APP.Sound.result(outcomeKey);

    if (result.finished) { renderEnd(); return; }

    if (game.endless && outcomeKey === 'fail') {
      toast(t('play.lifeLost', { n: game.livesLeft() }));
    } else {
      toast((multi ? game.state.players[result.entry.player].name + '  ' : '') + signed(result.entry.points));
    }

    // De volgende speler (of dezelfde, in singleplayer) mag draaien.
    play.phase = 'ready';
    // Het rad van die speler komt in beeld: een nieuw rad bij een nieuwe ronde,
    // of het rad van een ander level als de volgende speler in een ander level speelt.
    if (showWheelForTurn()) {
      play.wheelEl.classList.remove('is-new');
      void play.wheelEl.offsetWidth;
      play.wheelEl.classList.add('is-new');
    }
    if (result.roundComplete) { toast(t('play.newWheel')); }

    // Kort blokkeren, zodat een dubbele tik niet meteen het rad laat draaien.
    if (cfg.resultLockMs > 0) {
      play.locked = true;
      var holder = play;
      window.setTimeout(function () { holder.locked = false; }, cfg.resultLockMs);
    }
    updatePlay();
  }

  function confirmStop() {
    var game = session.game;
    // Infinity stopt nooit vanzelf: stoppen brengt je naar je eindscore. Is er
    // nog niets gespeeld, dan valt er niets te tonen en ga je naar de start.
    var toScore = game.endless && game.state.log.length > 0;
    openModal(t('stop.title'), [
      el('p', { 'class': 'modal-text', text: t(toScore ? 'stop.body.endless' : (game.endless ? 'stop.body.empty' : 'stop.body')) }),
      el('div', { 'class': 'nav-row' }, [
        button(t('common.cancel'), 'btn-ghost btn-grow', closeModal),
        button(t(toScore ? 'stop.confirm.endless' : 'stop.confirm'), 'btn-danger btn-grow', function () {
          if (toScore) { game.stop(); renderEnd(); } else { play = null; renderStart(); }
        }, { 'data-action': 'confirm-stop' })
      ])
    ]);
  }

  /* ---------- Eindscherm ---------- */

  // Alle resultaten van één speler onder elkaar.
  function resultList(game, player) {
    var state = game.state;
    var rows = state.log.filter(function (entry) { return entry.player === player; }).map(function (entry) {
      var round = state.rounds[entry.roundIndex];
      return el('li', { 'class': 'result-row result-' + outcomeColor(entry.outcome) }, [
        el('span', { 'class': 'result-main' }, [
          el('span', { 'class': 'result-item', text: entry.item.name }),
          // De serie heeft één rad: daar zegt de ronde niets.
          el('span', { 'class': 'result-sub', text: (round.quota ? '' : roundText(round) + ' · ') + outcomeLabel(entry.outcome) +
            (round.kind === 'any' ? ' · ' + t('play.kind.' + entry.item.kind) : '') +
            (round.mixed && entry.item.bounce === 'db' ? ' · ' + t('play.tag.db') : '') +
            (entry.item.place !== 'trampoline' ? ' · ' + t('play.place.' + entry.item.place) : '') })
        ]),
        el('span', { 'class': 'result-points', text: String(entry.points) })
      ]);
    });
    return el('ol', { 'class': 'result-list' }, rows);
  }

  function renderEnd() {
    var game = session.game;
    var multi = game.state.players.length > 1;
    var ranking = game.ranking();
    var made = game.state.log.filter(function (entry) { return entry.outcome !== 'fail'; }).length;
    play = null;
    var top;

    if (multi) {
      var winners = ranking.filter(function (row) { return row.rank === 1; });
      top = [
        el('h1', { 'class': 'screen-title', text: t('end.title.multi') }),
        el('div', { 'class': 'winner' }, [
          el('span', { 'class': 'winner-label', text: t(winners.length > 1 ? 'end.winners' : 'end.winner') }),
          el('span', { 'class': 'winner-name', text: winners.map(function (w) { return w.name; }).join(' & ') })
        ]),
        el('ol', { 'class': 'ranking' }, ranking.map(function (row) {
          return el('li', { 'class': row.rank === 1 ? 'is-winner' : '', 'data-rank': String(row.rank) }, [
            el('span', { 'class': 'rank-number', text: String(row.rank) }),
            el('span', { 'class': 'rank-name' }, [
              el('span', { text: row.name }),
              levelChip(game.state.players[row.player].categoryId)
            ]),
            el('span', { 'class': 'rank-score', text: String(row.score) })
          ]);
        }))
      ];
    } else if (game.series) {
      // De serie: de score en hoeveel er van het rad gehaald zijn.
      top = [
        el('h1', { 'class': 'screen-title', text: t('end.title.single') }),
        el('div', { 'class': 'final-score', text: String(ranking[0].score) }),
        el('p', { 'class': 'end-line', 'data-end': 'series', text: t('end.series.line', { done: made, n: game.state.log.length }) })
      ];
    } else if (game.endless) {
      // Infinity: de score, en of je af bent of zelf gestopt.
      top = [
        el('h1', { 'class': 'screen-title', text: t('end.title.endless') }),
        el('div', { 'class': 'final-score', text: String(ranking[0].score) }),
        el('p', { 'class': 'end-line', 'data-end': game.state.stopped ? 'stopped' : 'out',
          text: t(game.state.stopped ? 'end.endless.stopped' : 'end.endless.out', { done: made, n: game.state.log.length }) })
      ];
    } else {
      top = [
        el('h1', { 'class': 'screen-title', text: t('end.title.single') }),
        el('div', { 'class': 'final-score', text: String(ranking[0].score) })
      ];
    }

    var details = [el('h2', { text: t('end.overview') })];
    ranking.forEach(function (row) {
      if (multi) {
        details.push(el('h3', { 'class': 'result-player', 'data-player': String(row.player) }, [
          el('span', { 'class': 'result-who' }, [
            el('span', { text: row.name }),
            levelChip(game.state.players[row.player].categoryId)
          ]),
          el('span', { text: String(row.score) })
        ]));
      }
      details.push(resultList(game, row.player));
    });
    details.push(el('div', { 'class': 'last-result' }, [
      el('span', { 'class': 'last-text', text: t('play.last', { entry: entryText(game.lastEntry()) }) }),
      button(t('play.correct'), 'btn-ghost btn-small', function () { openCorrection(afterCorrection); }, { 'data-action': 'correct' })
    ]));

    show(el('main', { 'class': 'screen screen-end' }, top.concat([
      multi ? null : el('div', { 'class': 'end-level' }, [levelChip(game.state.players[0].categoryId)]),
      el('div', { 'class': 'nav-row' }, game.endless || game.series ? [
        // Infinity en de serie: meteen opnieuw met dezelfde instellingen (en
        // een nieuw, willekeurig rad), of terug.
        button(t('end.toStart'), 'btn-ghost', renderStart, { 'data-action': 'new-game' }),
        button(t('end.again'), 'btn-accent btn-grow', game.series ? startSeries : startInfinity, { 'data-action': 'again' })
      ] : [
        button(t('end.newGame'), 'btn-accent btn-grow', renderStart, { 'data-action': 'new-game' })
      ]),
      el('section', { 'class': 'card' }, details)
    ])));
  }

  /* ---------- Opstarten ---------- */

  // Online staat de tricklijst versleuteld: dan eerst openen met wat dit
  // apparaat onthouden heeft, of anders het codescherm.
  function init() {
    root = document.getElementById('app');
    document.title = t('app.title');
    if (!APP.Access.locked()) { boot(); return; }
    if (!APP.Access.supported()) { renderGate(t('gate.unsupported'), true); return; }
    APP.Access.restore().then(function (ok) {
      if (ok) { boot(); } else { renderGate(); }
    });
  }

  // Start het spel; de tricklijst staat klaar in GAME_DATA.
  function boot() {
    data = Game.loadData(window.GAME_DATA);
    if (data.warnings && data.warnings.length && window.console) {
      data.warnings.forEach(function (w) { console.warn('[tricklijst] ' + w); });
    }
    if (!data.ok) {
      root.appendChild(el('main', { 'class': 'screen' }, [
        el('h1', { 'class': 'logo', text: t('app.title') }),
        el('p', { 'class': 'hint hint-warn', text: t('error.data') })
      ]));
      return;
    }
    // Niet per ongeluk het spel verliezen door de pagina te verlaten.
    window.addEventListener('beforeunload', function (event) {
      if (session.game && session.game.state.phase !== 'done' && session.game.state.log.length) {
        event.preventDefault();
        event.returnValue = '';
      }
    });
    renderStart();
  }

  // Voor testen in de console van de browser.
  APP.debug = { session: session };

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', init); } else { init(); }
})();
