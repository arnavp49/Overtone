# Overtone

> [!IMPORTANT]
> **🚧 WORK IN PROGRESS — Actively Under Development**
> Overtone is currently being built and refined. Features, visuals, and controls are actively evolving.

[**Live Demo**](https://arnavp49.github.io/Overtone/)

Overtone is a real-time, browser-based audio visualizer built with Web Audio, Canvas, and WebGL 2. Click **Demo** to play the built-in synth loop, open or drag-and-drop a local audio file anywhere on the page, capture live **Mic** input, or use **Online…** to stream a direct audio link or share browser tab audio. Local files stay in your browser.

![Overtone's Ring spectrum view with compact controls and shortcut hint bar](docs/overtone.png)

![Overtone's 3D Waterfall spectrogram showing green-to-red frequency peaks with front and back contour lines](docs/waterfall.png)

## Run locally

Open the Overtone folder in VS Code. In the terminal, run either:

- Windows: `py -m http.server 8000 --bind 127.0.0.1`
- macOS or Linux: `python3 -m http.server 8000 --bind 127.0.0.1`

Open [http://localhost:8000](http://localhost:8000) and click **Demo**. Serve the folder over HTTP so the browser can load the JavaScript modules.

Run `npm test` with Node.js to check frequency mapping, Waterfall history smoothing, and supported link formats. There are no packages to install.

## What you can do

- Switch between a 300-segment **Ring**, horizontal **Bars** (with optional bass/midrange/treble pulse accents), and a 3D **Waterfall** during playback.
- Explore four seconds of real-time frequency history in **Waterfall**:
  - Toggle between **Spectrogram** (framed with frequency, dB, and time labels) and **Terrain** views.
  - **Right-drag** anywhere on the plot to smoothly rotate/orbit (with the browser context menu disabled) and **scroll** to zoom in and out. **Reset view** restores the default camera.
  - Watch both the live incoming spectrum (**Now**) and exiting spectrum (**−4 s**) traced along the front and back edges over a green -> yellow -> orange -> red height gradient driven by the **Sensitivity** slider.
- Capture live audio from your **Mic** (requires HTTPS or `localhost`).
- Drag and drop any audio file (`.mp3`, `.wav`, `.flac`, `.m4a`, `.ogg`) anywhere onto the visualizer to load and play it immediately.
- Adjust sensitivity, rise and fall speeds, color mapping, and the four-color palette.
- Paste a YouTube video or playlist URL to open it in a browser tab. Start playback, return to Overtone, and approve **Share YouTube tab** with tab audio enabled (desktop Chrome or Edge).
- Stream a direct audio URL when the host allows cross-origin access.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `1` – `4` | Switch modes (`1` Ring, `2` Bars, `3` Waterfall Spectrogram, `4` Waterfall Terrain) |
| `Space` | Play / pause (or start the Demo loop if no track is loaded) |
| `F` | Toggle fullscreen |
| `H` | Hide / show the entire UI |
| `Esc` | Restore hidden UI / exit Spectrum only / close open panels |
| `Arrow keys` | Rotate the 3D Waterfall camera when the canvas is focused |
| `+` / `-` | Zoom the 3D Waterfall camera in and out when focused |

## How it works

Web Audio samples the track or microphone with a 4,096-point FFT. Overtone groups the results into logarithmic frequency bands, smooths the levels, and renders Ring and Bars with 2D Canvas. Waterfall uses the same FFT read for four seconds of linear frequency history, interpolates continuously between samples, and renders a 128 × 128 WebGL 2 surface (with a 2D Canvas fallback) plus damped camera orbit and zoom. The demo loop is synthesized directly in the browser.

## Project structure

```text
Overtone/
├── index.html              # Page, player controls, and shortcut hint bar
├── src/
│   ├── main.js             # App setup and render loop
│   ├── audio.js            # Playback, microphone, and browser tab capture
│   ├── sources.js          # Direct audio and YouTube link handling
│   ├── spectrum.js         # FFT bands, motion, and colors
│   ├── demo.js             # Built-in synth loop
│   ├── ui.js               # Settings, shortcuts, drag-and-drop, and orbit/zoom
│   └── views/
│       ├── ring.js         # Open ring spectrum
│       ├── bars.js         # Horizontal bars and pulse accents
│       ├── waterfall.js    # 3D history, smoothing, contour traces, and damped camera
│       └── waterfall-gl.js # WebGL 2 surface and green-to-red height shader
├── styles/overtone.css     # Compact charcoal controls and responsive styles
├── tests/                  # Link parsing, spectrum, and Waterfall history tests
├── docs/
│   ├── overtone.png        # Ring view README screenshot
│   └── waterfall.png       # 3D Waterfall view README screenshot
├── package.json            # Node test command
└── README.md
```
