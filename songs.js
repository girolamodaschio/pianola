/* Song data. Each bar lists notes as "pitch:duration[~][=lyric]".
 * Durations: 16, 8, 8d, 4, 4d, 2, 2d, 1 ("d" = dotted). "r" = rest. "~" ties to the next note.
 * Everything is written in C major / A minor (black keys as sharps); the app transposes it.
 * time: default 6/8. entries: bars where each voice of a canon comes in. minor: named after its minor key.
 * All the melodies are in the public domain. The Italian words of "Astro del ciel"
 * (Angelo Meli, died 1970) are still protected, so they are deliberately left out. */
(function (root) {
  'use strict';
  const SONGS = [
    {
      id: 'astro',
      title: 'Astro del ciel',
      credit: 'Franz Xaver Gruber, 1818',
      right: [
        'G4:8d A4:16 G4:8 E4:4d',
        'G4:8d A4:16 G4:8 E4:4d',
        'D5:4 D5:8 B4:4d',
        'C5:4 C5:8 G4:4d',
        'A4:4 A4:8 C5:8d B4:16 A4:8',
        'G4:8d A4:16 G4:8 E4:4d',
        'A4:4 A4:8 C5:8d B4:16 A4:8',
        'G4:8d A4:16 G4:8 E4:4d',
        'D5:4 D5:8 F5:8d D5:16 B4:8',
        'C5:4d E5:4d',
        'C5:8 G4:8 E4:8 G4:8d F4:16 D4:8',
        'C4:2d'
      ],
      left: [
        'C3:2d', 'C3:2d', 'G3:2d', 'C3:2d', 'F3:2d', 'C3:2d',
        'F3:2d', 'C3:2d', 'G3:2d', 'C3:2d', 'C3:4d G3:4d', 'C3:2d'
      ]
    },
    {
      id: 'stelle', pickup: true,
      title: 'Tu scendi dalle stelle',
      credit: 'Alfonso Maria de’ Liguori, 1754',
      right: [
        'G4:8=Tu',
        'G4:4=scen- A4:8=di G4:4=dal- F4:8=le',
        'F4:8=stel- E4:4~=le, E4:4 D4:8=o',
        'E4:8=Re F4:8 G4:8=del G4:8=cie- F4:8 E4:8',
        'D4:4d~=lo, D4:4 E4:8=e',
        'D4:4=vie- E4:8=ni~in F4:4=u- E4:8=na',
        'D4:4d=grot- A4:4=ta A4:8=al',
        'G4:8=fred- A4:8 G4:8=do~e~al F4:8=ge- E4:8 D4:8',
        'E4:4d~=lo, E4:4 E4:8=e',
        'D4:4=vie- E4:8=ni~in F4:4=u- E4:8=na',
        'D4:4d=grot- A4:4=ta A4:8=al',
        'G4:8=fred- A4:8 G4:8=do~e~al F4:8=ge- E4:8 D4:8',
        'C4:4d=lo. E4:4=O G4:8=Bam-',
        'F4:4=bi- F4:8=no D4:8=mi- E4:8=o F4:8=di-',
        'E4:4=vi- E4:8=no, E4:8=i- F4:8=o G4:8=ti',
        'F4:4=ve- F4:8=do D4:8=qui E4:8=a F4:8=tre-',
        'E4:4d~=mar; E4:4 E4:8=o',
        'E4:8=Di- D4:8 E4:8=o G4:8=be- F4:8=a- E4:8',
        'D4:4d~=to! D4:4 E4:8=Ah',
        'D4:4=quan- E4:8=to F4:4=ti E4:8=co-',
        'D4:4d=stò A4:4=l’a- A4:8=ver-',
        'G4:8=mi~a- A4:8 G4:8 F4:8=ma- E4:8 D4:8',
        'C4:4d=to! r:4'
      ],
      left: [
        'r:8', 'C3:2d', 'C3:2d', 'C3:2d', 'G3:2d', 'G3:2d', 'G3:4d F3:4d', 'G3:2d', 'C3:2d',
        'G3:2d', 'G3:4d F3:4d', 'G3:2d', 'C3:2d', 'G3:2d', 'C3:2d', 'G3:2d', 'C3:2d',
        'C3:2d', 'G3:2d', 'G3:2d', 'G3:4d F3:4d', 'G3:2d', 'C3:4d r:4'
      ]
    },

    {
      id: 'auguri', section: 'classici', time: '3/4', pickup: true,
      title: 'Buon compleanno', credit: '«Tanti auguri a te», melodia di Patty e Mildred Hill, 1893.',
      right: [
        'G4:8d=Tan- G4:16=ti~au-', 'A4:4=gu- G4:4=ri C5:4=a', 'B4:2=te, G4:8d=tan- G4:16=ti~au-', 'A4:4=gu- G4:4=ri D5:4=a',
        'C5:2=te, G4:8d=tan- G4:16=ti~au-', 'G5:4=gu- E5:4=ri C5:4=a', 'B4:4=(no- A4:4=me), F5:8d=tan- F5:16=ti~au-', 'E5:4=gu- C5:4=ri D5:4=a',
        'C5:2=te!'
      ]
    },
    {
      id: 'maman', section: 'classici', time: '4/4',
      title: 'Ah! vous dirai-je, maman', credit: 'Tradizionale francese, la melodia di «Brilla brilla la stellina».',
      right: [
        'C4:4=Ah! C4:4=vous G4:4=di- G4:4=rai-', 'A4:4=je, A4:4=ma- G4:2=man,', 'F4:4=ce F4:4=qui E4:4=cau- E4:4=se', 'D4:4=mon D4:4=tour- C4:2=ment!',
        'G4:4=Pa- G4:4=pa F4:4=veut F4:4=que', 'E4:4=je E4:4=rai- D4:2=sonne', 'G4:4=comme~u- G4:4=ne F4:4=gran- F4:4=de', 'E4:4=per- E4:4=son- D4:2=ne;',
        'C4:4=moi, C4:4=je G4:4=dis G4:4=que', 'A4:4=les A4:4=bon- G4:2=bons', 'F4:4=va- F4:4=lent E4:4=mieux E4:4=que', 'D4:4=la D4:4=rai- C4:2=son.'
      ]
    },
    {
      id: 'candele', section: 'classici', time: '3/4', pickup: true,
      title: 'Valzer delle candele', credit: 'Tradizionale scozzese («Auld Lang Syne»).',
      right: [
        'G3:4', 'C4:2 C4:4', 'C4:2 E4:4', 'D4:2 C4:4', 'D4:2 E4:4', 'C4:2 C4:4', 'E4:2 G4:4', 'A4:2d~', 'A4:2 A4:4',
        'G4:2 E4:4', 'E4:2 C4:4', 'D4:2 C4:4', 'D4:2 E4:4', 'C4:2 A3:4', 'A3:2 G3:4', 'C4:2d~', 'C4:2 A4:4',
        'G4:2 E4:4', 'E4:2 C4:4', 'D4:2 C4:4', 'D4:2 A4:4', 'G4:2 E4:4', 'E4:2 G4:4', 'A4:2d~', 'A4:2 C5:4',
        'G4:2 E4:4', 'E4:2 C4:4', 'D4:2 C4:4', 'D4:2 E4:4', 'C4:2 A3:4', 'A3:2 G3:4', 'C4:2d~', 'C4:2'
      ]
    },
    {
      id: 'brahms', section: 'classici', time: '3/4', pickup: true,
      title: 'Ninna nanna', credit: 'Johannes Brahms, 1868.',
      right: [
        'E4:8 E4:8', 'G4:4d E4:8 E4:4', 'G4:2 E4:8 G4:8', 'C5:4 B4:4d A4:8', 'A4:4 G4:4 D4:8 E4:8',
        'F4:4 D4:4 D4:8 E4:8', 'F4:2 D4:8 F4:8', 'B4:8 A4:8 G4:4 B4:4', 'C5:2 C4:8 C4:8',
        'C5:2 A4:8 F4:8', 'G4:2 E4:8 C4:8', 'F4:4 G4:4 A4:4', 'G4:2 C4:8 C4:8',
        'C5:2 A4:8 F4:8', 'G4:2 E4:8 C4:8', 'F4:4 E4:4 D4:4', 'C4:2'
      ]
    },
    {
      id: 'lucia', section: 'classici', time: '3/4',
      title: 'Santa Lucia', credit: 'Canzone napoletana, Teodoro Cottrau, 1849.',
      right: [
        'G4:4=Sul G4:4d=ma- C5:8=re', 'C5:8=luc- B4:8=ci- B4:2=ca', 'F4:4=l’a- F4:4d=stro A4:8=d’ar-', 'A4:8=gen- G4:8 G4:2=to,',
        'E4:4=pla- A4:4=ci- G4:4=da~è', 'G4:8=l’on- F#4:8 F4:2=da,', 'F4:4=pro- E4:4=spe- D4:4=ro~è~il', 'A4:4=ven- G4:2=to.',
        'E5:4=Ve- D5:4=ni- C5:4=te~al-', 'B4:8=l’a- A4:8=gi- D5:2=le', 'D5:4=bar- C5:4=chet- A4:4=ta', 'F#4:8=mi- G4:8 C5:2=a,',
        'E5:8=San- C5:8 C5:8=ta G4:8 G4:8=Lu- E4:8', 'F4:8=ci- D5:8 D5:2=a,', 'D5:4=San- A4:4d=ta B4:8=Lu-', 'D5:4=ci- C5:2=a!',
        'E5:4=Ve- D5:4=ni- C5:4=te~al-', 'B4:8=l’a- A4:8=gi- D5:2=le', 'D5:4=bar- C5:4=chet- A4:4=ta', 'F#4:8=mi- G4:8 C5:2=a,',
        'E5:8=San- C5:8 C5:8=ta G4:8 G4:8=Lu- E4:8', 'F4:8=ci- D5:8 D5:2=a,', 'D5:4=San- E5:4d=ta D5:8=Lu-', 'D5:4=ci- C5:2=a!'
      ]
    },

    {
      id: 'vocali', section: 'voce', group: 'Scale ed esercizi', time: '4/4',
      title: 'Vocali', credit: 'Cinque note a scendere, una vocale per nota.',
      right: ['G4:4=mi F4:4=me E4:4=ma D4:4=mo', 'C4:1=mu']
    },
    {
      id: 'cinque', section: 'voce', group: 'Scale ed esercizi', time: '4/4',
      title: 'Cinque note', credit: 'Su e giù, legato, in un solo respiro.',
      right: ['C4:4=no D4:4 E4:4 F4:4', 'G4:4 F4:4 E4:4 D4:4', 'C4:1']
    },
    {
      id: 'minore', section: 'voce', group: 'Scale ed esercizi', time: '4/4', minor: true,
      title: 'Cinque note minori', credit: 'Come «Cinque note», ma in tonalità minore.',
      right: ['A3:4=no B3:4 C4:4 D4:4', 'E4:4 D4:4 C4:4 B3:4', 'A3:1']
    },
    {
      id: 'terze', section: 'voce', group: 'Scale ed esercizi', time: '4/4',
      title: 'Terze', credit: 'Salti di terza: intona bene la nota più alta.',
      right: ['C4:4=na E4:4=na D4:4=na F4:4=na', 'E4:4=na G4:4=na F4:4=na D4:4=na', 'C4:1=na']
    },
    {
      id: 'arpeggio', section: 'voce', group: 'Scale ed esercizi', time: '3/4',
      title: 'Arpeggio', credit: 'Fino all’ottava e ritorno, senza spingere in alto.',
      right: ['C4:4=vi- E4:4 G4:4', 'C5:4=va G4:4 E4:4', 'C4:2d']
    },
    {
      id: 'scala', section: 'voce', group: 'Scale ed esercizi', time: '4/4',
      title: 'Scala maggiore', credit: 'Un’ottava intera: prendi fiato in cima, se serve.',
      right: ['C4:4=la D4:4 E4:4 F4:4', 'G4:4 A4:4 B4:4 C5:4', 'B4:4=la A4:4 G4:4 F4:4', 'E4:4 D4:4 C4:2']
    },

    {
      id: 'martino', section: 'voce', group: 'Canoni', time: '4/4', entries: [0, 2, 4, 6],
      title: 'Fra Martino', credit: 'Tradizionale. Canone a 4 voci.',
      right: [
        'C4:4=Fra D4:4=Mar- E4:4=ti- C4:4=no', 'C4:4=cam- D4:4=pa- E4:4=na- C4:4=ro,',
        'E4:4=dor- F4:4=mi G4:2=tu?', 'E4:4=Dor- F4:4=mi G4:2=tu?',
        'G4:8=Suo- A4:8=na G4:8=le F4:8=cam- E4:4=pa- C4:4=ne,', 'G4:8=suo- A4:8=na G4:8=le F4:8=cam- E4:4=pa- C4:4=ne:',
        'C4:4=din G3:4=don C4:2=dan,', 'C4:4=din G3:4=don C4:2=dan.'
      ]
    },
    {
      id: 'dona', section: 'voce', group: 'Canoni', time: '3/4', entries: [0, 8, 16],
      title: 'Dona nobis pacem', credit: 'Tradizionale. Canone a 3 voci.',
      right: [
        'C4:8=Do- G3:8 E4:2=na', 'D4:8=no- G3:8 F4:2=bis', 'E4:4=pa- D4:4 C4:4=cem,', 'C4:4=pa- B3:2=cem.',
        'A4:4=Do- G4:8=na F4:8 E4:8 D4:8', 'G4:4d=no- F4:8 E4:4=bis', 'E4:8=pa- D4:8 C4:4 B3:4', 'C4:2d=cem.',
        'G4:2d=Do-', 'G4:2d=na', 'G4:4=no- F4:4 E4:4=bis', 'E4:4=pa- D4:2=cem.',
        'A4:4=Do- A4:2=na', 'G4:4=no- G4:2=bis', 'G4:8=pa- F4:8 E4:4 D4:4', 'C4:2d=cem.',
        'C4:2d=Do-', 'B3:2d=na', 'C4:4d=no- D4:8 E4:8=bis F4:8', 'G4:4=pa- G3:2=cem.',
        'F4:4=Do- F4:2=na', 'E4:4=no- E4:2=bis', 'B3:8=pa- D4:8 G4:4 G3:4', 'C4:2d=cem.'
      ]
    },
    {
      id: 'viva', section: 'voce', group: 'Canoni', time: '4/4', entries: [0, 2, 4],
      title: 'Viva la musica', credit: 'Michael Praetorius. Canone a 3 voci.',
      right: [
        'G4:4d=Vi- F4:8=va, E4:4=vi- D4:8=va C4:8=la', 'B3:4=mu- C4:4=si- B3:2=ca!',
        'E4:4d=Vi- F4:8=va, G4:4=vi- F4:8=va E4:8=la', 'D4:4=mu- C4:4=si- D4:2=ca!',
        'C4:4=Vi- C4:2=va F3:4=la', 'G3:4=mu- A3:4=si- G3:2=ca!'
      ]
    },
    {
      id: 'jubilate', section: 'voce', group: 'Canoni', time: '4/4', entries: [0, 1, 2, 3, 4, 5],
      title: 'Jubilate Deo', credit: 'Michael Praetorius. Canone a 6 voci.',
      right: [
        'C5:2=Ju- D5:2=bi-', 'E5:4=la- C5:4=te C5:4=De- B4:4=o,', 'C5:4=ju- A4:4=bi- G4:4d=la- F4:8=te',
        'E4:4=De- F4:4 D4:2=o,', 'C4:2=al- G4:4=le- G4:4=lu-', 'C4:2=ia! r:2'
      ]
    }
  ];
  root.SONGS = SONGS;
  if (typeof module !== 'undefined') module.exports = SONGS;
})(typeof window !== 'undefined' ? window : globalThis);
