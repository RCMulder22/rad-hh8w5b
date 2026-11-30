/* Het rad: tekenen op een canvas en uitdraaien naar een vooraf gekozen vak.
   De wijzer staat rechts (op 3 uur), zodat de naam in het aangewezen vak
   gewoon horizontaal leesbaar is. Kleuren en lettertype komen uit css/theme.css;
   de vakkleuren kunnen per rad worden vervangen door tinten van een levelkleur. */
(function () {
  'use strict';
  var APP = window.APP = window.APP || {};

  function mod(value, m) { return ((value % m) + m) % m; }

  function parseHex(color) {
    var hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(color).trim());
    if (!hex) { return null; }
    var h = hex[1];
    if (h.length === 3) { h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; }
    return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
  }

  // Kiest lichte of donkere tekst bij een vakkleur.
  function isDark(color) {
    var rgb = parseHex(color);
    if (!rgb) { return true; }
    return (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) < 150;
  }

  // Mengt een kleur met zwart (amount < 0) of wit (amount > 0).
  function shade(color, amount) {
    var rgb = parseHex(color);
    if (!rgb) { return color; }
    var target = amount < 0 ? 0 : 255;
    var k = Math.abs(amount);
    return '#' + rgb.map(function (channel) {
      var value = Math.round(channel + (target - channel) * k).toString(16);
      return value.length < 2 ? '0' + value : value;
    }).join('');
  }

  // Vier tinten van één levelkleur, zo geordend dat buren van elkaar verschillen.
  function shades(color) {
    if (!parseHex(color)) { return null; }
    return [color, shade(color, -0.3), shade(color, 0.28), shade(color, -0.5)];
  }

  // Knipt een naam in stukjes waar een regel mag afbreken: bij spaties en na
  // een koppelteken ("full-up-full-down" mag dus over twee regels).
  function tokens(name) {
    var out = [];
    String(name).split(/\s+/).filter(Boolean).forEach(function (word) {
      var parts = word.match(/[^-]+-?|-/g) || [word];
      parts.forEach(function (part, index) { out.push({ text: part, space: index === 0 }); });
    });
    return out;
  }

  // Verdeelt de stukjes over hooguit `maxLines` regels van hooguit `width` breed.
  function wrap(ctx, toks, width, maxLines) {
    var lines = [];
    var line = '';
    for (var i = 0; i < toks.length; i++) {
      var attempt = line ? line + (toks[i].space ? ' ' : '') + toks[i].text : toks[i].text;
      if (ctx.measureText(attempt).width <= width) {
        line = attempt;
      } else {
        if (!line) { return null; }
        lines.push(line);
        line = toks[i].text;
        if (lines.length >= maxLines || ctx.measureText(line).width > width) { return null; }
      }
    }
    if (line) { lines.push(line); }
    return lines.length <= maxLines ? lines : null;
  }

  // Een lange naam met uitleg tussen haakjes aan het eind mag op het rad
  // zonder die uitleg: "dubbel full (met stall ...)" wordt "dubbel full…".
  // Het resultaatscherm toont altijd de volledige naam.
  function shortName(name) {
    var match = /^(.+?)\s*\([^()]*\)\s*$/.exec(name);
    return match ? match[1] + '…' : null;
  }

  function Wheel(container) {
    this.container = container;
    this.canvas = container.querySelector('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.items = [];        // [{ name, tag }]
    this.used = [];
    this.highlight = null;
    this.colors = null;     // eigen vakkleuren, of null voor die uit het thema
    this.rotation = 0;      // graden, met de klok mee
    this.spinning = false;
    this.readTheme();
    var self = this;
    if (window.ResizeObserver) {
      this.observer = new ResizeObserver(function () { self.draw(); });
      this.observer.observe(container);
    } else {
      window.addEventListener('resize', function () { self.draw(); });
    }
  }

  Wheel.shades = shades;

  Wheel.prototype.readTheme = function () {
    var cs = window.getComputedStyle(this.container);
    function read(name, fallback) {
      var value = cs.getPropertyValue(name).trim();
      return value || fallback;
    }
    this.theme = {
      colors: read('--wheel-colors', '#e63946, #f4a261, #2a9d8f, #457b9d').split(',').map(function (c) { return c.trim(); }).filter(Boolean),
      textLight: read('--wheel-text-light', '#ffffff'),
      textDark: read('--wheel-text-dark', '#111111'),
      used: read('--wheel-used', '#343945'),
      usedText: read('--wheel-used-text', '#7c8494'),
      rim: read('--wheel-rim', '#0b0d12'),
      peg: read('--wheel-peg', '#ffffff'),
      line: read('--wheel-line', 'rgba(0,0,0,0.35)'),
      glow: read('--wheel-highlight', '#ffffff'),
      tag: read('--wheel-tag', '#ffffff'),
      tagText: read('--wheel-tag-text', '#111111'),
      font: read('--font-display', 'sans-serif')
    };
  };

  // Vakkleuren voor dit rad, bv. de tinten van een level. null = thema.
  Wheel.prototype.setColors = function (colors) {
    this.colors = colors && colors.length ? colors.slice() : null;
    this.draw();
  };

  Wheel.prototype.setItems = function (items, used) {
    this.items = items.slice();
    this.used = used ? used.slice() : items.map(function () { return false; });
    this.highlight = null;
    // Begin met de wijzer midden in een vak in plaats van op een scheidslijn.
    if (!this.spinning && this.items.length) { this.pointAt(0); }
    this.draw();
  };

  Wheel.prototype.setUsed = function (used) {
    this.used = used.slice();
    this.draw();
  };

  Wheel.prototype.setHighlight = function (index) {
    this.highlight = index;
    this.draw();
  };

  Wheel.prototype.sliceColor = function (index) {
    var colors = this.colors || this.theme.colors;
    var n = this.items.length;
    var k = colors.length;
    // Voorkom dat het laatste vak dezelfde kleur krijgt als het eerste.
    if (index === n - 1 && n > 2 && k > 2 && index % k === 0) { return colors[1]; }
    return colors[index % k];
  };

  Wheel.prototype.draw = function () {
    var size = this.container.clientWidth;
    if (!size) { return; }
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    var px = Math.round(size * dpr);
    if (this.canvas.width !== px) { this.canvas.width = px; this.canvas.height = px; }
    var ctx = this.ctx;
    var theme = this.theme;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    var n = this.items.length;
    var R = size / 2;
    var rim = R * 0.05;
    var rOut = R - rim;
    ctx.translate(R, R);

    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fillStyle = theme.rim;
    ctx.fill();
    if (!n) { return; }

    var a = Math.PI * 2 / n;
    var i;

    // Vakken
    for (i = 0; i < n; i++) {
      var dim = this.used[i] && i !== this.highlight;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, rOut, i * a, (i + 1) * a);
      ctx.closePath();
      ctx.fillStyle = dim ? theme.used : this.sliceColor(i);
      ctx.fill();
      if (n > 1) {
        ctx.lineWidth = Math.max(1, R * 0.006);
        ctx.strokeStyle = theme.line;
        ctx.stroke();
      }
    }

    // Namen, van het midden naar de rand, rechts uitgelijnd tegen de rand.
    var rIn = R * 0.275;                     // net buiten de knop in het midden (24% van het rad)
    var rEnd = rOut - R * 0.035;
    var maxFs = R * (n <= 8 ? 0.14 : 0.1);   // weinig vakken: grotere letters
    var minFs = Math.max(8, R * 0.038);
    var comfortFs = R * 0.055;               // vanaf hier is een naam prettig leesbaar
    var step = Math.max(0.5, R * 0.004);
    var maxLines = n <= 10 ? 4 : 3;
    var half = a / 2 >= Math.PI / 2 - 0.01 ? Infinity : Math.tan(a / 2);
    var font = theme.font;
    ctx.textBaseline = 'middle';

    // Waar begint een blok van `count` regels, gezien de punt van het vak?
    function startFor(count, lh) {
      return Math.max(rIn, half === Infinity ? 0 : (count * lh / 2) / half + R * 0.02);
    }

    // Grootste lettertype waarbij de naam binnen het vak past, of null.
    function fit(toks, end) {
      for (var fs = maxFs; fs >= minFs; fs -= step) {
        ctx.font = '700 ' + fs + 'px ' + font;
        var lh = fs * 1.06;
        for (var count = 1; count <= maxLines; count++) {
          var room = end - startFor(count, lh);
          if (room <= 0) { continue; }
          var lines = wrap(ctx, toks, room, count);
          if (lines) { return { fs: fs, lh: lh, lines: lines }; }
        }
      }
      return null;
    }

    for (i = 0; i < n; i++) {
      var item = this.items[i];
      var name = String(item.name);
      var faded = this.used[i] && i !== this.highlight;
      var textColor = faded ? theme.usedText : (isDark(this.sliceColor(i)) ? theme.textLight : theme.textDark);
      var end = rEnd;

      ctx.save();
      ctx.rotate(i * a + a / 2);

      // Label aan de rand, bv. "DB".
      if (item.tag) {
        var tagFs = Math.max(8, R * 0.05);
        ctx.font = '700 ' + tagFs + 'px ' + font;
        var tagW = ctx.measureText(item.tag).width + tagFs * 0.7;
        var tagH = tagFs * 1.35;
        var x0 = rEnd - tagW;
        var radius = tagH / 2;
        ctx.beginPath();
        ctx.moveTo(x0 + radius, -tagH / 2);
        ctx.lineTo(rEnd - radius, -tagH / 2);
        ctx.arc(rEnd - radius, 0, radius, -Math.PI / 2, Math.PI / 2);
        ctx.lineTo(x0 + radius, tagH / 2);
        ctx.arc(x0 + radius, 0, radius, Math.PI / 2, Math.PI * 1.5);
        ctx.closePath();
        ctx.fillStyle = faded ? theme.usedText : theme.tag;
        ctx.fill();
        ctx.fillStyle = faded ? theme.used : theme.tagText;
        ctx.textAlign = 'center';
        ctx.fillText(item.tag, x0 + tagW / 2, tagFs * 0.06);
        end = x0 - R * 0.025;
      }

      // Eerst de volledige naam; past die alleen heel klein, dan de korte vorm.
      var layout = fit(tokens(name), end);
      var shorter = shortName(name);
      if (shorter && (!layout || layout.fs < comfortFs)) {
        var alt = fit(tokens(shorter), end);
        if (alt && (!layout || alt.fs >= layout.fs * 1.15)) { layout = alt; }
      }
      if (!layout) {
        // Past zelfs het kleinste lettertype niet: afkappen op twee regels.
        ctx.font = '700 ' + minFs + 'px ' + font;
        var lhMin = minFs * 1.06;
        var room = end - startFor(2, lhMin);
        var text = (shorter || name).replace(/…$/, '');
        var cut = null;
        while (text.length > 1 && !cut) {
          text = text.slice(0, -1);
          cut = wrap(ctx, tokens(text.trim() + '…'), room, 2);
        }
        layout = { fs: minFs, lh: lhMin, lines: cut || ['…'] };
      }

      ctx.font = '700 ' + layout.fs + 'px ' + font;
      ctx.fillStyle = textColor;
      ctx.textAlign = 'right';
      for (var l = 0; l < layout.lines.length; l++) {
        var y = (l - (layout.lines.length - 1) / 2) * layout.lh;
        ctx.fillText(layout.lines[l], end, y);
      }
      ctx.restore();
    }

    // Aangewezen vak: de rest dimmen en een rand eromheen.
    if (this.highlight !== null && this.highlight < n) {
      var h = this.highlight;
      if (n > 1) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, rOut, (h + 1) * a, (h + n) * a);
        ctx.closePath();
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fill();
      }
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, rOut, h * a, (h + 1) * a);
      ctx.closePath();
      ctx.lineWidth = Math.max(2, R * 0.022);
      ctx.lineJoin = 'round';
      ctx.strokeStyle = theme.glow;
      ctx.stroke();
    }

    // Pennen op de rand, waar de wijzer langs tikt.
    ctx.fillStyle = theme.peg;
    for (i = 0; i < n && n > 1; i++) {
      ctx.beginPath();
      ctx.arc(Math.cos(i * a) * (R - rim / 2), Math.sin(i * a) * (R - rim / 2), rim * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  Wheel.prototype.applyRotation = function (degrees) {
    this.rotation = degrees;
    this.canvas.style.transform = 'rotate(' + degrees + 'deg)';
  };

  // Welk vak staat er bij deze stand onder de wijzer?
  Wheel.prototype.sliceAt = function (degrees) {
    var n = this.items.length;
    if (!n) { return -1; }
    return Math.floor(mod(-degrees, 360) / (360 / n)) % n;
  };

  // Zet het rad zonder animatie met vak `index` onder de wijzer.
  Wheel.prototype.pointAt = function (index) {
    var n = this.items.length;
    if (!n) { return; }
    this.applyRotation(mod(-(index + 0.5) * (360 / n), 360));
  };

  // Draait uit naar vak `index`. handlers: { onTick, onDone }.
  Wheel.prototype.spinTo = function (index, handlers) {
    var self = this;
    var cfg = APP.config.spin;
    var n = this.items.length;
    var slice = 360 / n;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Niet precies in het midden van het vak stoppen: dat houdt het spannend.
    var target = (index + 0.12 + Math.random() * 0.76) * slice;
    var from = this.rotation;
    var turns = cfg.minTurns + Math.floor(Math.random() * (cfg.maxTurns - cfg.minTurns + 1));
    var delta = mod(-target - from, 360) + 360 * (reduce ? 1 : turns);
    var duration = reduce ? 1200 : cfg.durationMs + Math.random() * cfg.jitterMs;
    var power = cfg.easePower;
    var startTime = null;
    var lastSlice = this.sliceAt(from);
    var finished = false;
    var frameId = null;
    var timerId = null;

    function finish() {
      if (finished) { return; }
      finished = true;
      if (frameId !== null) { window.cancelAnimationFrame(frameId); }
      if (timerId !== null) { window.clearTimeout(timerId); }
      self.applyRotation(mod(from + delta, 360));
      self.spinning = false;
      if (handlers && handlers.onDone) { handlers.onDone(index); }
    }

    function frame(now) {
      if (finished) { return; }
      if (startTime === null) { startTime = now; }
      var p = Math.min(1, (now - startTime) / duration);
      var eased = 1 - Math.pow(1 - p, power);
      self.applyRotation(from + delta * eased);
      var current = self.sliceAt(self.rotation);
      if (current !== lastSlice) {
        lastSlice = current;
        if (handlers && handlers.onTick) { handlers.onTick(); }
      }
      if (p >= 1) { finish(); } else { frameId = window.requestAnimationFrame(frame); }
    }

    this.spinning = true;
    frameId = window.requestAnimationFrame(frame);
    // Vangnet: als de browser het tabblad pauzeert, komt het rad toch uit.
    timerId = window.setTimeout(finish, duration + 400);
  };

  APP.Wheel = Wheel;
})();
