/* Follows the player through the song and decides which written note each sound refers to. */
(function (root) {
  'use strict';
  const LETTERS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const toMidi = p => LETTERS[p[0]] + (p[1] === '#' ? 1 : 0) + 12 * (Number(p[p.length - 1]) + 1);
  const QUAVERS = { 16: 0.5, 8: 1, '8d': 1.5, 4: 2, '4d': 3, 2: 4, '2d': 6, 1: 8 };
  const SPLIT = 60; // with both hands, middle C and above belongs to the right hand

  function parseHand(bars, shift) {
    let id = 0, tied = null;
    return bars.map(bar => {
      let at = 0;
      return bar.split(' ').map(token => {
        const m = /^(r|[A-G]#?\d):(\w+?)(~?)(?:@(\d+))?(?:=(.+))?$/.exec(token);
        const n = { rest: m[1] === 'r', pitch: m[1], dur: m[2], tie: !!m[3], source: m[4] === undefined ? null : Number(m[4]), lyric: (m[5] || '').replace(/~/g, '\u00a0'), at };
        at += QUAVERS[m[2]];
        if (!n.rest) {
          n.midi = toMidi(m[1]) + shift;
          n.continues = !!tied;
          n.id = tied ? tied.id : id++; // tied notes share one id: they are struck once
          tied = n.tie ? n : null;
        }
        return n;
      });
    });
  }

  class Tracker {
    /* options: bothHands, shift (semitones), singing (the player also sings along) */
    constructor(song, options) {
      const o = options || {};
      this.singing = !!o.singing;
      this.right = parseHand(song.right, o.shift || 0);
      this.left = o.bothHands && song.left ? parseHand(song.left, o.shift || 0) : null;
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
      this.slip = null;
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
      const slip = this.slip;
      this.slip = null;
      if (same(this.pos)) {
        const i = this.pos, wrong = this.results[i];
        this.accept(i, midi, now);
        // If the next note is the same key, this may be that one rather than a correction.
        if (wrong && same(i + 1)) this.slip = { step: i, wrong };
        return true;
      }
      if (slip && same(this.pos + 1)) {
        this.results[slip.step] = slip.wrong;
        this.results[this.pos] = { ok: true, midi: this.steps[this.pos].midi };
        return this.accept(this.pos + 1, midi, now);
      }
      // The same key still ringing or bouncing, not a new mistake.
      if (this.lastHit && this.lastHit.midi === midi && now - this.lastHit.time < 0.3) return false;
      // The voice joining in on the note just played is not a new key.
      const last = this.steps[this.pos - 1];
      if (this.singing && last && (midi - last.midi) % 12 === 0 && now - this.rightAt < 1) return false;
      this.astray.push(midi);
      this.lastHit = { midi, time: now };
      if (this.findPlace()) return true;
      // After a mistake the player may simply carry on: follow them.
      if (this.results[this.pos] && same(this.pos + 1)) return this.accept(this.pos + 1, midi, now);
      this.results[this.pos] = { ok: false, midi: this.place(midi + this.octave, this.steps[this.pos].midi) };
      return true;
    }

    /* If a note went unheard or was skipped, the last three notes will match the song a
     * little further on: jump there. A voice can cover some notes, so when singing two are enough. Skipped notes stay unmarked, or show what was played. */
    findPlace() {
      return this.matchAhead(3, 5) || (this.singing &&
        (this.matchAhead(2, 3) || (this.pos === this.steps.length - 2 && this.matchAhead(1, 1)) || this.matchLoosely()));
    }

    // Do the last n notes heard fit the song, up to `reach` notes further on?
    matchAhead(n, reach) {
      const heard = this.astray;
      if (heard.length < n) return false;
      const last = heard.slice(-n);
      for (let j = this.pos; j <= this.pos + reach && j + n <= this.steps.length; j++) {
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

    // Same idea, but some of the notes in between may be missing too.
    matchLoosely() {
      const heard = this.astray.slice(-5), n = heard.length, fits = (m, i) => (m - this.steps[i].midi) % 12 === 0;
      if (n < 3) return false;
      for (let j = this.pos + 2; j <= this.pos + 9 && j < this.steps.length; j++) {
        if (!fits(heard[n - 1], j)) continue;
        const hits = [j];
        for (let h = n - 2, i = j - 1; h >= 0 && i >= this.pos; i--) if (fits(heard[h], i)) { hits.push(i); h--; }
        if (hits.length < 3 || hits.length < n - 1) continue;
        for (let i = this.pos; i <= j; i++) this.results[i] = hits.includes(i) ? { ok: true, midi: this.steps[i].midi } : undefined;
        this.pos = j + 1;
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
      this.rightAt = now;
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
