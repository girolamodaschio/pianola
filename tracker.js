/* Follows the player through the song and decides which written note each sound refers to. */
(function (root) {
  'use strict';
  const LETTERS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const toMidi = p => LETTERS[p[0]] + 12 * (Number(p[1]) + 1);
  const QUAVERS = { 16: 0.5, 8: 1, '8d': 1.5, 4: 2, '4d': 3, '2d': 6 };
  const SPLIT = 60; // with both hands, middle C and above belongs to the right hand

  function parseHand(bars) {
    let id = 0, tied = null;
    return bars.map(bar => {
      let at = 0;
      return bar.split(' ').map(token => {
        const m = /^(r|[A-G]\d):(\w+?)(~?)(?:=(.+))?$/.exec(token);
        const n = { rest: m[1] === 'r', pitch: m[1], dur: m[2], tie: !!m[3], lyric: (m[4] || '').replace(/~/g, '\u00a0'), at };
        at += QUAVERS[m[2]];
        if (!n.rest) {
          n.midi = toMidi(m[1]);
          n.continues = !!tied;
          n.id = tied ? tied.id : id++; // tied notes share one id: they are struck once
          tied = n.tie ? n : null;
        }
        return n;
      });
    });
  }

  class Tracker {
    constructor(song, bothHands) {
      this.right = parseHand(song.right);
      this.left = bothHands ? parseHand(song.left) : null;
      this.steps = [];
      this.right.forEach((bar, b) => bar.forEach(n => {
        if (n.rest || n.continues) return;
        const l = this.left && this.left[b].find(x => !x.rest && x.at === n.at);
        this.steps[n.id] = { midi: n.midi, bar: b, left: l ? { id: l.id, midi: l.midi } : null };
      }));
      this.reset(0);
    }

    // Results are keyed by note id: {ok, midi}. Everything from `from` onwards is cleared.
    reset(from) {
      const old = from ? this.results : [], oldLeft = from ? this.leftResults : [];
      this.results = old.slice(0, from);
      const firstLeft = this.steps.slice(from).find(s => s.left);
      this.leftResults = firstLeft ? oldLeft.slice(0, firstLeft.left.id) : oldLeft;
      this.pos = from;
      this.octave = 0;
      this.lastHit = null;
      this.astray = []; // notes heard since the last right one
    }

    get done() { return this.pos >= this.steps.length; }

    /* notes: Detector output. Returns true when something on the score changed. */
    hear(notes, now) {
      if (this.done && !this.left) return false;
      let melody = notes[0], bass = null;
      const step = this.steps[this.pos];
      if (this.left) {
        bass = notes.find(n => n.midi < SPLIT && n.strength >= 0.5);
        const high = notes.filter(n => n.midi >= SPLIT);
        const echo = n => bass && [12, 19, 24, 28, 31, 36].includes(n.midi - bass.midi);
        const wanted = step && high.find(n => (n.midi - step.midi) % 12 === 0 && n.strength >= (echo(n) ? 0.3 : 0.18));
        melody = wanted || high.find(n => n.strength >= (echo(n) ? 0.8 : 0.45));
      }
      let changed = false;
      const before = this.pos;
      if (melody && !this.done) changed = this.judge(melody.midi, now);
      if (bass) changed = this.judgeBass(bass.midi, melody ? before : null, now) || changed;
      if (changed) this.lastTime = now;
      return changed;
    }

    judge(midi, now) {
      const same = i => i < this.steps.length && (midi - this.steps[i].midi) % 12 === 0;
      if (same(this.pos)) return this.accept(this.pos, midi, now);
      // The same key still ringing or bouncing, not a new mistake.
      if (this.lastHit && this.lastHit.midi === midi && now - this.lastHit.time < 0.3) return false;
      this.astray.push(midi);
      this.lastHit = { midi, time: now };
      if (this.findPlace()) return true;
      // After a mistake the player may simply carry on: follow them.
      if (this.results[this.pos] && same(this.pos + 1)) return this.accept(this.pos + 1, midi, now);
      this.results[this.pos] = { ok: false, midi: this.place(midi + this.octave, this.steps[this.pos].midi) };
      return true;
    }

    /* If a note went unheard or was skipped, the last three notes will match the song a
     * little further on: jump there. Skipped notes stay unmarked, or show what was played. */
    findPlace() {
      const heard = this.astray, n = 3;
      if (heard.length < n) return false;
      const last = heard.slice(-n);
      for (let j = this.pos; j <= this.pos + 5 && j + n <= this.steps.length; j++) {
        if (!last.every((m, k) => (m - this.steps[j + k].midi) % 12 === 0)) continue;
        const wrong = heard.slice(0, -n).slice(-(j - this.pos));
        for (let i = this.pos; i < j; i++) {
          const m = j > this.pos ? wrong[i - this.pos] : undefined;
          this.results[i] = m === undefined ? undefined
            : { ok: (m - this.steps[i].midi) % 12 === 0, midi: this.place(m + this.octave, this.steps[i].midi) };
          if (this.results[i] && this.results[i].ok) this.results[i].midi = this.steps[i].midi;
        }
        for (let k = 0; k < n; k++) this.results[j + k] = { ok: true, midi: this.steps[j + k].midi };
        this.pos = j + n;
        this.astray = [];
        return true;
      }
      return false;
    }

    accept(i, midi, now) {
      this.astray = [];
      this.octave = this.steps[i].midi - midi; // keyboards are often set an octave off
      this.results[i] = { ok: true, midi: this.steps[i].midi };
      this.lastHit = { midi, time: now };
      this.pos = i + 1;
      return true;
    }

    judgeBass(midi, struckWith, now) {
      let i = struckWith;
      const open = k => k !== null && this.steps[k] && this.steps[k].left && !(this.leftResults[this.steps[k].left.id] || {}).ok;
      if (!open(i)) {
        // Hands not quite together: attach to the note just played, or to the next one.
        i = this.pos > 0 && now - (this.lastTime || -9) < 1.2 && open(this.pos - 1) ? this.pos - 1 : this.pos;
        if (!open(i)) return false;
      }
      const l = this.steps[i].left, ok = (midi - l.midi) % 12 === 0;
      this.leftResults[l.id] = { ok, midi: ok ? l.midi : this.place(midi, l.midi) };
      return true;
    }

    // Keep a wrong note close enough to the written one to fit on the staff.
    place(midi, near) {
      while (midi - near > 12) midi -= 12;
      while (near - midi > 12) midi += 12;
      return midi;
    }
  }

  root.Tracker = Tracker;
  if (typeof module !== 'undefined') module.exports = Tracker;
})(typeof window !== 'undefined' ? window : globalThis);
