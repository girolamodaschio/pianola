# Pianola

**Open the site: https://girolamodaschio.github.io/pianola/**

Interactive sheet music for beginners: Christmas carols (right hand, optional left hand), classics, choir
warm-ups (scales and canons, transposable by semitones), and your own songs, written on an on-screen keyboard and stored
only in the browser. Note names under the staff can be hidden. It listens through the microphone: right notes turn green, and a wrong note is replaced
on the staff, in red, by the one actually played. Audio is analysed in the browser and never leaves the device.

Static site with no build step. To publish it: Settings > Pages > Deploy from a branch > `main`, `/ (root)`.
The microphone only works over https (or localhost).

- `songs.js`: the scores
- `detector.js`: recognises which keys were struck
- `tracker.js`: follows the player through the score
- `mysongs.js`, `editor.js`: the player's own songs and the screen to write them
- `app.js`: drawing and controls
- `vendor/`: [VexFlow](https://www.vexflow.com) 4.2.5 (MIT licence)

Tests: `node --test tests/run.test.js`
