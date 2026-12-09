# Overtone

[**Launch the live demo**](https://arnavp49.github.io/overtone/)

Overtone is a browser-based audio visualizer. Click **Demo** to play the built-in synth loop, open a local audio file, or use **Online…** to stream a direct audio link. Local files stay in your browser.

![Overtone's blue ring spectrum and compact controls](docs/overtone.png)

## What you can do

- Switch between a 300-segment ring, horizontal bars, and a 20-bar rotating perspective ring during playback.
- Adjust sensitivity, rise and fall speeds, and the four-color palette.
- Use **Spectrum only** to hide the controls. Press **Esc** to restore them.
- Paste a YouTube video or playlist URL to open it in a browser tab. Start playback, return to Overtone, and approve **Share YouTube tab** with tab audio enabled. Use desktop Chrome or Edge for tab capture.
- Stream a direct audio URL when the host allows cross-origin access.

## How it works

Web Audio samples the track with a 4,096-point FFT. Overtone groups the results into logarithmic frequency bands, smooths the levels, and renders them with Canvas. The demo loop is generated in the browser.

Open `index.html` locally to run the visualizer. The built-in demo and local audio playback work offline.

## Inspiration

Inspired by [kwangsing3's Unity audio visualizer](https://github.com/kwangsing3/Audio_Visualization). Overtone recreates the visualizer concepts in HTML, CSS, and JavaScript.
