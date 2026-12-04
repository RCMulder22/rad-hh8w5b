/* Alle teksten van het spel op één plek.
   Een andere taal toevoegen: kopieer het blok `nl`, geef het een andere code
   (bv. `en`), vertaal de waarden en zet APP.lang op die code.
   {naam} tussen accolades wordt door het spel ingevuld. */
(function () {
  'use strict';
  var APP = window.APP = window.APP || {};

  APP.lang = 'nl';

  // De naam staat bewust in stukken: zo is de broncode niet op de naam te
  // vinden. Op het scherm en in het tabblad staat hij gewoon voluit. De
  // spelvorm van de serie heet net zo.
  var NAME = ['Be', 'at t', 'he P', 'ro'].join('');

  APP.texts = {
    nl: {
      'app.title': NAME,
      'app.tagline': 'Het Rad',
      'sample.badge': 'Proef: welke tricks bonus, foam pit of double bounce mogen',
      'error.data': 'De tricklijst kon niet worden geladen. Controleer data/tricks.js.',

      // Het codescherm voor wie de site voor het eerst opent.
      'gate.title': 'Toegangscode',
      'gate.hint': 'Vul de code in die je gekregen hebt. Dat hoeft op dit apparaat maar één keer.',
      'gate.placeholder': 'Code',
      'gate.wrong': 'Die code klopt niet. Probeer het opnieuw.',
      'gate.busy': 'Even controleren…',
      'gate.unsupported': 'Deze browser kan de code niet controleren. Open de link in een recente browser.',

      'common.back': 'Terug',
      'common.next': 'Verder',
      'common.cancel': 'Annuleren',

      'start.single': 'Singleplayer',
      'start.single.sub': 'Alleen, voor je eigen score',
      'start.multi': 'Multiplayer',
      'start.multi.sub': 'Samen op hetzelfde rad',
      'start.infinity': 'Infinity',
      'start.infinity.sub': 'Oneindig door tot je af bent',
      'start.series': NAME,
      'start.series.sub': 'Zoals in de serie: {tricks} tricks en {combos} combo\'s op één rad',
      'start.settings': 'Instellingen',
      'start.rules': 'Spelregels',

      // Spelregels (knop op het startscherm). Zelfde inhoud als de PDF in de
      // map spelregels/. {points}, {min}, {max}, {visible}, {execute}, {first}
      // en {last} vult het spel in uit de instellingen en de levels.
      'rules.title': 'Spelregels',
      'rules.lead': 'Draai aan het rad, doe de trick die het aanwijst en pak punten. Iedereen speelt in zijn eigen level, maar elke trick is evenveel waard. Een {first} kan dus net zo hoog eindigen als een {last}.',

      'rules.play.title': 'Zo speel je',
      'rules.play.1.t': 'Kies een spelvorm',
      'rules.play.1.b': NAME + ', singleplayer, multiplayer of infinity. Bij multiplayer voeg je elke speler toe met een naam en een level.',
      'rules.play.2.t': 'Kies je level',
      'rules.play.2.b': 'Het level bepaalt welke tricks en combo\'s op jouw rad komen.',
      'rules.play.3.t': 'Stel het spel in',
      'rules.play.3.b': 'Hoeveel rondes je speelt, hoeveel tricks er op het rad staan en hoeveel je er daarvan uitvoert.',
      'rules.play.4.t': 'Draai het rad',
      'rules.play.4.b': 'Het rad wijst willekeurig één trick aan. Zelf kiezen kan niet.',
      'rules.play.5.t': 'Doe de trick en tik het resultaat aan',
      'rules.play.5.b': 'Gehaald levert punten op, niet gehaald levert niets op.',
      'rules.play.6.t': 'Speel alle rondes uit',
      'rules.play.6.b': 'Daarna zie je je eindscore, of bij multiplayer de eindstand.',

      'rules.levels.title': 'De levels',
      'rules.levels.a': 'Kies het level dat bij je past: hoog genoeg om uitgedaagd te worden, laag genoeg om je tricks te halen. Elk level heeft zijn eigen lijst met tricks en combo\'s, en het rad kleurt mee met je level.',
      'rules.levels.b': 'Elke trick en elke combo is {points} punten waard, in elk level. Wie in welk level ook speelt, kan dus evenveel punten halen.',

      'rules.rounds.title': 'Rondes en het rad',
      'rules.rounds.1': 'Vooraf kies je hoeveel rondes je speelt. Trickrondes en comborondes stel je apart in.',
      'rules.rounds.2': 'Elke ronde krijg je een nieuw rad met willekeurige tricks uit jouw level. Bijvoorbeeld {visible} tricks op het rad, waarvan je er {execute} uitvoert.',
      'rules.rounds.3': 'Een trick die je in een ronde al gehad hebt, krijg je in die ronde niet nog een keer.',

      'rules.points.title': 'Punten',
      'rules.points.fail.t': 'De trick is niet gelukt',
      'rules.points.fail.b': 'Geen punten. Je gaat door naar de volgende trick.',
      'rules.points.done.t': 'De trick is gelukt',
      'rules.points.done.b': 'Je krijgt de volle {points} punten.',
      'rules.points.landed.t': 'Gehaald én op je voeten geland',
      'rules.points.landed.b': 'Levert extra punten op. Deze knop staat alleen bij tricks waar landen extra telt.',
      'rules.points.ndb.t': 'Een DB-combo, zonder double bounce gedaan',
      'rules.points.ndb.b': 'Dat is moeilijker, dus je krijgt extra punten. Deze knop staat bij elke DB-combo.',
      'rules.points.foam.t': 'Gedaan naar de foam pit of de airbag',
      'rules.points.foam.b': 'Dat is makkelijker en veiliger, dus je krijgt minder punten. Alleen bij tricks waar het mag.',
      'rules.points.dbounce.t': 'Een NDB-trick, toch met double bounce gedaan',
      'rules.points.dbounce.b': 'Minder punten. Kan de trick ook geland of naar de foam pit, dan zet je een vinkje en tellen die knoppen ook minder. Alleen bij tricks waar het mag.',
      'rules.points.note': 'Hoeveel extra of minder? Dat stel je in bij Instellingen op het startscherm. De bedragen hierboven volgen de instellingen van dit apparaat.',

      'rules.terms.title': 'Tricks, combo\'s en double bounce',
      'rules.terms.trick.t': 'Trick',
      'rules.terms.trick.b': 'Eén losse trick, bijvoorbeeld een backflip.',
      'rules.terms.combo.t': 'Combo',
      'rules.terms.combo.b': 'Meerdere tricks achter elkaar. Staan tricks en combo\'s door elkaar op het rad, dan staat er COMBO bij.',
      'rules.terms.ndb.t': 'NDB',
      'rules.terms.ndb.b': 'No double bounce. Je doet de trick op eigen kracht, zonder dat iemand je extra vering geeft.',
      'rules.terms.db.t': 'DB',
      'rules.terms.db.b': 'Double bounce. Iemand anders geeft je extra hoogte.',
      'rules.terms.db.soon': 'Rondes met DB-tricks komen binnenkort.',

      'rules.places.title': 'Vloer en freerun / parkour',
      'rules.places.intro': 'Niet elke trick is voor de trampoline. Ook deze tricks zijn {points} punten waard.',
      'rules.places.floor': 'Tricks die je op de vloer doet, zonder trampoline. Een backflip is daar een stuk moeilijker.',
      'rules.places.freerun': 'Tricks voor freerun en parkour, bijvoorbeeld op of over obstakels.',
      'rules.places.soon': 'Deze lijst komt binnenkort.',
      'rules.places.1': 'Ze doen alleen mee als je dat bij het instellen aanvinkt. Geen vloer of obstakels? Laat het vinkje uit.',
      'rules.places.2': 'Staat het vinkje aan, dan komen ze willekeurig tussen de andere tricks op het rad.',
      'rules.places.3': 'Op het rad en bij de trick staat waar je hem doet. Een vloertrick doe je op de vloer en niet op de trampoline: daar is hij te makkelijk en telt hij niet.',

      // {tricks}, {combos} en {foam} komen uit js/config.js (series).
      'rules.series.title': NAME,
      'rules.series.1': 'De spelvorm van de serie: alleen, één ronde, één rad met tricks en combo\'s door elkaar.',
      'rules.series.2': 'Je voert {tricks} tricks en {combos} combo\'s uit. Vooraf vink je aan wat mee mag doen.',
      'rules.series.3': 'Elk spel heeft evenveel tricks en combo\'s waar extra punten te halen zijn. Zo kan iedereen even hoog eindigen.',
      'rules.series.4': 'Op elk rad mogen minstens {foam} tricks naar de foam pit of de airbag.',
      'rules.series.5': 'Hype combo: los van het rad verzin je zelf één combo en doe je die. Daar krijg je apart punten voor, die bij je eindscore opgeteld worden.',

      'rules.multi.title': 'Multiplayer',
      'rules.multi.1': 'Met {min} tot {max} spelers, ieder in zijn eigen level.',
      'rules.multi.2': 'Om de beurt, in de volgorde van de spelerslijst. Iedereen draait zelf.',
      'rules.multi.3': 'Zelfde level: zelfde rad. Ander level: een eigen rad.',
      'rules.multi.4': 'Iedereen doet evenveel tricks. De meeste punten wint; gelijk deelt de plaats.',

      'rules.infinity.title': 'Infinity',
      'rules.infinity.1': 'Alleen, zonder vast aantal rondes.',
      'rules.infinity.2': 'Kies tricks, combo\'s of allebei door elkaar op één rad.',
      'rules.infinity.3': 'Niet gehaald kost een leven. Levens op? Dan ben je af.',
      'rules.infinity.4': 'Stoppen kan altijd; je ziet dan je score.',

      'rules.tips.title': 'Handig om te weten',
      'rules.tips.1': 'Verkeerd getikt? Met Corrigeer pas je het laatste resultaat aan.',
      'rules.tips.2': 'Ververs de pagina niet tijdens een spel: dan ben je de scores kwijt.',
      'rules.tips.3': 'Geluid en muziek zet je aan of uit met de twee knoppen rechtsboven.',
      'rules.tips.4': 'De instellingen blijven bewaard op het apparaat waarop je speelt.',

      'rules.attempts.title': 'Pogingen',
      'rules.attempts.intro': 'Voor elke trick heb je maximaal 3 pogingen. Haal je hem daarin niet, dan is het Niet gehaald. Een poging is een setje of een echte poging:',
      'rules.attempts.set.t': 'Zetten',
      'rules.attempts.set.b': 'Een setje om te kijken of je de trick kunt halen. Zeg vooraf dat je gaat zetten. Een setje levert geen punten op: ook als je de trick haalt, telt hij niet en moet je hem daarna nog inzetten.',
      'rules.attempts.real.t': 'Inzetten',
      'rules.attempts.real.b': 'Een echte poging. Alleen een ingezette trick levert punten op. Je mag een trick hooguit 2 keer inzetten.',
      'rules.attempts.ways': 'Zo kun je je pogingen gebruiken:',
      'rules.attempts.way.1': '2 keer zetten, 1 keer inzetten.',
      'rules.attempts.way.2': '1 keer zetten, 2 keer inzetten.',
      'rules.attempts.way.3': 'Meteen inzetten. Dan heb je geen setje en dus maar 2 pogingen.',
      'rules.attempts.note': 'Het spel telt de pogingen niet. Houd ze zelf bij en tik het resultaat pas aan als de trick gehaald is of je pogingen op zijn.',

      'rules.inside.title': 'Binnen de trampoline',
      'rules.inside.1': 'Een trick op de trampoline telt alleen als je binnen de trampoline blijft.',
      'rules.inside.2': 'Land je op de rand van de trampoline, dan telt de trick niet.',
      'rules.inside.3': 'Veer je na de landing van de trampoline af, dan telt de trick ook niet.',
      'rules.inside.4': 'Naar de foam pit of de airbag land je daar. Dat mag alleen bij tricks met die optie.',

      'players.title': 'Spelers',
      'players.placeholder': 'Naam van de speler',
      'players.add': 'Toevoegen',
      'players.remove': 'Verwijder {name}',
      'players.empty': 'Nog geen spelers.',
      'players.order': 'De spelers zijn in deze volgorde aan de beurt. Tik op een level om het te wijzigen.',
      'players.level': 'Level van de nieuwe speler',
      'players.level.change': 'Level van {name} wijzigen (nu {category})',
      'players.level.title': 'Level van {name}',
      'players.min': 'Voeg minimaal {n} spelers toe.',
      'players.max': 'Maximaal {n} spelers.',
      'players.duplicate': 'Die naam staat er al in.',

      // De zes rondesoorten (de volgorde staat in js/config.js).
      'round.trick-ndb': 'Tricks NDB',
      'round.trick-db': 'Tricks DB',
      'round.trick-mix': 'Tricks NDB + DB',
      'round.combo-ndb': 'Combo\'s NDB',
      'round.combo-db': 'Combo\'s DB',
      'round.combo-mix': 'Combo\'s NDB + DB',
      // Infinity: wat er op het rad komt (de keuzes staan in js/config.js).
      'round.inf-trick': 'Tricks',
      'round.inf-combo': 'Combo\'s',
      'round.inf-any': 'Mix',
      'round.series': NAME,

      // De serie: één rad met tricks en combo's door elkaar. De onderdelen
      // (vinkjes) staan in js/config.js onder series.parts.
      'series.title': NAME,
      'series.intro': 'Zoals in de serie: één ronde met één rad, met tricks en combo\'s door elkaar. Je voert {tricks} tricks en {combos} combo\'s uit.',
      'series.parts': 'Wat komt er op het rad?',
      'series.parts.hint': 'Vink aan wat mee mag doen. Het rad trekt daar willekeurig uit, dus elk spel is anders. NDB is zonder double bounce, DB is met.',
      'series.part.trick-ndb': 'Tricks NDB',
      'series.part.trick-db': 'Tricks DB',
      'series.part.combo-ndb': 'Combo\'s NDB',
      'series.part.combo-db': 'Combo\'s DB',
      'series.part.floor': 'Vloertricks',
      'series.part.freerun': 'Freerun / parkour',
      'series.part.count': '{n} in dit level',
      'series.part.none': 'Nog niets in {category}',
      'series.foam.hint': 'Op elk rad staan minstens {min} tricks die naar foam pit of airbag mogen.',
      'series.note.none': 'Vink minimaal één onderdeel aan waar dit level iets voor heeft.',
      'series.note.short.trick': '{category} heeft met deze vinkjes {n} tricks. Je voert er {execute} uit in plaats van {quota}.',
      'series.note.short.combo': '{category} heeft met deze vinkjes {n} combo\'s. Je voert er {execute} uit in plaats van {quota}.',
      'series.note.fewer.trick': '{category} heeft met deze vinkjes {n} tricks. Die staan allemaal op het rad, in plaats van {wheel}.',
      'series.note.fewer.combo': '{category} heeft met deze vinkjes {n} combo\'s. Die staan allemaal op het rad, in plaats van {wheel}.',
      'series.note.foam.none': 'In dit level staan nog geen tricks die naar foam pit of airbag mogen. Zodra ze in de lijst staan, komen er minstens {min} op het rad.',
      'series.note.foam.short': '{category} heeft {n} tricks die naar foam pit of airbag mogen, minder dan {min}. Die komen allemaal op het rad.',
      // Eerlijke bonussen: elk spel heeft evenveel items waar extra punten te halen zijn.
      'series.note.bonus.trick': 'Bonus "{bonus}": {category} krijgt {n} van deze tricks per spel, maar niet elk level evenveel ({others}). Zo kan nog niet iedereen even hoog eindigen.',
      'series.note.bonus.combo': 'Bonus "{bonus}": {category} krijgt {n} van deze combo\'s per spel, maar niet elk level evenveel ({others}). Zo kan nog niet iedereen even hoog eindigen.',
      'series.max.plain': 'Hoogst haalbaar: {max} punten. Dat is in elk spel gelijk.',
      'series.max.bonus': 'Hoogst haalbaar: {max} punten ({base} plus {extra} bonus). In elk spel zitten precies {list}.',
      'series.max.trick': '{n} tricks met "{bonus}"',
      'series.max.trick.one': '{n} trick met "{bonus}"',
      'series.max.combo': '{n} combo\'s met "{bonus}"',
      'series.max.combo.one': '{n} combo met "{bonus}"',
      'series.summary': '{slots} vakken op het rad. Je voert er {total} uit: {tricks} tricks en {combos} combo\'s.',

      'infinity.title': 'Infinity instellen',
      'infinity.intro': 'Geen vast aantal rondes: je speelt door tot je levens op zijn of tot je zelf stopt.',
      'infinity.type': 'Wat komt er op het rad?',
      'infinity.kind.inf-trick': 'Tricks',
      'infinity.kind.inf-combo': 'Combo\'s',
      'infinity.kind.inf-any': 'Door elkaar',
      'infinity.available': '{n} in dit level',
      'infinity.lives.title': 'Levens',
      'infinity.lives': 'Aantal levens',
      'infinity.lives.hint': 'Elke "Niet gehaald" kost een leven. Zijn ze op, dan ben je af.',
      'infinity.wheel': 'Het rad',
      'infinity.visible': 'Vakken op het rad',
      'infinity.execute': 'Nieuw rad na',
      'infinity.wheel.hint': 'Na dat aantal keer draaien krijg je een nieuw rad.',

      'setup.title': 'Spel instellen',
      'setup.category': 'Level',
      'setup.category.count': '{tricks} tricks · {combos} combo\'s',
      'setup.rounds': 'Rondes',
      'setup.rounds.hint': 'Kies per soort hoeveel rondes je speelt. 0 doet niet mee. NDB is zonder double bounce, DB is met.',
      'setup.rounds.available': '{n} in dit level',
      'setup.rounds.smallest': 'Minste: {n} ({category})',
      'setup.rounds.empty': 'Niets in {category}',
      'setup.rounds.soon': 'Deze optie komt binnenkort',
      'setup.players': 'Spelers',
      'setup.players.hint': 'Iedereen draait aan het rad van zijn eigen level en voert per ronde evenveel items uit.',
      'setup.trickWheel': 'Trickrad',
      'setup.comboWheel': 'Comborad',
      'setup.visible.trick': 'Tricks op het rad',
      'setup.visible.combo': 'Combo\'s op het rad',
      'setup.execute': 'Daarvan uitvoeren',
      'setup.options': 'Wat doet er mee?',
      'setup.options.hint': 'Vink aan wat er kan op de plek waar je speelt.',
      'setup.allowDb': 'Double bounce toegestaan',
      'setup.allowDb.sub': 'Een NDB-trick waar dat mag kun je dan toch met double bounce doen, voor minder punten.',
      // Vinkjes voor de extra plekken naast de trampoline.
      'setup.place.floor': 'Vloertricks toegestaan',
      'setup.place.freerun': 'Freerun / parkour toegestaan',
      'setup.place.sub.trick': 'Ze komen willekeurig tussen de andere tricks op het rad.',
      'setup.place.sub.combo': 'Ze komen willekeurig tussen de andere combo\'s op het rad.',
      'setup.place.sub.both': 'Ze komen willekeurig tussen de andere tricks en combo\'s op het rad.',
      'setup.note.placeNone.trick': '{place}: {category} heeft hier geen tricks voor. Dat rad blijft zonder.',
      'setup.note.placeNone.combo': '{place}: {category} heeft hier geen combo\'s voor. Dat rad blijft zonder.',
      'setup.note.fewer': '{type}: {category} heeft er {n}. Dat rad krijgt {visible} vakken.',
      'setup.note.limited': '{type}: {category} heeft er {n}. Dat rad krijgt {visible} vakken en iedereen voert er per ronde {execute} uit.',
      'setup.note.none': '{type}: {category} heeft er geen. Die rondes kunnen niet.',
      'setup.note.mixNoDb': '{type}: {category} heeft geen DB-items. Dat rad is alleen NDB.',
      'setup.note.mixNoNdb': '{type}: {category} heeft geen NDB-items. Dat rad is alleen DB.',
      'setup.note.noRounds': 'Kies minimaal één ronde.',
      'setup.summary': 'Per speler: {tricks}× een trick en {combos}× een combo.',
      'setup.start': 'Start het spel',

      'settings.title': 'Instellingen',
      'settings.intro': 'Hoeveel punten elke knop oplevert. De tricklijst bepaalt bij welke tricks een knop verschijnt.',
      'settings.mode.part': 'Deel van de punten',
      'settings.mode.times': 'Veelvoud van de punten',
      'settings.mode.fixed.bonus': 'Vast aantal erbij',
      'settings.mode.fixed.penalty': 'Vast aantal eraf',
      'settings.part.50': 'De helft',
      'settings.part.25': 'Een kwart',
      'settings.part.other': '{n}% van de punten',
      'settings.times.2': 'Dubbele punten',
      'settings.times.3': 'Driedubbele punten',
      'settings.times.other': '{n}× de punten',
      'settings.fixed.bonus': 'Punten erbij',
      'settings.fixed.penalty': 'Punten eraf',
      'settings.example': 'Een trick van {points} punten levert {result} op.',
      'settings.reset': 'Standaardwaarden herstellen',
      'settings.stored': 'De instellingen blijven op dit apparaat bewaard.',
      'settings.notStored': 'Bewaren lukt niet op dit apparaat. De instellingen gelden tot je de pagina sluit.',

      'play.round': '{type} · ronde {n} van {total}',
      'play.round.endless': '∞ {type} · ronde {n}',
      'play.spin.trick': 'Trick {n} van {total}',
      'play.spin.combo': 'Combo {n} van {total}',
      'play.spin.any': 'Draai {n} van {total}',
      // Het vinkje boven de knoppen, bij een trick die met double bounce mag
      // en daarnaast geland of naar de foam pit kan.
      'play.dbToggle': 'Met double bounce gedaan',
      'play.dbToggle.sub': 'Vink aan en tik dan het resultaat aan. De knoppen tellen dan minder.',
      'play.tag.combo': 'COMBO',
      'play.tag.dbcombo': 'DB-COMBO',
      // De serie: de voortgang bovenin, "Tricks 3/10 · Combo's 1/5".
      'play.series.trick': 'Tricks {n}/{total}',
      'play.series.combo': 'Combo\'s {n}/{total}',
      'play.lives': 'Levens: {n} van {total}',
      'play.lifeLost': 'Leven kwijt, nog {n}',
      'play.kind.trick': 'Trick',
      'play.kind.combo': 'Combo',
      'play.tag.db': 'DB',
      'play.tag.db.long': 'Double bounce',
      // De plekken waar je een trick doet. Het korte label staat op het rad,
      // het lange groot in beeld zodra het rad een trick aanwijst.
      'place.floor': 'Vloer',
      'place.freerun': 'Freerun / parkour',
      'play.tag.floor': 'VLOER',
      'play.tag.freerun': 'FREERUN',
      'play.place.trampoline': 'Op de trampoline',
      'play.place.floor': 'Op de vloer',
      'play.place.freerun': 'Freerun / parkour',
      'play.place.floor.note': 'Doe deze {what} op de vloer, niet op de trampoline.',
      'play.place.freerun.note': 'Deze {what} is voor freerun / parkour, niet voor de trampoline.',
      // Groot bovenin, in rondes waar NDB en DB door elkaar staan.
      'play.bounce.db.trick': 'DB-trick',
      'play.bounce.ndb.trick': 'NDB-trick',
      'play.bounce.db.combo': 'DB-combo',
      'play.bounce.ndb.combo': 'NDB-combo',
      'play.spinButton': 'Draai het rad',
      'play.hub': 'DRAAI',
      'play.spinning': 'Het rad draait…',
      'play.turn': 'Aan de beurt',
      'play.newWheel': 'Nieuw rad!',
      'play.score': 'Score',
      'play.standings': 'Tussenstand',
      'play.points': '{n} punten',
      'play.point': '1 punt',
      'play.last': 'Laatste: {entry}',
      'play.correct': 'Corrigeer',
      'play.stop': 'Stoppen',
      'play.sound.on': 'Geluid aan',
      'play.sound.off': 'Geluid uit',
      'play.music.on': 'Muziek aan',
      'play.music.off': 'Muziek uit',
      // De korte naam op de knop; aan of uit zie je aan het pictogram.
      'audio.sound': 'Geluid',
      'audio.music': 'Muziek',

      'outcome.fail': 'Niet gehaald',
      'outcome.done': 'Gehaald',
      'outcome.landed': 'Geland',
      'outcome.ndb': 'NDB uitgevoerd',
      'outcome.foam': 'Foam pit / airbag',
      'outcome.dbounce': 'Met double bounce gedaan',
      'outcome.landed-db': 'Geland, met double bounce',
      'outcome.foam-db': 'Foam pit / airbag, met double bounce',
      // Op de knop: het totaal dat je krijgt, en het verschil met "Gehaald".
      'outcome.unit': 'punten',
      'outcome.unit.one': 'punt',
      'outcome.less': '{n} minder dan gehaald',
      'outcome.more': '{n} extra',

      'entry.single': '{item}: {outcome} ({points})',
      'entry.multi': '{name}, {item}: {outcome} ({points})',

      'correct.title': 'Laatste resultaat corrigeren',

      'stop.title': 'Spel stoppen?',
      'stop.body': 'De scores van dit spel gaan verloren.',
      'stop.confirm': 'Ja, stoppen',
      'stop.body.endless': 'Je gaat naar je eindscore. Doorspelen kan daarna niet meer.',
      'stop.body.empty': 'Je hebt nog niets gespeeld. Je gaat terug naar de start.',
      'stop.confirm.endless': 'Stop en toon score',

      'end.title.single': 'Eindscore',
      'end.title.multi': 'Eindstand',
      'end.winner': 'Winnaar',
      'end.winners': 'Gedeelde eerste plaats',
      'end.overview': 'Alle resultaten',
      'end.newGame': 'Nieuw spel',
      'end.title.endless': 'Infinity',
      'end.endless.out': 'Je bent af. {done} van de {n} gehaald.',
      'end.endless.stopped': 'Gestopt. {done} van de {n} gehaald.',
      'end.series.line': '{done} van de {n} gehaald.',
      'end.again': 'Nog een keer',
      'end.toStart': 'Naar start'
    }
  };

  APP.t = function (key, vars) {
    var table = APP.texts[APP.lang] || APP.texts.nl;
    var text = table[key];
    if (text === undefined) { text = APP.texts.nl[key]; }
    if (text === undefined) { return key; }
    if (vars) {
      text = text.replace(/\{(\w+)\}/g, function (match, name) {
        return vars[name] === undefined ? match : String(vars[name]);
      });
    }
    return text;
  };

  // Bestaat deze tekst? Handig voor keuzes met een eigen naam ("De helft").
  APP.hasText = function (key) {
    var table = APP.texts[APP.lang] || APP.texts.nl;
    return table[key] !== undefined || APP.texts.nl[key] !== undefined;
  };
})();
