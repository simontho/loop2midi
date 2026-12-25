# loop2midi

**Turn drum loops into MIDI, in your browser.** → **[loop2midi.simontho.com](https://loop2midi.simontho.com/)**

Drop a drum loop and get back a `.mid` file with up to 8 lanes of drum notes (kick, snare, hats, toms and more), ready to drag into your DAW or drum machine.

## What it does

- **Reads the loop for you.** Tempo, bar count, where bar 1 starts and how much swing it has. Each guess shows how sure it is, and you can override any of them.
- **Lets you shape the result.** Density sets how many of the quieter hits make it in. Feel keeps or straightens the loop's own timing. Dynamics keeps or flattens its velocities. You hear the loop and the MIDI play together while you adjust.
- **Writes MIDI for your kit.** Note maps for Kong, Redrum, Drum Sequencer and General MIDI, as 1 or 8 tracks, 1, 2 or 4 bars long.
- **Works on a whole folder.** Drop a folder of loops to get one `.mid` per loop, saved to a folder you pick or as a zip.
- **Listen.** Capture a few bars from a browser tab or an audio input, then keep the read as a loop. Tab capture needs a Chromium browser (Chrome, Edge, Arc).
- **Share links.** Send someone the pattern as a link. It carries the notes only, never the audio.

Formats: WAV, AIFF, MP3 and FLAC loops up to 30 seconds.

## Private by design

Everything runs on your own machine. The analysis is compiled to WebAssembly and runs in your browser, so your audio is never uploaded. Your edits are kept in this browser's storage. To keep a copy, or to move your edits to another browser, use **Export session**.

## About this repository

This repository holds the built web app that GitHub Pages serves. The source code is not published here.

loop2midi © 2026 simontho. All rights reserved. The demo loop (Canopy, 118 bpm) is loop2midi's own, synthesised by simontho: not a sample. The app includes [pocketfft](https://gitlab.mpcdf.mpg.de/mtr/pocketfft) (BSD-3-Clause) and [dr_libs](https://github.com/mackron/dr_libs) (public domain / MIT-0). Their full licences are in [LICENSES.txt](LICENSES.txt).
