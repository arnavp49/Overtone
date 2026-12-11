# Overtone

[**Live Demo**](https://arnavp49.github.io/Overtone/)

Overtone is a browser-based audio visualizer. Click **Demo** to play the built-in synth loop, open a local audio file, or use **Online…** to stream a direct audio link. Local files stay in your browser.

![Overtone's blue ring spectrum and compact controls](docs/overtone.png)

## Run locally

Open the Overtone folder in VS Code. In the terminal, run either:

- Windows: `py -m http.server 8000 --bind 127.0.0.1`
- macOS or Linux: `python3 -m http.server 8000 --bind 127.0.0.1`

Open [http://localhost:8000](http://localhost:8000) and click **Demo**. Serve the folder over HTTP so the browser can load the JavaScript modules.

Run `npm test` with Node.js to check frequency mapping and supported link formats. There are no packages to install.

## What you can do

- Switch between a 300-segment ring, horizontal bars, and a 3D Waterfall during playback.
- Follow four seconds of frequency history in Waterfall. Switch between Spectrogram and Terrain, right-drag the plot to orbit, or focus it and use the arrow keys. **Reset view** restores the camera.
- Adjust sensitivity, rise and fall speeds, and the four-color palette.
- Use **Spectrum only** to hide the controls. Press **Esc** to restore them.
- Paste a YouTube video or playlist URL to open it in a browser tab. Start playback, return to Overtone, and approve **Share YouTube tab** with tab audio enabled. Use desktop Chrome or Edge for tab capture.
- Stream a direct audio URL when the host allows cross-origin access.

## How it works

Web Audio samples the track with a 4,096-point FFT. Overtone groups the results into logarithmic frequency bands, smooths the levels, and renders them with Canvas. Waterfall uses the same FFT read for four seconds of linear frequency history. It interpolates between samples and draws the surface with WebGL 2, with a Canvas fallback. The demo loop is generated in the browser.

## Project structure

```text
Overtone/
├── index.html              # Page and player controls
├── src/
│   ├── main.js             # App setup and render loop
│   ├── audio.js            # Playback and browser tab capture
│   ├── sources.js          # Direct audio and YouTube link handling
│   ├── spectrum.js         # FFT bands, motion, and colors
│   ├── demo.js             # Built-in synth loop
│   ├── ui.js               # Settings, palette, and playback controls
│   └── views/
│       ├── ring.js         # Open ring spectrum
│       ├── bars.js         # Horizontal bars and pulse accents
│       ├── waterfall.js    # 3D history, smoothing, and camera views
│       └── waterfall-gl.js # Hardware-accelerated surface
├── styles/overtone.css     # Compact charcoal controls
├── tests/                  # Link parsing and spectrum checks
├── docs/overtone.png       # README screenshot
├── package.json            # Node test command
└── README.md
```
