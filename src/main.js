import {createAudioPlayer} from './audio.js';
import {createSpectrum} from './spectrum.js?v=waterfall';
import {bindControls} from './ui.js?v=waterfall-controls';
import {createBarsView} from './views/bars.js?v=bar-peaks';
import {createWaterfallView} from './views/waterfall.js?v=waterfall-output-line';
import {drawRing} from './views/ring.js';

const audio = document.getElementById('audio');
const canvas = document.getElementById('spectrum');
const ctx = canvas.getContext('2d');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const spectrum = createSpectrum();
const bars = createBarsView();
const waterfall = createWaterfallView(document.getElementById('waterfall-surface'));
let width = 0, height = 0, frameTime = 0, drawnAt = 0;

function rebuildSpectrum() {
  spectrum.reset();
  waterfall.reset();
  bars.reset();
}

const player = createAudioPlayer(audio, {
  initialVolume: Number(document.getElementById('volume').value),
  sourceChanged(source) {
    rebuildSpectrum();
    controls.showSource(source);
  },
  playbackFailed() {
    controls.setStatus('Playback could not start. Press Play to retry.', true);
  }
});
const controls = bindControls(audio, player, rebuildSpectrum);

function render(now) {
  requestAnimationFrame(render);
  if (!width || !height) return;
  const dt = Math.min(.1, (now - frameTime) / 1000);
  frameTime = now;

  const settings = controls.readSettings();
  const bins = spectrum.update(dt, player, settings);
  waterfall.update(dt, bins, player.sampleRate);
  if (reducedMotion.matches && now - drawnAt < 100) return;
  const drawDt = Math.min(.1, (now - drawnAt) / 1000);
  drawnAt = now;
  ctx.clearRect(0, 0, width, height);
  const frame = {width, height, dt: drawDt, spectrum, reducedMotion: reducedMotion.matches,
    sampleRate: player.sampleRate, ...settings};

  if (settings.layout === 'waterfall') {
    waterfall.draw(ctx, frame);
  } else {
    waterfall.hide();
    if (settings.layout === 'ring') drawRing(ctx, frame);
    else bars.draw(ctx, frame);
  }
}

new ResizeObserver(([entry]) => {
  ({width, height} = entry.contentRect);
  const scale = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
}).observe(canvas);
requestAnimationFrame(render);
