(function () {
  'use strict';
  const VF = Vex.Flow, $ = id => document.getElementById(id);
  const ITALIAN = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
  const NATURAL = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const QUAVERS = { 16: 0.5, 8: 1, '8d': 1.5, 4: 2, '4d': 3, 2: 4, '2d': 6, 1: 8 };
  // Major keys by semitones above C, with the letters their signature alters.
  const MAJOR = [['C', ''], ['Db', 'BEADG'], ['D', 'FC'], ['Eb', 'BEA'], ['E', 'FCGD'], ['F', 'B'],
    ['F#', 'FCGDAE'], ['G', 'F'], ['Ab', 'BEAD'], ['A', 'FCG'], ['Bb', 'BE'], ['B', 'FCGDA']];
  const SECTIONS = [['natale', 'Natale'], ['classici', 'Classici'], ['voce', 'Riscaldamento'], ['mio', 'I miei brani']];
  const TOP = 84, BOTTOM = 53; // transposing keeps the song on, or close to, the staff
  const OK = '#1d7a4c', BAD = '#c4231c';

  const store = {
    get(k) { try { return localStorage.getItem('pianola.' + k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem('pianola.' + k, v); } catch (e) { /* private browsing */ } }
  };

  let blocked = null; // storage can be switched off altogether
  try { blocked = window.localStorage; } catch (e) { /* songs then last only for this visit */ }
  const mine = new Mine.MySongs(blocked);
  const sectionOf = s => s.section || 'natale';
  const songsIn = id => (id === 'mio' ? mine.list.map(s => Mine.toSong(s, true)) : SONGS.filter(s => sectionOf(s) === id));

  let song = SONGS.concat(songsIn('mio')).find(s => s.id === store.get('song')) || SONGS[0];
  let section = sectionOf(song);
  let mode = 'play'; // 'play', 'edit' or 'empty' (no songs of your own yet)
  let bothHands = store.get('left') === '1';
  let showNames = store.get('names') !== '0';
  let shift = 0;
  let tracker, systems = [];

  /* ---------- keys and note names ---------- */

  const keyOf = semitones => MAJOR[((semitones % 12) + 12) % 12];
  const pretty = p => ITALIAN[p[0]] + (p[1] === '#' ? '♯' : p[1] === 'b' ? '♭' : '');

  /* How a key of the piano is written in the current key: letter, sign, octave, and the
   * sign (usual) that letter already has in the key signature. */
  function spell(midi) {
    const [tonic, altered] = keyOf(shift + (song.key || 0)), flats = tonic[1] === 'b' || tonic === 'F', sign = flats ? 'b' : '#';
    const pc = midi % 12, sounds = (l, s) => (NATURAL[l] + (s === '#' ? 1 : s === 'b' ? 11 : 0)) % 12 === pc;
    const make = (l, s) => ({
      letter: l, sign: s, usual: altered.includes(l) ? sign : '',
      octave: Math.floor((midi - (s === '#' ? 1 : s === 'b' ? -1 : 0)) / 12) - 1
    });
    for (const l of 'CDEFGAB') { const s = altered.includes(l) ? sign : ''; if (sounds(l, s)) return make(l, s); }
    for (const l of 'CDEFGAB') if (sounds(l, '')) return make(l, '');
    for (const l of 'CDEFGAB') if (sounds(l, sign)) return make(l, sign);
  }
  const name = midi => { const s = spell(midi); return pretty(s.letter + s.sign); };

  function canShift(by) {
    const all = tracker.steps.map(s => s.midi), next = shift + by;
    return next >= -6 && next <= 11 && Math.min.apply(null, all) + by >= BOTTOM && Math.max.apply(null, all) + by <= TOP;
  }

  /* ---------- score ---------- */

  // signs: accidentals already printed in this bar, which hold until the bar line.
  function vexNote(n, clef, result, signs) {
    if (n.rest) {
      const dot = n.dur.endsWith('d');
      const rest = new VF.StaveNote({ clef, keys: [clef === 'bass' ? 'd/3' : 'b/4'], duration: n.dur.replace('d', '') + 'r', dots: dot ? 1 : 0 });
      if (dot) VF.Dot.buildAndAttach([rest], { all: true });
      return rest;
    }
    const midi = result ? result.midi : n.midi, dotted = n.dur.endsWith('d');
    const s = spell(midi);
    const note = new VF.StaveNote({
      clef, keys: [s.letter + s.sign + '/' + s.octave], duration: n.dur.replace('d', ''), dots: dotted ? 1 : 0, auto_stem: true
    });
    if (dotted) VF.Dot.buildAndAttach([note], { all: true });
    if (!n.continues) {
      const place = s.letter + s.octave, now = place in signs ? signs[place] : s.usual;
      if (s.sign !== now) note.addModifier(new VF.Accidental(s.sign || 'n'), 0);
      if (midi === n.midi) signs[place] = s.sign;
    }
    if (result) {
      const color = result.ok ? OK : BAD;
      note.setStyle({ fillStyle: color, strokeStyle: color });
      note.setLedgerLineStyle({ strokeStyle: color, fillStyle: color, lineWidth: 1.4 });
    }
    return note;
  }

  function buildVoice(bar, clef, results) {
    const signs = {}, notes = bar.map(n => vexNote(n, clef, n.rest ? null : results[n.id], signs));
    const ticks = bar.reduce((s, n) => s + QUAVERS[n.dur], 0);
    const voice = new VF.Voice({ num_beats: ticks * 2, beat_value: 16 }).setStrict(false).addTickables(notes);
    // Beams follow the beat: dotted crotchets in 6/8, half bars in 4/4, whole bars in 3/4.
    const span = { '6/8': 3, '4/4': 4, '2/4': 4, '3/4': 6 }[song.time || '6/8'];
    const beams = [];
    for (let half = 0; half < 8; half += span) {
      const group = notes.filter((_, i) => bar[i].at >= half && bar[i].at < half + span && !bar[i].rest && /^(8d?|16)$/.test(bar[i].dur));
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

  // Numbered dot above the bar where a voice of the canon comes in.
  function entryMark(x, number) {
    const ns = 'http://www.w3.org/2000/svg', g = document.createElementNS(ns, 'g'), c = document.createElementNS(ns, 'circle');
    g.setAttribute('class', 'entry');
    c.setAttribute('cx', x); c.setAttribute('cy', 11); c.setAttribute('r', 9);
    g.appendChild(c); svgText(g, x, 15.5, '', number);
    return g;
  }

  function drawSystem(sys) {
    const { el, bars, width, first, last } = sys;
    const lyrics = song.right.some(b => b.includes('='));
    const treble = 2, namesY = 130, lyricY = showNames ? namesY + 18 : namesY;
    const both = !!tracker.left, bassTop = lyrics ? lyricY : 130;
    const height = both ? bassTop + (showNames ? 142 : 112) : (lyrics ? lyricY + 20 : 150);
    el.textContent = '';
    const renderer = new VF.Renderer(el, VF.Renderer.Backends.SVG);
    renderer.resize(width, height);
    const ctx = renderer.getContext(), svg = el.querySelector('svg');
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    svg.setAttribute('class', 'system');
    svg.removeAttribute('style'); svg.removeAttribute('width'); svg.removeAttribute('height');

    const margin = both ? 14 : 2, signs = keyOf(shift + (song.key || 0));
    const intro = margin + 44 + (first ? 34 : 0) + (signs[1] ? 8 + 10 * signs[1].length : 0);
    const weight = b => (b === 0 && song.pickup ? 0.6 : 1.6) + tracker.right[b].length;
    const total = bars.reduce((s, b) => s + weight(b), 0);
    // A short last line keeps normal spacing instead of stretching across the page.
    const usable = (width - intro - 6) * (last ? Math.min(1, total / sys.typical * 1.1) : 1);
    let x = margin;
    const placed = { right: [], left: [] }, touch = [];
    bars.forEach((b, i) => {
      const w = usable * weight(b) / total + (i === 0 ? intro - margin : 0);
      const make = (y, clef) => {
        const s = new VF.Stave(x, y, w, { space_above_staff_ln: 3 });
        if (i === 0) { s.addClef(clef); s.addKeySignature(signs[0]); if (first) s.addTimeSignature(song.time || '6/8'); }
        if (b === tracker.right.length - 1) s.setEndBarType(VF.Barline.type.END);
        return s;
      };
      const staves = [make(treble, 'treble')];
      const parts = [buildVoice(tracker.right[b], 'treble', tracker.results)];
      if (both) {
        staves.push(make(bassTop, 'bass'));
        parts.push(buildVoice(tracker.left[b], 'bass', tracker.leftResults));
      }
      const start = Math.max.apply(null, staves.map(s => s.getNoteStartX()));
      staves.forEach(s => { s.setNoteStartX(start); s.setContext(ctx).draw(); });
      const voice = (song.entries || []).indexOf(b);
      if (voice >= 0) svg.appendChild(entryMark(i === 0 ? start + 4 : x + 12, voice + 1));
      if (both) {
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
        if (mode === 'edit' && n.source !== null) {
          touch.push({ x: mid(v), id: n.source });
          if (n.source === editor.at - 1) svg.insertBefore(svgRect(svg, mid(v) - 17, treble + 8, 34, namesY - treble - 2, 'cursor'), svg.firstChild);
        }
        if (n.rest) return;
        if (n.tie || (n.continues && i === 0)) {
          const next = n.tie && list[i + 1];
          const ends = n.tie ? { first_note: v, last_note: next ? next.v : null } : { first_note: null, last_note: v };
          new VF.StaveTie(Object.assign(ends, { first_indices: [0], last_indices: [0] })).setContext(ctx).draw();
        }
        if (n.continues) return;
        const r = results[n.id], cx = mid(v);
        const wrong = r && !r.ok;
        const state = wrong ? ' played' : r ? ' ok' : '';
        if (showNames) svgText(svg, cx, y, 'name' + state, wrong ? '✗' + name(r.midi) : name(n.midi));
        if (hand === 'left') return;
        if (n.lyric) svgText(svg, cx, lyricY, 'lyric', n.lyric);
        if (mode === 'edit') return;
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
    const perLine = width > 860 ? 4 : width > 560 ? 3 : width > 420 ? 2 : 1;
    box.textContent = ''; systems = [];
    const count = tracker.right.length, pickup = song.pickup ? 1 : 0;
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
    if (!tracker.steps.length) return undefined;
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
    if (mode !== 'play' || !tracker.steps.length) return;
    if (tracker.done) {
      const all = tracker.results.concat(tracker.leftResults).filter(Boolean), good = all.filter(r => r.ok).length, bad = all.length - good;
      const missed = tracker.steps.length - tracker.results.filter(Boolean).length;
      const again = section === 'voce' && canShift(1) ? ' Tocca + per ripetere un semitono più su.' : '';
      say(!bad && !missed ? [['Bravissimo!', 'ok'], ' Tutte le note giuste.' + again]
        : ['Finito: ', [good + (good === 1 ? ' giusta' : ' giuste'), 'ok']]
          .concat(bad ? [', ', [bad + (bad === 1 ? ' sbagliata' : ' sbagliate'), 'bad']] : [])
          .concat(missed ? [', ' + missed + (missed === 1 ? ' non sentita' : ' non sentite') + ' (in nero)'] : [], ['.' + again]));
      return;
    }
    const want = name(tracker.steps[tracker.pos].midi), r = tracker.results[tracker.pos];
    if (!showNames) {
      say(r ? [['Nota sbagliata.', 'bad'], ' Riprova o vai avanti.']
        : [mic.on ? 'Suona la nota evidenziata.' : 'Accendi il microfono e suona la nota evidenziata.']);
    } else if (r) say(['Hai suonato ', [name(r.midi), 'bad'], ', qui c’è ', [want, 'ok'], '. Riprova o vai avanti.']);
    else if (mic.on) say(['Suona ', [want, ''], '.']);
    else say(['Accendi il microfono e suona ', [want, ''], '.']);
  }

  function start() {
    tracker = new Tracker(song, { bothHands, shift, singing: section === 'voce' });
    drawMenu();
    $('songs').hidden = mode === 'edit';
    $('heading').hidden = mode !== 'play';
    $('status').hidden = mode === 'empty';
    $('score').hidden = mode === 'empty';
    $('settings').hidden = $('dock').hidden = mode !== 'edit';
    $('edit').hidden = section !== 'mio';
    $('backup').hidden = section !== 'mio' || mode === 'edit';
    if (mode === 'empty') return;
    $('title').textContent = song.title;
    $('credit').textContent = song.credit + (song.entries ? ' Ogni voce parte dall’inizio quando la precedente arriva al numero 2.' : '');
    $('left').hidden = !song.left;
    $('left').setAttribute('aria-pressed', String(bothHands));
    $('names').setAttribute('aria-pressed', String(showNames));
    $('key').hidden = !!song.left;
    $('key-name').textContent = name((song.minor ? 57 : 60) + shift + (song.key || 0)) + (song.minor ? ' minore' : ' maggiore');
    $('lower').disabled = !canShift(-1);
    $('higher').disabled = !canShift(1);
    layout(); report();
  }

  function menuButton(label, current, action) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = label;
    b.setAttribute('aria-current', String(current));
    b.addEventListener('click', action);
    return b;
  }

  function open(s) {
    song = s; section = sectionOf(s); mode = 'play'; shift = 0; store.set('song', s.id);
    start(); window.scrollTo(0, 0);
  }

  // Leaving the editor by another way than "Fatto": forget a song nothing was written in.
  const tidy = () => { mine.list = mine.list.filter(s => s.notes.length || s.title); };

  function openSection(id) {
    tidy();
    const songs = songsIn(id);
    if (songs.length) { open(songs[0]); return; }
    section = id; mode = 'empty';
    start(); window.scrollTo(0, 0);
  }

  function drawMenu() {
    $('sections').textContent = $('songs').textContent = '';
    SECTIONS.forEach(([id, label]) => $('sections').appendChild(
      menuButton(label, id === section, () => { if (id !== section || mode === 'edit') openSection(id); })));
    const rows = {};
    songsIn(section).forEach(s => {
      const g = s.group || '';
      if (!rows[g]) {
        const box = document.createElement('div');
        if (g) { const h = document.createElement('h2'); h.textContent = g; box.appendChild(h); }
        rows[g] = document.createElement('div'); rows[g].className = 'row';
        box.appendChild(rows[g]); $('songs').appendChild(box);
      }
      rows[g].appendChild(menuButton(s.title, s.id === song.id && mode === 'play', () => open(s)));
    });
    if (section !== 'mio') return;
    if (mode === 'empty') {
      const p = document.createElement('p'); p.id = 'hint';
      p.textContent = 'Qui puoi copiare le note di uno spartito toccandole su una tastiera, e poi suonarle come gli altri brani. Restano salvate solo su questo dispositivo.';
      $('songs').appendChild(p);
    }
    const add = menuButton('Nuovo brano', false, () => { const s = Mine.blank(); mine.list.push(s); edit(s); });
    add.id = 'new'; add.removeAttribute('aria-current');
    let row = rows[''];
    if (!row) { row = document.createElement('div'); row.className = 'row'; $('songs').appendChild(row); }
    row.appendChild(add);
    $('backup-text').value = $('backup-status').textContent = '';
  }

  /* ---------- your own songs ---------- */

  const editor = new Editor({
    draw: changed => drawEditor(changed),
    close: () => {
      const s = editor.song;
      if (!s.notes.length && !s.title) { mine.remove(s.id); openSection('mio'); return; } // nothing written
      open(Mine.toSong(s, true));
    },
    remove: () => { mine.remove(editor.song.id); openSection('mio'); }
  });

  MAJOR.forEach((k, i) => {
    const o = document.createElement('option'), minor = ['A', 'Bb', 'B', 'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#'][i];
    o.value = i; o.textContent = pretty(k[0]) + ' maggiore / ' + pretty(minor) + ' minore';
    $('song-key').appendChild(o);
  });

  function edit(saved) {
    mode = 'edit'; section = 'mio'; shift = 0;
    editor.open(saved);
    song = Mine.toSong(saved, false); store.set('song', saved.id);
    start(); drawEditor(false); window.scrollTo(0, 0);
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }

  function drawEditor(changed) {
    const saved = !changed || mine.save();
    song = Mine.toSong(editor.song, false);
    tracker = new Tracker(song, {});
    layout();
    if (!saved) say([['Non riesco a salvare il brano su questo dispositivo.', 'bad'], ' Fai una copia di sicurezza prima di chiudere.']);
    else say([!editor.song.notes.length ? 'Scegli la durata, poi tocca un tasto per scrivere la nota.'
      : editor.at < editor.song.notes.length ? 'La prossima nota va subito dopo quella evidenziata' + (editor.at ? '.' : ': ora all’inizio.')
        : 'Tocca una nota sullo spartito per correggere da lì.']);
    const box = $('score').querySelector('.cursor');
    if (!box) return;
    const r = box.getBoundingClientRect(), top = document.querySelector('header').offsetHeight, bottom = $('dock').getBoundingClientRect().top;
    if (r.top < top || r.bottom + 30 > bottom) window.scrollBy({ top: r.bottom + 40 - bottom, behavior: 'smooth' });
  }

  $('edit').addEventListener('click', () => edit(mine.find(song.id)));
  $('backup').addEventListener('toggle', () => { if ($('backup').open && mine.list.length) $('backup-text').value = mine.backup(); });
  $('backup-copy').addEventListener('click', () => {
    const t = $('backup-text'), done = () => { $('backup-status').textContent = 'Copiato: ora incollalo in una nota.'; };
    t.value = mine.backup(); t.focus(); t.select();
    const byHand = () => { $('backup-status').textContent = 'Il testo è selezionato: tocca Copia.'; };
    if (navigator.clipboard) navigator.clipboard.writeText(t.value).then(done, byHand); else byHand();
  });
  $('backup-restore').addEventListener('click', () => {
    const n = mine.restore($('backup-text').value);
    if (n > 0) openSection('mio');
    $('backup-status').textContent = n === -1 ? 'Questo testo non è una copia di sicurezza valida.' : n === -2 ? 'Non riesco a salvare su questo dispositivo.'
      : n === 0 ? 'Questi brani ci sono già tutti.' : n === 1 ? 'Un brano recuperato.' : n + ' brani recuperati.';
  });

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
      detector.singing = tracker.singing;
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
    if (mode !== 'play' || !tracker.steps.length || !tracker.hear(notes, now)) return;
    const after = systemOf(tracker.pos);
    drawSystem(before);
    if (after !== before) drawSystem(after);
    report(); follow();
  }

  /* ---------- controls ---------- */

  const transpose = by => { if (canShift(by)) { shift += by; start(); } };
  $('lower').addEventListener('click', () => transpose(-1));
  $('higher').addEventListener('click', () => transpose(1));
  $('names').addEventListener('click', () => {
    showNames = !showNames; store.set('names', showNames ? '1' : '0');
    $('names').setAttribute('aria-pressed', String(showNames));
    layout(); report(); // keeps the marks made so far
  });
  $('left').addEventListener('click', () => { bothHands = !bothHands; store.set('left', bothHands ? '1' : '0'); start(); });
  $('restart').addEventListener('click', () => goTo(0));
  $('mic').addEventListener('click', () => { if (mic.busy) return; if (mic.on) { micOff(); report(); } else micOn(); });
  $('score').addEventListener('click', e => {
    const step = e.target.getAttribute && e.target.getAttribute('data-step');
    if (step === null || step === undefined) return;
    if (mode === 'edit') editor.move(Number(step) + 1); else goTo(Number(step));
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
