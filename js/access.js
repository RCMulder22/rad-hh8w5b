/* Toegangscode. Online staat de tricklijst versleuteld (data/tricks.js zet
   dan GAME_DATA_LOCKED in plaats van GAME_DATA). Wie de site opent vult één
   keer de code in; hier wordt daar de sleutel van uitgerekend en de lijst
   ontsleuteld. Het apparaat onthoudt de sleutel (niet de code), zodat de code
   een volgende keer niet meer nodig is.

   De code staat nergens in deze bestanden. Zonder de juiste code is de lijst
   niet te lezen: de berekening van de sleutel is bewust traag (PBKDF2), zodat
   raden veel rekentijd kost. tools/toegangscode.ps1 en tools/publiceer.ps1
   rekenen precies hetzelfde.

   In de projectmap zelf (en bij publiceren zonder code) staat de lijst
   gewoon leesbaar in data/tricks.js: dan is er geen codescherm. */
(function () {
  'use strict';
  var APP = window.APP = window.APP || {};
  var cfg = APP.config.access || {};
  var locked = window.GAME_DATA_LOCKED || null;
  var subtle = window.crypto && window.crypto.subtle;

  function fromBase64(text) {
    var binary = window.atob(text);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) { bytes[i] = binary.charCodeAt(i); }
    return bytes;
  }

  function toBase64(bytes) {
    var binary = '';
    for (var i = 0; i < bytes.length; i++) { binary += String.fromCharCode(bytes[i]); }
    return window.btoa(binary);
  }

  function ascii(text) {
    var bytes = new Uint8Array(text.length);
    for (var i = 0; i < text.length; i++) { bytes[i] = text.charCodeAt(i) & 255; }
    return bytes;
  }

  // Uit de sleutel twee sleutels: `label` is 'enc' (versleutelen) of 'mac' (zegel).
  function subKey(master, label) {
    return subtle.importKey('raw', master, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
      .then(function (key) { return subtle.sign('HMAC', key, ascii(label)); })
      .then(function (bits) { return new Uint8Array(bits); });
  }

  // Probeert de lijst te openen met deze sleutel (32 bytes). Geeft een belofte
  // met true als het gelukt is; GAME_DATA staat dan klaar. Het zegel wordt
  // eerst gecontroleerd: klopt de sleutel niet, dan gebeurt er verder niets.
  function open(master) {
    var iv = fromBase64(locked.iv);
    var data = fromBase64(locked.data);
    var signed = new Uint8Array(iv.length + data.length);
    signed.set(iv, 0);
    signed.set(data, iv.length);
    return subKey(master, 'mac').then(function (macKey) {
      return subtle.importKey('raw', macKey, { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    }).then(function (key) {
      return subtle.verify('HMAC', key, fromBase64(locked.mac), signed);
    }).then(function (valid) {
      if (!valid) { return false; }
      return subKey(master, 'enc').then(function (encKey) {
        return subtle.importKey('raw', encKey, { name: 'AES-CBC' }, false, ['decrypt']);
      }).then(function (key) {
        return subtle.decrypt({ name: 'AES-CBC', iv: iv }, key, data);
      }).then(function (plain) {
        // De ontsleutelde tekst is het bestand data/tricks.js zelf.
        (new Function(new window.TextDecoder('utf-8').decode(plain)))();
        return !!window.GAME_DATA;
      });
    }).catch(function () { return false; });
  }

  // De sleutel die bij een code hoort.
  function derive(code) {
    return subtle.importKey('raw', new window.TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits'])
      .then(function (key) {
        return subtle.deriveBits({ name: 'PBKDF2', salt: fromBase64(locked.salt), iterations: locked.iter, hash: 'SHA-256' }, key, 256);
      })
      .then(function (bits) { return new Uint8Array(bits); });
  }

  function remember(master) {
    try { window.localStorage.setItem(cfg.storageKey, toBase64(master)); } catch (e) { /* alleen voor dit bezoek */ }
  }

  function forget() {
    try { window.localStorage.removeItem(cfg.storageKey); } catch (e) { /* niets te wissen */ }
  }

  APP.Access = {
    // Moet de lijst nog geopend worden?
    locked: function () { return !!locked && !window.GAME_DATA; },
    // Kan deze browser dat? (Alleen via https of op de eigen computer.)
    supported: function () { return !!subtle && !!window.TextEncoder && !!window.Promise; },
    // Opent de lijst met wat dit apparaat onthouden heeft. Belofte: gelukt?
    restore: function () {
      var saved = null;
      try { saved = window.localStorage.getItem(cfg.storageKey); } catch (e) { saved = null; }
      if (!saved) { return Promise.resolve(false); }
      var master;
      try { master = fromBase64(saved); } catch (e) { forget(); return Promise.resolve(false); }
      return open(master).then(function (ok) {
        if (!ok) { forget(); }   // de code is gewijzigd: opnieuw invullen
        return ok;
      });
    },
    // Probeert een code. Belofte: klopt hij? Dan onthoudt het apparaat dat.
    unlock: function (code) {
      code = String(code || '').replace(/\s+/g, '');
      if (!code || code.length > 64) { return Promise.resolve(false); }
      return derive(code).then(function (master) {
        return open(master).then(function (ok) {
          if (ok) { remember(master); }
          return ok;
        });
      }).catch(function () { return false; });
    }
  };
})();
