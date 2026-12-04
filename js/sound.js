/* Geluid en muziek.
   - Geluidjes: een tik per vak, een toon als het rad stilvalt en een geluidje
     bij elk resultaat (gehaald, niet gehaald, ...). Gemaakt met de browser
     zelf, dus zonder geluidsbestanden.
   - Achtergrondmuziek: het bestand uit js/config.js (`music.src`), dat
     tools/muziek.ps1 maakt. Hij begint bij de eerste tik op het scherm
     (eerder staat de browser geen geluid toe) en speelt in een lus.
   Geluid en muziek hebben elk een eigen knop; het apparaat onthoudt de stand. */
(function () {
  'use strict';
  var APP = window.APP = window.APP || {};
  var cfg = APP.config || {};
  var musicCfg = cfg.music || {};
  var storageKey = cfg.soundStorageKey || 'rad.geluid.v1';

  var context = null;
  var lastTick = 0;
  var audio = null;        // het muziekbestand, pas aangemaakt als het nodig is
  var touched = false;     // is er al op het scherm getikt?

  // De stand van de twee knoppen: eerst de standaard, dan wat het apparaat onthield.
  var prefs = { sound: cfg.sound !== false, music: musicCfg.on !== false };
  try {
    var saved = JSON.parse(window.localStorage.getItem(storageKey) || 'null');
    if (saved && typeof saved.sound === 'boolean') { prefs.sound = saved.sound; }
    if (saved && typeof saved.music === 'boolean') { prefs.music = saved.music; }
  } catch (e) { /* geen opslag: de standaard geldt */ }

  function save() {
    try { window.localStorage.setItem(storageKey, JSON.stringify(prefs)); } catch (e) { /* alleen voor dit bezoek */ }
  }

  function ensure() {
    if (!prefs.sound) { return null; }
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) { return null; }
    try {
      if (!context) { context = new Ctor(); }
      if (context.state === 'suspended') { context.resume(); }
    } catch (e) { return null; }
    return context;
  }

  // Waar de geluidjes naartoe gaan: een begrenzer, zodat harde tonen die
  // tegelijk klinken niet vervormen.
  var limiter = null;
  function output(ctx) {
    if (limiter) { return limiter; }
    try {
      limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -8;
      limiter.knee.value = 6;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.12;
      limiter.connect(ctx.destination);
    } catch (e) { limiter = ctx.destination; }
    return limiter;
  }

  // Eén toon. `slideTo`: de toon glijdt in zijn duur naar deze frequentie.
  function beep(frequency, start, length, volume, type, slideTo) {
    var ctx = ensure();
    if (!ctx) { return; }
    try {
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      var t0 = ctx.currentTime + start;
      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(frequency, t0);
      if (slideTo) { osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + length); }
      gain.gain.setValueAtTime(volume, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + length);
      osc.connect(gain);
      gain.connect(output(ctx));
      osc.start(t0);
      osc.stop(t0 + length + 0.02);
    } catch (e) { /* geluid is bijzaak */ }
  }

  /* ---------- Muziek ----------
     De muziek loopt naadloos rond. Een mp3 die je gewoon laat herhalen geeft
     op de overgang een kort gat; daarom wordt het bestand in zijn geheel
     ingelezen en herhaalt de browser precies het stuk tussen `loopStart` en
     `loopStart + loopLength` (js/config.js). tools/muziek.ps1 heeft het
     bestand zo gemaakt dat het eind van dat stuk aansluit op het begin, met
     voor en na de lus een beetje extra van dezelfde muziek.
     Lukt inlezen niet (oude browser, of het spel is als bestand geopend in
     plaats van via een webadres), dan speelt de muziek op de gewone manier. */

  var volume = Math.max(0, Math.min(2, musicCfg.volume === undefined ? 1 : Number(musicCfg.volume) || 0));
  var loopStart = Math.max(0, Number(musicCfg.loopStart) || 0);
  var loopLength = Math.max(0, Number(musicCfg.loopLength) || 0);
  var buffer = null;       // het ingelezen muziekbestand
  var source = null;       // wat er nu speelt
  var gain = null;
  var loading = false;
  var simple = false;      // inlezen lukte niet: gewoon afspelen
  var position = null;     // waar de muziek gebleven was (seconden in het bestand)
  var startedAt = 0;

  function musicAvailable() { return !!musicCfg.src; }

  // De geluidsmenger voor de muziek: bestaat ook als de geluidjes uit staan.
  function mixer() {
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) { return null; }
    try {
      if (!context) { context = new Ctor(); }
      if (context.state === 'suspended') { context.resume(); }
    } catch (e) { return null; }
    return context;
  }

  function loopEnd() {
    if (!buffer) { return 0; }
    return loopLength > 0 ? Math.min(buffer.duration, loopStart + loopLength) : buffer.duration;
  }

  function load() {
    var ctx = mixer();
    if (loading || buffer || simple) { return; }
    if (!ctx || !window.fetch || !/^https?:$/.test(window.location.protocol)) { simple = true; syncMusic(); return; }
    loading = true;
    window.fetch(musicCfg.src).then(function (response) {
      if (!response.ok) { throw new Error('muziek niet gevonden'); }
      return response.arrayBuffer();
    }).then(function (data) {
      // Oudere browsers geven hier geen belofte terug maar roepen de functies aan.
      return new Promise(function (resolve, reject) {
        var result = ctx.decodeAudioData(data, resolve, reject);
        if (result && result.then) { result.then(resolve, reject); }
      });
    }).then(function (decoded) {
      buffer = decoded;
      loading = false;
      syncMusic();
    }).catch(function () {
      loading = false;
      simple = true;
      syncMusic();
    });
  }

  function startLoop() {
    var ctx = mixer();
    if (!ctx || !buffer || source) { return; }
    try {
      var from = loopLength > 0 ? loopStart : 0;
      var to = loopEnd();
      if (!gain) { gain = ctx.createGain(); gain.connect(ctx.destination); }
      gain.gain.value = volume;
      source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = from;
      source.loopEnd = to;
      source.connect(gain);
      var offset = position === null || position < from || position >= to ? from : position;
      source.start(0, offset);
      startedAt = ctx.currentTime - (offset - from);
    } catch (e) { source = null; }
  }

  // Stopt de muziek en onthoudt waar hij was, zodat hij daar verder gaat.
  function stopLoop() {
    if (!source) { return; }
    var from = loopLength > 0 ? loopStart : 0;
    var length = loopEnd() - from;
    if (context && length > 0) {
      var played = context.currentTime - startedAt;
      position = from + ((played % length) + length) % length;
    }
    try { source.stop(); } catch (e) { /* speelde al niet meer */ }
    try { source.disconnect(); } catch (e2) { /* was al los */ }
    source = null;
  }

  // De gewone manier: de browser speelt het bestand zelf af. Het stuk voor en
  // na de lus wordt overgeslagen, maar de overgang is hier niet naadloos.
  function playSimple() {
    if (typeof window.Audio !== 'function') { return; }
    try {
      if (!audio) {
        audio = new window.Audio(musicCfg.src);
        audio.loop = true;
        audio.preload = 'auto';
        audio.volume = Math.min(1, volume);
        if (loopLength > 0) {
          audio.addEventListener('loadedmetadata', function () { audio.currentTime = loopStart; });
          audio.addEventListener('timeupdate', function () {
            if (audio.currentTime >= loopStart + loopLength - 0.05) { audio.currentTime = loopStart; }
          });
        }
      }
      var started = audio.play();
      if (started && started.catch) { started.catch(function () { /* de browser staat het nog niet toe */ }); }
    } catch (e) { /* muziek is bijzaak */ }
  }

  // Speelt of pauzeert de muziek naar de stand van de knop. Spelen kan pas na
  // een tik op het scherm, en niet als de pagina op de achtergrond staat.
  function syncMusic() {
    if (!musicAvailable()) { return; }
    var play = prefs.music && touched && !document.hidden;
    if (!play) {
      stopLoop();
      if (audio) { audio.pause(); }
      return;
    }
    if (simple) { playSimple(); return; }
    if (!buffer) { load(); return; }   // gaat vanzelf spelen als hij ingelezen is
    startLoop();
  }

  function firstTouch() {
    if (touched) { return; }
    touched = true;
    syncMusic();
  }
  document.addEventListener('pointerdown', firstTouch, true);
  document.addEventListener('keydown', firstTouch, true);
  document.addEventListener('visibilitychange', syncMusic);

  /* ---------- De geluidjes bij een resultaat ---------- */

  var RESULTS = {
    // Vier tonen omhoog.
    done: function () {
      beep(523.25, 0, 0.13, 0.5);
      beep(659.25, 0.08, 0.13, 0.5);
      beep(783.99, 0.16, 0.13, 0.5);
      beep(1046.5, 0.24, 0.5, 0.55);
      beep(2093, 0.24, 0.35, 0.12, 'sine');
    },
    // Hetzelfde, met een uitsmijter erbovenop.
    landed: function () {
      RESULTS.done();
      beep(1318.5, 0.36, 0.15, 0.45);
      beep(1568, 0.46, 0.65, 0.5);
      beep(3136, 0.46, 0.45, 0.1, 'sine');
    },
    // Gehaald, maar voor minder punten: twee tonen.
    foam: function () {
      beep(523.25, 0, 0.13, 0.42);
      beep(783.99, 0.1, 0.32, 0.42);
    },
    dbounce: function () { RESULTS.foam(); },
    // Een DB-combo zonder double bounce: net zo feestelijk als geland.
    ndb: function () { RESULTS.landed(); },
    // Twee zakkende tonen.
    fail: function () {
      beep(311.13, 0, 0.28, 0.32, 'sawtooth', 233.08);
      beep(220, 0.25, 0.55, 0.34, 'sawtooth', 138.59);
      beep(110, 0.25, 0.55, 0.3, 'triangle', 69.3);
    }
  };

  // De klik bij een knop: 'go' (verder, starten), 'back' (terug, stoppen) of
  // een gewone tik (kiezen, aan of uit zetten).
  var CLICKS = {
    go: function () { beep(659.25, 0, 0.06, 0.3); beep(987.77, 0.05, 0.11, 0.3); },
    back: function () { beep(523.25, 0, 0.06, 0.28); beep(392, 0.05, 0.11, 0.28); },
    tap: function () { beep(880, 0, 0.045, 0.26); }
  };

  APP.Sound = {
    // Aanroepen bij een tik op het scherm, anders blokkeert de browser geluid.
    unlock: function () { ensure(); firstTouch(); },

    tick: function () {
      var now = Date.now();
      if (now - lastTick < 35) { return; }
      lastTick = now;
      beep(1500, 0, 0.035, 0.12, 'square');
    },

    land: function () {
      beep(660, 0, 0.18, 0.2);
      beep(880, 0.12, 0.2, 0.2);
      beep(1320, 0.26, 0.4, 0.2);
    },

    // De klik bij een knop: 'go', 'back' of 'tap'.
    click: function (kind) { (CLICKS[kind] || CLICKS.tap)(); },

    // Het geluidje bij een resultaat: 'done', 'fail', 'landed', 'ndb', 'foam' of 'dbounce'.
    result: function (outcomeKey) {
      // Met double bounce (geland of foam pit) klinkt als foam pit: gehaald, voor minder.
      var play = RESULTS[outcomeKey] || (/-db$/.test(outcomeKey) ? RESULTS.foam : null);
      if (play) { play(); }
    },

    // Is er achtergrondmuziek om af te spelen?
    hasMusic: musicAvailable,
    // Voor testen: speelt de muziek, en op welke manier?
    musicPlaying: function () { return !!source || (!!audio && !audio.paused); },
    musicState: function () {
      return {
        mode: simple ? 'gewoon' : (buffer ? 'lus' : (loading ? 'inlezen' : 'nog niet')),
        playing: !!source || (!!audio && !audio.paused),
        duration: buffer ? buffer.duration : null,
        loopStart: source ? source.loopStart : null,
        loopEnd: source ? source.loopEnd : null,
        context: context ? context.state : null
      };
    }
  };

  // De twee knoppen: APP.Sound.enabled (geluidjes) en APP.Sound.music.
  Object.defineProperty(APP.Sound, 'enabled', {
    get: function () { return prefs.sound; },
    set: function (value) { prefs.sound = !!value; save(); }
  });
  Object.defineProperty(APP.Sound, 'music', {
    get: function () { return prefs.music; },
    set: function (value) { prefs.music = !!value; save(); syncMusic(); }
  });
})();
