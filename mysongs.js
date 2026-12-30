/* The player's own songs. They live only in this browser's storage: nothing is uploaded.
 *
 * A saved song is {id, title, time, key, pickup, notes: [[midi or null for a rest, length, tied?], ...]}
 * with lengths and pickup in quavers. Bars are worked out from it, never stored. */
(function (root) {
  'use strict';
  const BARS = { '4/4': 8, '3/4': 6, '2/4': 4, '6/8': 6 };
  const LENGTHS = [[8, '1'], [6, '2d'], [4, '2'], [3, '4d'], [2, '4'], [1.5, '8d'], [1, '8'], [0.5, '16']];
  const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const LOWEST = 53, HIGHEST = 84;

  function blank() {
    return { id: 'mio-' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), title: '', time: '4/4', key: 0, pickup: 0, notes: [] };
  }

  /* Keeps only what is valid, so that a damaged backup cannot break the page. */
  function clean(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.notes)) return null;
    const time = Object.prototype.hasOwnProperty.call(BARS, raw.time) ? raw.time : '4/4';
    const lengths = LENGTHS.map(l => l[0]);
    return {
      id: /^mio-[a-z0-9]{1,24}$/.test(raw.id) ? raw.id : blank().id,
      title: String(raw.title || '').slice(0, 80),
      time,
      key: Number.isInteger(raw.key) && raw.key >= 0 && raw.key < 12 ? raw.key : 0,
      pickup: Number.isInteger(raw.pickup) && raw.pickup > 0 && raw.pickup < BARS[time] ? raw.pickup : 0,
      notes: raw.notes.slice(0, 2000).filter(n => Array.isArray(n) && lengths.includes(n[1]) &&
        (n[0] === null || (Number.isInteger(n[0]) && n[0] >= LOWEST && n[0] <= HIGHEST)))
        .map(n => (n[2] ? [n[0], n[1], 1] : [n[0], n[1]]))
    };
  }

  /* Converts to the format of songs.js: cuts notes at bar lines and ties the pieces.
   * "@n" marks which saved note each token comes from. fill: complete the last bar with rests. */
  function toSong(saved, fill) {
    const size = BARS[saved.time], bars = [[]];
    let room = saved.pickup || size;
    const add = (midi, length, tied, index) => {
      while (length > 0) {
        if (room === 0) { bars.push([]); room = size; }
        const [q, code] = LENGTHS.find(l => l[0] <= Math.min(length, room));
        length -= q; room -= q;
        const pitch = midi === null ? 'r' : NAMES[midi % 12] + (Math.floor(midi / 12) - 1);
        bars[bars.length - 1].push(pitch + ':' + code + (midi !== null && (length > 0 || tied) ? '~' : '') + (index === undefined ? '' : '@' + index));
      }
    };
    saved.notes.forEach((n, i) => {
      const next = saved.notes[i + 1];
      add(n[0], n[1], !!n[2] && n[0] !== null && !!next && next[0] === n[0], i);
    });
    if ((fill && room > 0) || !saved.notes.length) {
      const start = bars[bars.length - 1].length;
      add(null, room, false);
      const last = bars[bars.length - 1];
      last.push(...last.splice(start).reverse()); // shorter rests first, to land on the beat
    }
    return {
      id: saved.id, section: 'mio', title: saved.title || 'Senza titolo', credit: 'Salvato solo su questo dispositivo.',
      time: saved.time, key: saved.key, pickup: saved.pickup > 0, right: bars.map(b => b.join(' '))
    };
  }

  class MySongs {
    constructor(storage) { this.storage = storage; this.list = this.read(); }
    read() {
      try { const l = JSON.parse(this.storage.getItem('pianola.mine') || '[]'); return Array.isArray(l) ? l.map(clean).filter(Boolean) : []; }
      catch (e) { return []; }
    }
    save() {
      try { this.storage.setItem('pianola.mine', JSON.stringify(this.list)); return true; } catch (e) { return false; }
    }
    find(id) { return this.list.find(s => s.id === id); }
    remove(id) { this.list = this.list.filter(s => s.id !== id); return this.save(); }
    backup() { return JSON.stringify(this.list); }
    /* Adds the songs of a backup without ever overwriting one. Returns how many, or -1 if unreadable. */
    restore(text) {
      let data;
      try { data = JSON.parse(text); } catch (e) { return -1; }
      if (!Array.isArray(data)) return -1;
      let added = 0;
      data.map(clean).filter(Boolean).forEach(s => {
        const same = this.find(s.id);
        if (same && JSON.stringify(same) === JSON.stringify(s)) return;
        if (same) { s.id = blank().id; s.title = (s.title || 'Senza titolo') + ' (copia)'; }
        this.list.push(s); added++;
      });
      return added && !this.save() ? -2 : added;
    }
  }

  const api = { MySongs, blank, clean, toSong, BARS, LENGTHS, LOWEST, HIGHEST };
  root.Mine = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
