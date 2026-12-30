/* Finds which piano keys were just struck. No dependencies, works on raw samples.
 *
 * On every attack it compares the sound right after it with the sound right before it,
 * so notes that are still ringing are ignored, then explains what is new as a sum of
 * piano-like notes (non-negative least squares on harmonic templates). */
(function (root) {
  'use strict';
  const FRAME = 16384;      // samples the caller must supply on every call
  const FFT = 8192;
  const LOW = 45, HIGH = 86; // A2..D6

  function makeFFT(n) {
    const cos = new Float32Array(n / 2), sin = new Float32Array(n / 2), rev = new Uint32Array(n);
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
    const bits = Math.log2(n);
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); rev[i] = r; }
    const re = new Float32Array(n), im = new Float32Array(n);
    // Magnitude spectrum of a Hann-windowed slice, zero padded to n.
    return function (x, start, len) {
      re.fill(0); im.fill(0);
      for (let i = 0; i < len; i++) re[rev[i]] = x[start + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / len)) * 4 / len;
      for (let size = 2; size <= n; size *= 2) {
        const half = size / 2, step = n / size;
        for (let i = 0; i < n; i += size) for (let j = 0, k = 0; j < half; j++, k += step) {
          const a = i + j, b = a + half;
          const tr = re[b] * cos[k] + im[b] * sin[k], ti = im[b] * cos[k] - re[b] * sin[k];
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        }
      }
      const mag = new Float32Array(n / 2);
      for (let i = 0; i < n / 2; i++) mag[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]);
      return mag;
    };
  }

  class Detector {
    constructor(sampleRate) {
      this.singing = false; // a voice over the piano hides part of each attack: listen harder
      this.sr = sampleRate;
      this.win = sampleRate > 60000 ? 8192 : 4096;
      this.short = makeFFT(2048);
      this.long = makeFFT(FFT);
      this.lastBin = Math.ceil(4200 * FFT / sampleRate);
      this.templates = this.buildTemplates();
      this.reset();
    }

    reset() { this.onset = null; this.noise = 0.0005; this.level = 0; this.armed = true; }

    buildTemplates() {
      const out = [], width = FFT / this.win; // zero-padding factor
      for (let m = LOW; m <= HIGH; m++) {
        const f0 = 440 * Math.pow(2, (m - 69) / 12), t = new Float32Array(this.lastBin);
        for (let h = 1; h <= 12; h++) {
          const c = f0 * h * Math.sqrt(1 + 0.0003 * h * h) * FFT / this.sr, amp = Math.pow(h, -0.7);
          for (let b = Math.max(0, Math.ceil(c - 2 * width)); b <= c + 2 * width && b < this.lastBin; b++) {
            const d = (b - c) / (2 * width);
            t[b] = Math.max(t[b], amp * Math.pow(Math.cos(Math.PI * d / 2), 2));
          }
        }
        let s = 0; for (const v of t) s += v * v; s = Math.sqrt(s);
        for (let i = 0; i < t.length; i++) t[i] /= s;
        out.push(t);
      }
      this.gram = out.map(a => Float32Array.from(out, b => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; }));
      return out;
    }

    /* x: the latest FRAME samples; now: seconds. Returns null or [{midi, strength}], strongest first. */
    process(x, now) {
      let e = 0;
      for (let i = FRAME - 2048; i < FRAME; i++) e += x[i] * x[i];
      const rms = this.level = Math.sqrt(e / 2048);
      this.noise = rms < this.noise ? 0.8 * this.noise + 0.2 * rms : Math.min(this.noise * 1.004, 0.02);

      if (this.onset === null) {
        const f = this.flux(x);
        if (f < (this.singing ? 0.15 : 0.2)) this.armed = true;
        if (this.armed && rms > Math.max(0.0012, this.noise * 2.5) && f > (this.singing ? 0.22 : 0.33)) {
          this.onset = now; this.armed = false;
        }
        return null;
      }
      if (now - this.onset < 0.125) return null;
      const back = Math.round((now - this.onset + 0.05) * this.sr);
      this.onset = null; this.armed = true; // the flux of this attack has passed: be ready for a quick next note
      return this.analyse(x, Math.max(0, FRAME - this.win - back));
    }

    // Share of the current short-time spectrum that was not there 50 ms ago.
    flux(x) {
      const gap = Math.round(0.05 * this.sr);
      const a = this.short(x, FRAME - 2048 - gap, 2048), b = this.short(x, FRAME - 2048, 2048);
      const lo = Math.floor(100 * 2048 / this.sr), hi = Math.ceil(3500 * 2048 / this.sr);
      let up = 0, all = 1e-9;
      for (let i = lo; i < hi; i++) { up += Math.max(0, b[i] - a[i]); all += b[i]; }
      return up / all;
    }

    /* A struck note puts nearly all its energy in a few narrow peaks, and holds them.
     * Knocks, breath and background noise do neither. */
    isTone(x, y, lo) {
      const p = y.map(v => v * v);
      let total = 1e-12, top = 0;
      for (let i = lo; i < p.length; i++) total += p[i];
      for (let k = 0; k < 6; k++) {
        let m = lo;
        for (let i = lo; i < p.length; i++) if (p[i] > p[m]) m = i;
        for (let i = Math.max(lo, m - 4); i <= m + 4 && i < p.length; i++) { top += p[i]; p[i] = 0; }
      }
      const a = this.short(x, FRAME - 4096, 2048), b = this.short(x, FRAME - 2048, 2048);
      let ab = 0, aa = 1e-12, bb = 1e-12;
      for (let i = 5; i < 150; i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; }
      const share = top / total, steady = ab / Math.sqrt(aa * bb);
      return share > 0.95 || (share > 0.85 && steady > 0.9);
    }

    analyse(x, preStart) {
      const pre = this.long(x, preStart, this.win), post = this.long(x, FRAME - this.win, this.win);
      // A key struck again while still ringing, or the one an octave above it, leaves
      // almost nothing new: then subtract less.
      // Not when singing: a voice swelling on a held note would look the same.
      return this.explain(x, pre, post, 1.1) || (this.singing ? null
        : this.explain(x, pre, post, 0.5) || this.explain(x, pre, post, 0.15));
    }

    explain(x, pre, post, share) {
      const n = this.lastBin, y = new Float32Array(n), lo = Math.floor(95 * FFT / this.sr);
      let peak = 0;
      for (let i = lo; i < n; i++) { y[i] = Math.max(0, post[i] - share * pre[i]); if (y[i] > peak) peak = y[i]; }
      if (peak < 0.0004) return null;
      if (!this.isTone(x, y, lo)) return null;
      let energy = 0;
      for (let i = lo; i < n; i++) { y[i] = y[i] < 0.02 * peak ? 0 : Math.sqrt(y[i] / peak); energy += y[i] * y[i]; }

      const T = this.templates, k = T.length, c = new Float32Array(k), w = new Float32Array(k).fill(0.1);
      for (let i = 0; i < k; i++) { let s = 0; for (let b = lo; b < n; b++) s += T[i][b] * y[b]; c[i] = Math.max(0, s - 0.05); }
      for (let it = 0; it < 150; it++) for (let i = 0; i < k; i++) {
        let s = 1e-6; const g = this.gram[i];
        for (let j = 0; j < k; j++) s += g[j] * w[j];
        w[i] *= c[i] / s;
      }
      const max = Math.max.apply(null, w), found = [];
      // How well one note, or a few, explain the sound: rejects speech, knocks and noise.
      let fit = 0; for (let i = 0; i < k; i++) if (w[i] > 0.15 * max) fit += w[i] * c[i];
      this.fit = fit / energy;
      if (this.fit < 0.45) return null;
      for (let i = 0; i < k; i++) if (w[i] > 0.15 * max) found.push({ midi: LOW + i, strength: w[i] / max });
      return found.sort((a, b) => b.strength - a.strength);
    }
  }
  Detector.FRAME = FRAME;
  root.Detector = Detector;
  if (typeof module !== 'undefined') module.exports = Detector;
})(typeof window !== 'undefined' ? window : globalThis);
