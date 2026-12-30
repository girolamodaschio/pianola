// Run with: node --test tests/
'use strict';
const test = require('node:test'), assert = require('node:assert');
const Detector = require('../detector.js'), Tracker = require('../tracker.js'), SONGS = require('../songs.js');

function play(events, sr, seconds) {
  const out = new Float32Array(sr * seconds);
  for (const e of events) {
    const f = 440 * Math.pow(2, (e.midi - 69) / 12), start = Math.round(e.t * sr), n = Math.round((e.d || 0.4) * sr);
    for (let i = 0; i < n + sr * 0.08; i++) {
      const rel = i > n ? 1 - (i - n) / (sr * 0.08) : 1;
      let s = 0; for (let h = 1; h <= 7; h++) s += Math.sin(2 * Math.PI * f * h * i / sr) / h;
      out[start + i] += 0.1 * s * rel * Math.min(1, i / 200) * Math.exp(-2 * i / sr);
    }
  }
  return out;
}
function listen(audio, sr) {
  const d = new Detector(sr), buf = new Float32Array(Detector.FRAME), heard = [], hop = Math.round(sr * 0.025);
  for (let end = hop; end < audio.length; end += hop) {
    const s = Math.max(0, end - Detector.FRAME);
    buf.fill(0); buf.set(audio.subarray(s, end), Detector.FRAME - (end - s));
    const r = d.process(buf, end / sr); if (r) heard.push(r);
  }
  return heard;
}

test('every bar is complete and both hands line up', () => {
  const q = { 16: 0.5, 8: 1, '8d': 1.5, 4: 2, '4d': 3, 2: 4, '2d': 6, 1: 8 };
  const len = b => b.split(' ').reduce((s, t) => s + q[/:(\w+)/.exec(t)[1]], 0);
  for (const s of SONGS) {
    const full = { '6/8': 6, '3/4': 6, '4/4': 8 }[s.time || '6/8'];
    if (s.left) assert.equal(s.right.length, s.left.length);
    if (s.pickup) assert.equal(len(s.right[0]) + len(s.right[s.right.length - 1]), full, s.id + ' first and last bar');
    s.right.forEach((b, i) => {
      if (s.left) assert.equal(len(b), len(s.left[i]), s.id + ' bar ' + i);
      if (!s.pickup || (i && i < s.right.length - 1)) assert.equal(len(b), full, s.id + ' bar ' + i);
    });
  }
  assert.equal(len(SONGS[1].right[0]) + len(SONGS[1].right[22]), 6);
});

for (const sr of [44100, 48000]) test('names every key from C3 to D6 at ' + sr + ' Hz', () => {
  const keys = Array.from({ length: 39 }, (_, i) => 48 + i);
  const heard = listen(play(keys.map((midi, i) => ({ midi, t: 0.5 + i * 0.5 })), sr, 21), sr);
  assert.deepEqual(heard.map(h => h[0].midi), keys);
});

test('silence, background noise and knocks are ignored', () => {
  let seed = 1; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  for (const level of [0, 0.002, 0.02, 0.1]) for (const kind of ['white', 'dull', 'knocks']) {
    let low = 0;
    const a = new Float32Array(48000 * 5).map((_, i) => {
      const w = rand(); low += 0.05 * (w - low);
      return level * (kind === 'white' ? w : low * 6 * (kind === 'knocks' ? 0.1 + 5 * Math.exp(-(i % 24000) / 2400) : 1));
    });
    assert.equal(listen(a, 48000).length, 0, kind + ' ' + level);
  }
});

const one = m => [{ midi: m, strength: 1 }];
test('a wrong note replaces the written one, then can be corrected', () => {
  const t = new Tracker(SONGS[0]); // G A G E ...
  t.hear(one(67), 1); t.hear(one(71), 2);
  assert.deepEqual(t.results[1], { ok: false, midi: 71 }); assert.equal(t.pos, 1);
  t.hear(one(69), 3); assert.equal(t.results[1].ok, true); assert.equal(t.pos, 2);
});
test('playing on after a mistake keeps the mistake and keeps its place', () => {
  const t = new Tracker(SONGS[0]);
  t.hear(one(67), 1); t.hear(one(71), 2); t.hear(one(67), 3);
  assert.equal(t.results[1].ok, false); assert.equal(t.results[2].ok, true); assert.equal(t.pos, 3);
});
test('a keyboard set an octave lower still works', () => {
  const t = new Tracker(SONGS[0]);
  t.hear(one(55), 1); t.hear(one(59), 2);
  assert.equal(t.results[0].ok, true); assert.equal(t.results[1].midi, 71);
});
test('both hands: a wrong left note is marked, a late one is still matched', () => {
  const t = new Tracker(SONGS[0], { bothHands: true }), n = (midi, strength) => ({ midi, strength });
  t.hear([n(67, 1), n(50, 0.8)], 1);
  assert.equal(t.results[0].ok, true); assert.equal(t.leftResults[0].ok, false);
  t.hear([n(48, 1)], 1.5);
  assert.equal(t.leftResults[0].ok, true); assert.equal(t.pos, 1);
});
test('finds its place again after a note that was not heard', () => {
  const t = new Tracker(SONGS[0]); // G A G E G A G E D ...
  t.hear(one(67), 1); // A is missed
  [67, 64, 67].forEach((m, i) => t.hear(one(m), 2 + i));
  assert.equal(t.pos, 5); assert.equal(t.results[1], undefined);
  assert.ok([2, 3, 4].every(i => t.results[i].ok));
});
test('repeated notes played quickly after a semiquaver are all heard', () => {
  const keys = [67, 69, 67, 64, 64], at = [0.5, 1, 1.17, 1.5, 1.9];
  const heard = listen(play(keys.map((midi, i) => ({ midi, t: at[i], d: 0.14 })), 48000, 3), 48000);
  assert.deepEqual(heard.map(h => h[0].midi), keys);
});

