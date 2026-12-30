/* Screen for writing a song: note lengths and a piano keyboard under the score.
 * callbacks: draw() after any change, close(), remove(). */
(function (root) {
  'use strict';
  const $ = id => document.getElementById(id);
  const LABELS = { 8: 'Semibreve', 6: 'Minima col punto', 4: 'Minima', 3: 'Semiminima col punto', 2: 'Semiminima', 1.5: 'Croma col punto', 1: 'Croma', 0.5: 'Semicroma' };
  const WHITE = { 0: 'Do', 2: 'Re', 4: 'Mi', 5: 'Fa', 7: 'Sol', 9: 'La', 11: 'Si' };

  function icon(q) {
    const dotted = q === 6 || q === 3 || q === 1.5, hollow = q >= 4;
    const flags = q === 0.5 ? 2 : q <= 1.5 ? 1 : 0;
    const head = q === 8 ? '<ellipse cx="13" cy="26" rx="7" ry="4.6" fill="none" stroke="currentColor" stroke-width="2.6"/>'
      : '<ellipse cx="11" cy="27" rx="5.6" ry="4" transform="rotate(-20 11 27)" ' + (hollow ? 'fill="none" stroke="currentColor" stroke-width="2.2"' : 'fill="currentColor"') + '/><path d="M16.4 25V5" stroke="currentColor" stroke-width="1.8"/>';
    let extra = dotted ? '<circle cx="23" cy="27" r="2.1" fill="currentColor"/>' : '';
    for (let i = 0; i < flags; i++) extra += '<path d="M16.4 ' + (5 + i * 7) + 'c1 5 7 5 5.4 12" fill="none" stroke="currentColor" stroke-width="2.4"/>';
    return '<svg viewBox="0 0 28 34" width="28" height="34" aria-hidden="true">' + head + extra + '</svg>';
  }

  class Editor {
    constructor(callbacks) {
      this.on = callbacks;
      this.length = 2;
      this.song = null;
      this.build();
    }

    build() {
      Mine.LENGTHS.forEach(([q]) => {
        const b = document.createElement('button');
        b.type = 'button'; b.innerHTML = icon(q); b.dataset.length = q;
        b.setAttribute('aria-label', LABELS[q]); b.title = LABELS[q];
        b.addEventListener('click', () => { this.length = q; this.show(); });
        $('lengths').appendChild(b);
      });
      const whites = [];
      for (let m = Mine.LOWEST; m <= Mine.HIGHEST; m++) if (WHITE[m % 12]) whites.push(m);
      const unit = 100 / whites.length;
      for (let m = Mine.LOWEST; m <= Mine.HIGHEST; m++) {
        const b = document.createElement('button'), white = WHITE[m % 12];
        b.type = 'button'; b.dataset.midi = m;
        b.className = white ? 'white' : 'black';
        const at = whites.filter(w => w < m).length;
        b.style.left = (white ? at * unit : at * unit - unit * 0.32) + '%';
        b.style.width = (white ? unit : unit * 0.64) + '%';
        b.setAttribute('aria-label', white ? white : WHITE[(m - 1) % 12] + ' diesis');
        if (white) b.textContent = white;
        b.addEventListener('click', () => { this.insert(m); this.sound(m); });
        $('piano').appendChild(b);
      }
      $('rest').addEventListener('click', () => this.insert(null));
      $('tie').addEventListener('click', () => {
        const n = this.song.notes[this.at - 1];
        if (!n || n[0] === null) return;
        if (n[2]) n.pop(); else n[2] = 1;
        this.change();
      });
      $('erase').addEventListener('click', () => {
        if (!this.at) return;
        this.song.notes.splice(--this.at, 1); this.change();
      });
      $('back').addEventListener('click', () => this.move(this.at - 1));
      $('forward').addEventListener('click', () => this.move(this.at + 1));
      $('song-title').addEventListener('input', e => { this.song.title = e.target.value.slice(0, 80); this.change(); });
      $('song-time').addEventListener('change', e => {
        this.song.time = e.target.value;
        if (this.song.pickup >= Mine.BARS[this.song.time]) this.song.pickup = 0;
        this.change();
      });
      $('song-key').addEventListener('change', e => { this.song.key = Number(e.target.value); this.change(); });
      $('song-pickup').addEventListener('change', e => { this.song.pickup = Number(e.target.value); this.change(); });
      $('done').addEventListener('click', () => this.on.close());
      $('delete').addEventListener('click', () => {
        if (this.sure) { this.on.remove(); return; }
        this.sure = true; $('delete').textContent = 'Sicuro? Tocca ancora';
        this.timer = setTimeout(() => this.calm(), 4000);
      });
    }

    calm() { clearTimeout(this.timer); this.sure = false; $('delete').textContent = 'Elimina brano'; }

    open(song) {
      this.song = song; this.at = song.notes.length; this.calm();
      $('song-title').value = song.title;
      this.show();
      const box = $('piano-box'); // start around middle C on narrow screens
      box.scrollLeft = box.scrollWidth * 0.18;
    }

    insert(midi) {
      this.song.notes.splice(this.at++, 0, [midi, this.length]);
      this.change();
    }

    move(to) { this.at = Math.max(0, Math.min(this.song.notes.length, to)); this.show(); this.on.draw(false); }
    change() { this.show(); this.on.draw(true); }

    show() {
      const s = this.song, last = s && s.notes[this.at - 1];
      document.querySelectorAll('#lengths button').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.length) === this.length)));
      if (!s) return;
      $('song-time').value = s.time; $('song-key').value = s.key;
      const pick = $('song-pickup'); pick.textContent = '';
      ['No', '1 croma', '1 semiminima', '3 crome', '2 semiminime', '5 crome', '3 semiminime', '7 crome'].slice(0, Mine.BARS[s.time])
        .forEach((t, i) => { const o = document.createElement('option'); o.value = i; o.textContent = t; pick.appendChild(o); });
      pick.value = s.pickup;
      $('tie').disabled = !last || last[0] === null;
      $('tie').setAttribute('aria-pressed', String(!!(last && last[2])));
      $('erase').disabled = $('back').disabled = !this.at;
      $('forward').disabled = this.at === s.notes.length;
    }

    sound(midi) {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext, c = this.ctx || (this.ctx = new Ctx());
        c.resume();
        const f = 440 * Math.pow(2, (midi - 69) / 12), g = c.createGain(), o = c.createOscillator(), t = c.currentTime;
        o.type = 'triangle'; o.frequency.value = f;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.25, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
        o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.75);
      } catch (e) { /* sound is only a help */ }
    }
  }
  root.Editor = Editor;
})(window);
