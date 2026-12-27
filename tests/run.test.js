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

test('every bar of 6/8 is complete and both hands line up', () => {
  const q = { 16: 0.5, 8: 1, '8d': 1.5, 4: 2, '4d': 3, '2d': 6 };
  const len = b => b.split(' ').reduce((s, t) => s + q[/:(\w+)/.exec(t)[1]], 0);
  for (const s of SONGS) {
    assert.equal(s.right.length, s.left.length);
    s.right.forEach((b, i) => {
      assert.equal(len(b), len(s.left[i]), s.id + ' bar ' + i);
      if (i && i < s.right.length - 1) assert.equal(len(b), 6, s.id + ' bar ' + i);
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
  const t = new Tracker(SONGS[0], false); // G A G E ...
  t.hear(one(67), 1); t.hear(one(71), 2);
  assert.deepEqual(t.results[1], { ok: false, midi: 71 }); assert.equal(t.pos, 1);
  t.hear(one(69), 3); assert.equal(t.results[1].ok, true); assert.equal(t.pos, 2);
});
test('playing on after a mistake keeps the mistake and keeps its place', () => {
  const t = new Tracker(SONGS[0], false);
  t.hear(one(67), 1); t.hear(one(71), 2); t.hear(one(67), 3);
  assert.equal(t.results[1].ok, false); assert.equal(t.results[2].ok, true); assert.equal(t.pos, 3);
});
test('a keyboard set an octave lower still works', () => {
  const t = new Tracker(SONGS[0], false);
  t.hear(one(55), 1); t.hear(one(59), 2);
  assert.equal(t.results[0].ok, true); assert.equal(t.results[1].midi, 71);
});
test('both hands: a wrong left note is marked, a late one is still matched', () => {
  const t = new Tracker(SONGS[0], true), n = (midi, strength) => ({ midi, strength });
  t.hear([n(67, 1), n(50, 0.8)], 1);
  assert.equal(t.results[0].ok, true); assert.equal(t.leftResults[0].ok, false);
  t.hear([n(48, 1)], 1.5);
  assert.equal(t.leftResults[0].ok, true); assert.equal(t.pos, 1);
});
test('finds its place again after a note that was not heard', () => {
  const t = new Tracker(SONGS[0], false); // G A G E G A G E D ...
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