test('canon voices sung together are consonant on every main beat', () => {
  // Overlay the voices as they really overlap: a wrong transcription would clash.
  const midi = p => ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 })[p[0]] + 12 * (Number(p[1]) + 1);
  const q = { 8: 1, 4: 2, '4d': 3, 2: 4, '2d': 6, 1: 8 };
  for (const s of SONGS.filter(x => x.entries && x.id !== 'jubilate')) {
    const at = (bar, beat) => { let t = 0; for (const n of s.right[bar].split(' ')) { const [, p, d] = /^(\w+):(\w+)/.exec(n); if (beat < t + q[d]) return p === 'r' ? null : midi(p); t += q[d]; } };
    const n = s.entries.length, len = s.right.length / n;
    for (let b = 0; b < len; b++) {
      const chord = s.entries.map(e => at(e + b, 0));
      for (const x of chord) for (const y of chord) assert.ok(![1, 2, 11].includes(Math.abs(x - y) % 12), s.id + ' bar ' + b + ': ' + chord);
    }
  }
});
test('transposed exercises expect the transposed notes', () => {
  const t = new Tracker(SONGS.find(s => s.id === 'cinque'), { shift: 2 });
  assert.deepEqual(t.steps.map(s => s.midi), [62, 64, 66, 67, 69, 67, 66, 64, 62]);
});
test('singing the note just played does not count as a mistake', () => {
  const t = new Tracker(SONGS.find(s => s.id === 'cinque'), { singing: true });
  t.hear(one(60), 1); t.hear(one(48), 1.4); t.hear(one(62), 2);
  assert.equal(t.pos, 2); assert.ok(t.results.every(r => r.ok));
});
test('a mistake just before a repeated note stays marked', () => {
  const t = new Tracker(SONGS.find(s => s.id === 'jubilate')); // C D E C C B ...
  [72, 74, 76, 74, 72, 71].forEach((m, i) => t.hear(one(m), i + 1));
  assert.equal(t.pos, 6); assert.deepEqual(t.results.map(r => r.ok), [true, true, true, false, true, true]);
});

const Mine = require('../mysongs.js');
const saved = o => Object.assign(Mine.blank(), o);
test('own songs: notes are cut at the bar line and tied', () => {
  const s = Mine.toSong(saved({ time: '3/4', notes: [[60, 4], [66, 8], [null, 1]] }), true);
  assert.deepEqual(s.right, ['C4:2@0 F#4:4~@1', 'F#4:2d@1', 'r:8@2 r:8 r:2']);
  const t = new Tracker(s);
  assert.deepEqual(t.steps.map(x => x.midi), [60, 66]);
});
test('own songs: pickup, ties and an empty song', () => {
  const s = Mine.toSong(saved({ time: '4/4', pickup: 2, notes: [[67, 2], [72, 8, 1], [72, 2], [74, 2, 1], [76, 4]] }), true);
  assert.equal(s.right[0], 'G4:4@0'); assert.equal(s.right[1], 'C5:1~@1');
  assert.equal(new Tracker(s).steps.length, 4);
  assert.equal(new Tracker(Mine.toSong(saved({}), true)).steps.length, 0);
});
test('own songs: storage, backup and damaged data', () => {
  const box = {}, storage = { getItem: k => (k in box ? box[k] : null), setItem: (k, v) => { box[k] = v; } };
  const a = new Mine.MySongs(storage); a.list.push(saved({ title: 'Uno', notes: [[60, 2]] })); assert.ok(a.save());
  const text = a.backup(), b = new Mine.MySongs(storage);
  assert.equal(b.list[0].title, 'Uno'); assert.equal(b.restore(text), 0);
  b.list[0].notes.push([62, 2]); assert.equal(b.restore(text), 1); assert.equal(b.list.length, 2);
  assert.equal(b.restore('nope'), -1); assert.equal(b.restore('{}'), -1);
  assert.deepEqual(Mine.clean({ notes: [['x', 2], [60, 7], [200, 2], [64, 2]], time: '9/9', key: 99, id: '<b>' }).notes, [[64, 2]]);
  assert.equal(new Mine.MySongs(null).save(), false);
});
