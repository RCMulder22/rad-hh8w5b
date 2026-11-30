/* Het instellingenscherm bewaart hier hoeveel elke resultaatknop oplevert.
   Dit is het enige wat tussen bezoeken op het apparaat blijft staan. Lukt
   opslaan niet (bv. in een privévenster), dan gelden de instellingen tot de
   pagina sluit en werkt het spel gewoon door. */
(function () {
  'use strict';
  var APP = window.APP = window.APP || {};
  var cfg = APP.config;
  var KINDS = ['landed', 'ndb', 'foam', 'dbounce'];
  var BONUS = ['landed', 'ndb'];   // deze geven punten erbij, de andere eraf

  function clone(value) { return JSON.parse(JSON.stringify(value)); }

  function wholeNumber(value, fallback) {
    var n = Math.round(Number(value));
    if (!isFinite(n)) { return fallback; }
    return Math.max(0, Math.min(cfg.adjustmentChoices.maxFixed, n));
  }

  // Maakt van wat er in de opslag stond weer geldige instellingen.
  function clean(raw) {
    var out = clone(cfg.adjustments);
    if (!raw || typeof raw !== 'object') { return out; }
    KINDS.forEach(function (kind) {
      var from = raw[kind];
      var base = out[kind];
      if (!from || typeof from !== 'object') { return; }
      var bonus = BONUS.indexOf(kind) !== -1;
      var modes = bonus ? ['fixed', 'times'] : ['part', 'fixed'];
      if (modes.indexOf(from.mode) !== -1) { base.mode = from.mode; }
      base.fixed = wholeNumber(from.fixed, base.fixed);
      if (bonus) {
        var times = Number(from.times);
        if (isFinite(times) && times >= 1 && times <= 10) { base.times = times; }
      } else {
        var part = Number(from.part);
        if (isFinite(part) && part >= 0 && part <= 1) { base.part = part; }
      }
    });
    return out;
  }

  var current = clone(cfg.adjustments);
  var stored = false;   // lukt opslaan op dit apparaat?

  function load() {
    try {
      var text = window.localStorage.getItem(cfg.storageKey);
      stored = true;
      if (text) {
        try { current = clean(JSON.parse(text)); } catch (e) { /* onleesbaar: standaardwaarden */ }
      }
    } catch (e) {
      stored = false;
    }
  }

  function save() {
    try {
      window.localStorage.setItem(cfg.storageKey, JSON.stringify(current));
      stored = true;
    } catch (e) {
      stored = false;
    }
  }

  APP.Settings = {
    kinds: KINDS,
    // Een kopie, zodat een lopend spel niet verandert als de instellingen wijzigen.
    get: function () { return clone(current); },
    update: function (kind, changes) {
      var next = clone(current);
      Object.keys(changes).forEach(function (key) { next[kind][key] = changes[key]; });
      current = clean(next);
      save();
    },
    reset: function () {
      current = clone(cfg.adjustments);
      try { window.localStorage.removeItem(cfg.storageKey); stored = true; } catch (e) { stored = false; }
    },
    isStored: function () { return stored; }
  };

  load();
})();
