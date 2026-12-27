(function () {
  'use strict';
  const VF = Vex.Flow, $ = id => document.getElementById(id);
  const NAMES = ['Do', 'Do♯', 'Re', 'Re♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];
  const KEYS = ['c', 'c#', 'd', 'd#', 'e', 'f', 'f#', 'g', 'g#', 'a', 'a#', 'b'];
  const OK = '#1d7a4c', BAD = '#c4231c';
  const name = midi => NAMES[midi % 12];

  const store = {
    get(k) { try { return localStorage.getItem('pianola.' + k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem('pianola.' + k, v); } catch (e) { /* private browsing */ } }
  };

  let song = SONGS.find(s => s.id === store.get('song')) || SONGS[0];
  let bothHands = store.get('left') === '1';
  let tracker, systems = [];

  /* ---------- score ---------- */

  function vexNote(n, clef, result) {
    if (n.rest) {
      return new VF.StaveNote({ clef, keys: [clef === 'bass' ? 'd/3' : 'b/4'], duration: n.dur + 'r' });
    }
    const midi = result ? result.midi : n.midi, dotted = n.dur.endsWith('d');
    const key = KEYS[midi % 12];
    const note = new VF.StaveNote({
      clef, keys: [key + '/' + (Math.floor(midi / 12) - 1)], duration: n.dur.replace('d', ''), dots: dotted ? 1 : 0, auto_stem: true
    });
    if (dotted) VF.Dot.buildAndAttach([note], { all: true });
    if (key.length > 1 && !n.continues) note.addModifier(new VF.Accidental('#'), 0);
    if (result) {
      const color = result.ok ? OK : BAD;
      note.setStyle({ fillStyle: color, strokeStyle: color });
      note.setLedgerLineStyle({ strokeStyle: color, fillStyle: color, lineWidth: 1.4 });
    }
    return note;
  }

  function buildVoice(bar, clef, results) {
    const notes = bar.map(n => vexNote(n, clef, n.rest ? null : results[n.id]));
    const ticks = bar.reduce((s, n) => s + { 16: 0.5, 8: 1, '8d': 1.5, 4: 2, '4d': 3, '2d': 6 }[n.dur], 0);
    const voice = new VF.Voice({ num_beats: ticks * 2, beat_value: 16 }).setStrict(false).addTickables(notes);
    // Beam per dotted crotchet, the way 6/8 is written.
    const beams = [];
    for (const half of [0, 3]) {
      const group = notes.filter((_, i) => bar[i].at >= half && bar[i].at < half + 3 && !bar[i].rest && /^(8d?|16)$/.test(bar[i].dur));
      const idx = group.map(g => notes.indexOf(g));
      if (group.length > 1 && idx[idx.length - 1] - idx[0] === idx.length - 1) {
        const beam = new VF.Beam(group, true);
        beams.push(beam);
      }
    }
    return { notes, voice, beams };
  }

  function svgText(svg, x, y, cls, content) {
    const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    t.setAttribute('x', x); t.setAttribute('y', y); t.setAttribute('class', cls);
    t.textContent = content; svg.appendChild(t);
  }
  function svgRect(svg, x, y, w, h, cls) {
    const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    r.setAttribute('x', x); r.setAttribute('y', y); r.setAttribute('width', w); r.setAttribute('height', h);
    r.setAttribute('rx', 7); r.setAttribute('class', cls); return r;
  }

  function drawSystem(sys) {
    const { el, bars, width, first, last } = sys;
    const lyrics = song.right.some(b => b.includes('='));
    const treble = 2, namesY = 130;
    const bassTop = lyrics ? 148 : 130;
    const height = bothHands ? bassTop + 142 : (lyrics ? 168 : 150);
    el.textContent = '';
    const renderer = new VF.Renderer(el, VF.Renderer.Backends.SVG);
    renderer.resize(width, height);
    const ctx = renderer.getContext(), svg = el.querySelector('svg');
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    svg.setAttribute('class', 'system');
    svg.removeAttribute('style'); svg.removeAttribute('width'); svg.removeAttribute('height');

    const intro = (bothHands ? 14 : 2) + 44 + (first ? 34 : 0);
    const weight = b => (tracker.right[b].length > 1 ? 1.6 : 0.6) + tracker.right[b].length;
    const total = bars.reduce((s, b) => s + weight(b), 0);
    // A short last line keeps normal spacing instead of stretching across the page.
    const usable = (width - intro - 6) * (last ? Math.min(1, total / sys.typical * 1.1) : 1);
    let x = bothHands ? 14 : 2;
    const placed = { right: [], left: [] }, touch = [];
    bars.forEach((b, i) => {
      const w = usable * weight(b) / total + (i === 0 ? intro - (bothHands ? 14 : 2) : 0);
      const make = (y, clef) => {
        const s = new VF.Stave(x, y, w, { space_above_staff_ln: 3 });
        if (i === 0) { s.addClef(clef); if (first) s.addTimeSignature('6/8'); }
        if (b === tracker.right.length - 1) s.setEndBarType(VF.Barline.type.END);
        return s;
      };
      const staves = [make(treble, 'treble')];
      const parts = [buildVoice(tracker.right[b], 'treble', tracker.results)];
      if (bothHands) {
        staves.push(make(bassTop, 'bass'));
        parts.push(buildVoice(tracker.left[b], 'bass', tracker.leftResults));
      }
      const start = Math.max.apply(null, staves.map(s => s.getNoteStartX()));
      staves.forEach(s => { s.setNoteStartX(start); s.setContext(ctx).draw(); });
      if (bothHands) {
        const join = type => new VF.StaveConnector(staves[0], staves[1]).setType(type).setContext(ctx).draw();
        if (i === 0) { join(VF.StaveConnector.type.BRACE); join(VF.StaveConnector.type.SINGLE_LEFT); }
        join(b === tracker.right.length - 1 ? VF.StaveConnector.type.BOLD_DOUBLE_RIGHT : VF.StaveConnector.type.SINGLE_RIGHT);
      }
      const formatter = new VF.Formatter();
      parts.forEach(p => formatter.joinVoices([p.voice]));
      formatter.format(parts.map(p => p.voice), x + w - start - 14);
      parts.forEach((p, h) => {
        p.voice.draw(ctx, staves[h]);
        p.beams.forEach(beam => beam.setContext(ctx).draw());
        const bar = tracker[h ? 'left' : 'right'][b];
        p.notes.forEach((v, k) => placed[h ? 'left' : 'right'].push({ v, n: bar[k] }));
      });
      x += w;
    });

    const mid = v => (v.getNoteHeadBeginX() + v.getNoteHeadEndX()) / 2;
    for (const hand of ['right', 'left']) {
      const list = placed[hand], results = hand === 'left' ? tracker.leftResults : tracker.results;
      const y = hand === 'left' ? bassTop + 120 : namesY;
      list.forEach((p, i) => {
        const { n, v } = p;
        if (n.rest) return;
        if (n.tie || (n.continues && i === 0)) {
          const next = n.tie && list[i + 1];
          const ends = n.tie ? { first_note: v, last_note: next ? next.v : null } : { first_note: null, last_note: v };
          new VF.StaveTie(Object.assign(ends, { first_indices: [0], last_indices: [0] })).setContext(ctx).draw();
        }
        if (n.continues) return;
        const r = results[n.id], cx = mid(v);
        const wrong = r && !r.ok;
        svgText(svg, cx, y, 'name' + (wrong ? ' played' : r ? ' ok' : ''), wrong ? '✗' + name(r.midi) : name(n.midi));
        if (hand === 'left') return;
        if (n.lyric) svgText(svg, cx, y + 18, 'lyric', n.lyric);
        touch.push({ x: cx, id: n.id });
        if (n.id === tracker.pos) {
          svg.insertBefore(svgRect(svg, cx - 17, treble + 8, 34, namesY - treble - 2, 'cursor'), svg.firstChild);
        }
      });
    }
    touch.forEach((t, i) => {
      const a = i ? (touch[i - 1].x + t.x) / 2 : t.x - 22, b = i < touch.length - 1 ? (touch[i + 1].x + t.x) / 2 : t.x + 26;
      const r = svgRect(svg, a, 0, b - a, height, 'hit');
      r.setAttribute('data-step', t.id);
      svg.appendChild(r);
    });
  }

  function layout() {
    const box = $('score'), css = box.clientWidth;
    if (!css) return;
    const scale = css > 700 ? 1.22 : 1, width = Math.floor(css / scale);
    const perLine = width > 860 ? 4 : width > 560 ? 3 : 2;
    box.textContent = ''; systems = [];
    const count = tracker.right.length, pickup = song.right[0].split(' ').length === 1 ? 1 : 0;
    const groups = [];
    for (let b = 0; b < count;) {
      const n = perLine + (b === 0 ? pickup : 0);
      groups.push(Array.from({ length: Math.min(n, count - b) }, (_, i) => b + i));
      b += n;
    }
    const weigh = g => g.reduce((s, b) => s + 1.6 + tracker.right[b].length, 0);
    const typical = groups.length > 1 ? weigh(groups[groups.length - 2]) : weigh(groups[0]);
    groups.forEach((bars, i) => {
      const el = document.createElement('div');
      box.appendChild(el);
      const sys = { el, bars, width, typical, first: i === 0, last: i === groups.length - 1 };
      systems.push(sys);
      drawSystem(sys);
    });
  }

  const systemOf = pos => {
    const s = tracker.steps[Math.min(pos, tracker.steps.length - 1)];
    return systems.find(y => y.bars.includes(s.bar));
  };

  function follow() {
    const sys = systemOf(tracker.pos);
    if (!sys) return;
    const r = sys.el.getBoundingClientRect(), top = document.querySelector('header').offsetHeight;
    if (r.top < top || r.bottom > window.innerHeight - 20) {
      window.scrollTo({ top: window.scrollY + r.top - top - 12, behavior: 'smooth' });
    }
  }

  /* ---------- status ---------- */

  function say(parts) {
    const p = $('status'); p.textContent = '';
    parts.forEach(t => {
      if (typeof t === 'string') { p.appendChild(document.createTextNode(t)); return; }
      const b = document.createElement('b'); b.className = t[1]; b.textContent = t[0]; p.appendChild(b);
    });
  }

  function report() {
    if (tracker.done) {
      const all = tracker.results.concat(tracker.leftResults).filter(Boolean), good = all.filter(r => r.ok).length;
      say(good === all.length ? [['Bravissimo!', 'ok'], ' Tutte le note giuste.']
        : ['Finito: ', [good + ' giuste', 'ok'], ', ', [(all.length - good) + ' sbagliate', 'bad'], '.']);
      return;
    }
    const want = name(tracker.steps[tracker.pos].midi), r = tracker.results[tracker.pos];
    if (r) say(['Hai suonato ', [name(r.midi), 'bad'], ', qui c’è ', [want, 'ok'], '. Riprova o vai avanti.']);
    else if (mic.on) say(['Suona ', [want, ''], '.']);
    else say(['Accendi il microfono e suona ', [want, ''], '.']);
  }

  function start() {
    tracker = new Tracker(song, bothHands);
    $('title').textContent = song.title;
    $('credit').textContent = song.credit;
    document.querySelectorAll('#songs button').forEach(b => b.setAttribute('aria-current', String(b.dataset.id === song.id)));
    $('left').setAttribute('aria-pressed', String(bothHands));
    layout(); report();
  }

  function goTo(step) {
    tracker.reset(step);
    systems.forEach(drawSystem);
    report(); follow();
  }

  /* ---------- microphone ---------- */

  const mic = { on: false, busy: false };

  function showMic() {
    $('mic').setAttribute('aria-pressed', String(mic.on));
    $('mic-label').textContent = mic.on ? 'Spegni microfono' : mic.busy ? 'Un attimo…' : 'Accendi microfono';
    if (!mic.on) $('level').style.transform = 'scaleX(0)';
  }

  async function micOn() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      say([['Questo browser non può usare il microfono.', 'bad'], ' Apri la pagina in Safari, con indirizzo https.']);
      return;
    }
    mic.busy = true; showMic();
    // Safari only starts audio when this is created directly in the tap.
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = mic.ctx = new Ctx();
    ctx.resume();
    try {
      // The default voice processing would erase or distort the notes.
      mic.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
      });
      await ctx.resume();
    } catch (e) {
      mic.busy = false; micOff();
      const denied = e.name === 'NotAllowedError';
      say(denied ? [['Microfono bloccato.', 'bad'], ' In Safari tocca «aA» nella barra dell’indirizzo, poi Impostazioni sito web › Microfono › Consenti.']
        : [['Non riesco ad accendere il microfono.', 'bad'], ' Controlla che nessun’altra app lo stia usando e riprova.']);
      return;
    }
    const node = ctx.createAnalyser();
    node.fftSize = Detector.FRAME;
    mic.source = ctx.createMediaStreamSource(mic.stream);
    mic.source.connect(node);
    const detector = new Detector(ctx.sampleRate), frame = new Float32Array(Detector.FRAME);
    mic.stream.getAudioTracks()[0].addEventListener('ended', () => { micOff(); report(); });
    mic.on = true; mic.busy = false;
    const from = ctx.currentTime + 0.5; // let the buffer fill before listening
    let shown = 0;
    mic.timer = setInterval(() => {
      if (ctx.state !== 'running') return;
      node.getFloatTimeDomainData(frame);
      const notes = detector.process(frame, ctx.currentTime);
      if (++shown % 3 === 0) {
        const db = 20 * Math.log10(detector.level + 1e-6);
        $('level').style.transform = 'scaleX(' + Math.min(1, Math.max(0, (db + 65) / 55)).toFixed(2) + ')';
      }
      if (notes && ctx.currentTime > from) heard(notes, ctx.currentTime);
    }, 25);
    keepAwake(); showMic(); report();
  }

  function micOff() {
    clearInterval(mic.timer);
    if (mic.stream) mic.stream.getTracks().forEach(t => t.stop());
    if (mic.ctx && mic.ctx.state !== 'closed') mic.ctx.close();
    if (mic.lock) mic.lock.release().catch(() => {});
    mic.on = false; mic.stream = mic.ctx = mic.lock = null;
    showMic();
  }

  async function keepAwake() {
    try { if (navigator.wakeLock) mic.lock = await navigator.wakeLock.request('screen'); } catch (e) { /* optional */ }
  }

  function heard(notes, now) {
    const before = systemOf(tracker.pos);
    if (!tracker.hear(notes, now)) return;
    const after = systemOf(tracker.pos);
    drawSystem(before);
    if (after !== before) drawSystem(after);
    report(); follow();
  }

  /* ---------- controls ---------- */

  SONGS.forEach(s => {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.id = s.id; b.textContent = s.title;
    b.addEventListener('click', () => { song = s; store.set('song', s.id); start(); window.scrollTo(0, 0); });
    $('songs').appendChild(b);
  });
  $('left').addEventListener('click', () => { bothHands = !bothHands; store.set('left', bothHands ? '1' : '0'); start(); });
  $('restart').addEventListener('click', () => goTo(0));
  $('mic').addEventListener('click', () => { if (mic.busy) return; if (mic.on) { micOff(); report(); } else micOn(); });
  $('score').addEventListener('click', e => {
    const step = e.target.getAttribute && e.target.getAttribute('data-step');
    if (step !== null && step !== undefined) goTo(Number(step));
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && mic.on) { mic.ctx.resume(); keepAwake(); }
  });
  let width = 0, pending;
  window.addEventListener('resize', () => {
    clearTimeout(pending);
    pending = setTimeout(() => { if ($('score').clientWidth !== width) { width = $('score').clientWidth; layout(); } }, 150);
  });

  start();
  width = $('score').clientWidth;
})();
