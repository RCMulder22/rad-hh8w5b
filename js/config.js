/* Instellingen van het spel: rondesoorten, standaardwaarden, grenzen en het
   gedrag van het rad. Kleuren en lettertypes staan in css/theme.css, teksten
   in js/texts.js, levels, punten en tricks in data/tricks.js. */
(function () {
  'use strict';
  var APP = window.APP = window.APP || {};

  APP.config = {
    // De rondesoorten, in de volgorde waarin ze gespeeld worden. Een andere
    // speelvolgorde: zet de regels in een andere volgorde.
    //   kind    'trick' of 'combo' (tricks en combo's staan nooit op één rad)
    //   bounce  uit welke trampolinelijst(en) het rad getrokken wordt
    // Staat bij het instellen de vink voor vloer of freerun / parkour aan,
    // dan komen de items van die lijst erbij in elk rad van dezelfde soort.
    // De naam op het scherm staat in js/texts.js onder 'round.<id>'.
    roundTypes: [
      { id: 'trick-ndb', kind: 'trick', bounce: ['ndb'] },
      { id: 'trick-db',  kind: 'trick', bounce: ['db'] },
      { id: 'trick-mix', kind: 'trick', bounce: ['ndb', 'db'] },
      { id: 'combo-ndb', kind: 'combo', bounce: ['ndb'] },
      { id: 'combo-db',  kind: 'combo', bounce: ['db'] },
      { id: 'combo-mix', kind: 'combo', bounce: ['ndb', 'db'] }
    ],

    // Infinity: alleen, zonder vast aantal rondes. Je speelt door tot je
    // levens op zijn; elke "Niet gehaald" kost er één.
    //   types     waaruit je kiest wat er op het rad komt. kind 'any' zet
    //             tricks en combo's door elkaar op één rad.
    //   defaults  waarmee het instelscherm opent: soort rad, aantal levens,
    //             vakken op het rad en na hoeveel keer draaien er een nieuw
    //             rad komt
    infinity: {
      types: [
        { id: 'inf-trick', kind: 'trick', bounce: ['ndb'] },
        { id: 'inf-combo', kind: 'combo', bounce: ['ndb'] },
        { id: 'inf-any',   kind: 'any',   bounce: ['ndb'] }
      ],
      defaults: { type: 'inf-trick', lives: 3, visible: 15, execute: 3 },
      maxLives: 5
    },

    // De vorm van de serie: één ronde met één rad waarop tricks en combo's
    // door elkaar staan. Je voert alles uit wat erop staat.
    //   quota     hoeveel je er van elke soort uitvoert
    //   wheel     hoeveel er van elke soort op het rad staan (meer dan je
    //             uitvoert, zodat het tot het eind een verrassing blijft). Is
    //             het aantal tricks of combo's gehaald, dan vallen de andere
    //             vakken van die soort af.
    //   minFoam   zoveel tricks op het rad mogen minstens naar foam pit of
    //             airbag (als de lijst van het level ze heeft)
    //   bonus     eerlijke bonussen: hoeveel van de tricks en combo's die je
    //             uitvoert een bonus hebben, per soort bonus ('landed' =
    //             geland, 'ndb' = NDB uitgevoerd). Elk spel krijgt er precies
    //             zoveel, zodat het hoogst haalbare niet afhangt van geluk met
    //             het rad. Heeft een level er minder, dan krijgt dat level wat
    //             het heeft en meldt het instelscherm dat de levels verschillen.
    //             Items met een bonus die hier niet genoemd is, komen niet op
    //             het rad.
    //   bonusSameForAllLevels
    //             true = elk level krijgt het laagste aantal dat alle levels
    //             kunnen leveren: streng eerlijk, ook zolang de lijst niet af is
    //   parts     de onderdelen die je bij het instellen aan of uit zet, in de
    //             volgorde van het scherm; `on` = staat aan als het scherm opent.
    //             Een trampoline-onderdeel heeft `kind` en `bounce`, een extra
    //             plek heeft `place`.
    // De naam van een onderdeel staat in js/texts.js onder 'series.part.<id>'.
    series: {
      quota: { trick: 10, combo: 5 },
      wheel: { trick: 17, combo: 8 },
      minFoam: 3,
      bonus: { trick: { landed: 3 }, combo: { landed: 1, ndb: 1 } },
      bonusSameForAllLevels: false,
      parts: [
        { id: 'trick-ndb', kind: 'trick', bounce: 'ndb', on: true },
        { id: 'trick-db',  kind: 'trick', bounce: 'db',  on: true },
        { id: 'combo-ndb', kind: 'combo', bounce: 'ndb', on: true },
        { id: 'combo-db',  kind: 'combo', bounce: 'db',  on: true },
        { id: 'floor',     place: 'floor',   on: true },
        { id: 'freerun',   place: 'freerun', on: true }
      ]
    },

    // Waarmee het instelscherm van een spel opent.
    defaults: {
      rounds: { 'trick-ndb': 3, 'combo-ndb': 1 },   // niet genoemd = 0 rondes
      trick: { visible: 15, execute: 3 },           // trickrad: op het rad / uitvoeren
      combo: { visible: 15, execute: 3 },           // comborad
      allowDoubleBounce: true,                      // vink "double bounce toegestaan"
      // Extra plekken naast de trampoline: doen de tricks van die lijst mee?
      // Standaard uit, want niet elke hal heeft een vloer of obstakels.
      places: { floor: false, freerun: false }
    },

    // Standaardwaarden van het instellingenscherm (knop op het startscherm):
    // hoeveel elke resultaatknop oplevert. De gebruiker kan ze daar wijzigen;
    // "Standaardwaarden herstellen" zet deze waarden terug.
    //   landed   mode 'fixed' = `fixed` punten erbij
    //            mode 'times' = de punten maal `times`
    //   ndb      (een DB-combo zonder double bounce gedaan) net als landed
    //   foam en dbounce
    //            mode 'part'  = je krijgt dit deel van de punten (0.5 = de helft)
    //            mode 'fixed' = `fixed` punten eraf
    // Met tricks van 10 punten: geland 15, NDB uitgevoerd 14, foam pit /
    // airbag 5, double bounce 4.
    adjustments: {
      landed:  { mode: 'fixed', fixed: 5, times: 2 },      // 5 punten erbij
      ndb:     { mode: 'fixed', fixed: 4, times: 2 },      // 4 punten erbij
      foam:    { mode: 'part',  part: 0.5, fixed: 5 },     // de helft
      dbounce: { mode: 'part',  part: 0.4, fixed: 6 }      // 40% van de punten
    },

    // Waaruit je in het instellingenscherm kunt kiezen.
    adjustmentChoices: {
      part: [0.5, 0.4, 0.25],   // de helft, 40%, een kwart
      times: [2, 3],        // dubbele, driedubbele punten
      maxFixed: 50
    },

    // Spelregels die nog kunnen veranderen.
    rules: {
      // Wat gebeurt er met een vak waar het rad op gevallen is?
      //   'player'    het blijft op het rad voor de andere spelers; alleen
      //               dezelfde speler kan het die ronde niet nog eens krijgen
      //   'everyone'  het valt die ronde voor niemand meer
      usedItemBlocks: 'player',
      // Bij welke soorten uit de DB-lijst staat de knop "NDB uitgevoerd"
      // (zonder double bounce gedaan, voor extra punten)? 'combo' en/of 'trick'.
      ndbBonusFor: ['combo']
    },

    limits: {
      maxRounds: 10,        // per rondesoort
      minWheelItems: 2,
      maxWheelItems: 20,    // meer vakken wordt slecht leesbaar
      minPlayers: 2,        // multiplayer
      maxPlayers: 12,
      maxNameLength: 16
    },

    // Het uitdraaien van het rad.
    spin: {
      durationMs: 6500,     // basisduur van een draai
      jitterMs: 1500,       // willekeurig extra, zodat geen draai even lang duurt
      minTurns: 5,          // hele rondjes voor het rad stilvalt
      maxTurns: 7,
      easePower: 3          // hoger = langer naijlen aan het eind
    },

    // Toegangscode: online staat de tricklijst versleuteld. Wie de site opent
    // vult één keer de code in; daarna onthoudt het apparaat de sleutel onder
    // deze naam in de opslag van de browser. De code instellen gaat met
    // tools/toegangscode.ps1; hier staat er niets van.
    access: {
      storageKey: 'rad.toegang.v2'
    },

    resultLockMs: 600,      // knoppen kort blokkeren tegen dubbel tikken

    // Geluid en muziek. Beide hebben een eigen knop; het apparaat onthoudt de
    // stand onder `soundStorageKey`.
    //   sound   de geluidjes (tik van het rad, gehaald, niet gehaald) aan bij
    //           het eerste bezoek
    //   music   de achtergrondmuziek
    //     src         het bestand, gemaakt door tools/muziek.ps1
    //     on          aan bij het eerste bezoek?
    //     volume      1 = zoals het bestand is; lager is zachter, tot 2 is harder
    //     loopStart, loopLength
    //                 het stuk van het bestand dat herhaald wordt, in seconden.
    //                 tools/muziek.ps1 vult dit in: niet met de hand wijzigen.
    sound: true,
    music: {
      src: 'audio/muziek.mp3',
      on: true,
      volume: 0.5,
      loopStart: 0.25,
      loopLength: 88.615374
    },
    soundStorageKey: 'rad.geluid.v1',

    // Onder deze naam staan de instellingen in de opslag van de browser.
    // Een nieuw nummer laat elk apparaat opnieuw met de standaardwaarden
    // beginnen (v2: nieuwe standaard voor double bounce).
    storageKey: 'rad.instellingen.v3'
  };

  // Testhulp: index.html?snel laat het rad in een seconde uitdraaien.
  try {
    if (/[?&]snel\b/.test(window.location.search)) {
      APP.config.spin.durationMs = 900;
      APP.config.spin.jitterMs = 0;
      APP.config.spin.minTurns = 1;
      APP.config.spin.maxTurns = 1;
      APP.config.resultLockMs = 0;
    }
  } catch (e) { /* geen location beschikbaar */ }
})();
