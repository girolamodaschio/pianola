/* Song data. Each bar lists notes as "pitch:duration[~][=lyric]".
 * Durations: 16, 8, 8d, 4, 4d, 2d ("d" = dotted). "r" = rest. "~" ties to the next note.
 * Both melodies are in the public domain. The Italian words of "Astro del ciel"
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
      id: 'stelle',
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
    }
  ];
  root.SONGS = SONGS;
  if (typeof module !== 'undefined') module.exports = SONGS;
})(typeof window !== 'undefined' ? window : globalThis);
