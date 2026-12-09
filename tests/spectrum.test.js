import assert from 'node:assert/strict';
import test from 'node:test';
import {bandCount, buildBands, createSpectrum, fftSize} from '../src/spectrum.js';

const sampleRate = 48000;
const settings = {
  layout: 'ring',
  mode: 'clamp',
  palette: [[0, 0, 0], [255, 255, 255]],
  sensitivity: 1,
  rise: 28,
  fall: 8,
  colorRise: 5,
  colorFall: 5
};

test('logarithmic bands stay in range and cover the target frequencies', () => {
  for (const rate of [32000, 44100, 48000, 96000]) {
    const bands = buildBands(rate);
    assert.equal(bands.length, bandCount);
    assert.ok(bands.every(([start, end], i) =>
      start >= 0 && start < end && end <= fftSize / 2 && (i === 0 || start >= bands[i - 1][0])));
  }
});

test('a 440 Hz FFT peak activates its band, decays on pause, and clears on rebuild', () => {
  const peakBin = Math.round(440 * fftSize / sampleRate);
  const player = {
    hasSource: true, sampleRate,
    readFrequencyData(bins) {
      bins.fill(-Infinity);
      bins[peakBin] = -18;
      return true;
    }
  };
  const spectrum = createSpectrum();
  spectrum.update(.1, player, settings);
  const index = spectrum.strongestBand(0, bandCount);
  const [start, end] = buildBands(sampleRate)[index];
  const activeLevel = spectrum.levels[index];
  assert.ok(start <= peakBin && peakBin < end);
  assert.ok(activeLevel > .5);
  player.readFrequencyData = () => false;
  spectrum.update(.1, player, settings);
  assert.ok(spectrum.levels[index] > 0 && spectrum.levels[index] < activeLevel);
  spectrum.reset();
  assert.ok(spectrum.levels.every(level => level === 0));
});
