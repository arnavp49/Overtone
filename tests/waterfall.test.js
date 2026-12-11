import assert from 'node:assert/strict';
import test from 'node:test';
import {createSpectrum, fftSize} from '../src/spectrum.js';
import {createWaterfallHistory} from '../src/views/waterfall.js';

const sampleRate = 48000;
const interval = 1 / 30;
const binsWithTone = (frequency, dB) => {
  const bins = new Float32Array(fftSize / 2).fill(-Infinity);
  bins[Math.round(frequency * fftSize / sampleRate)] = dB;
  return bins;
};

function peakFrequency(row) {
  return row.indexOf(Math.max(...row)) * 10000 / (row.length - 1);
}

test('maps raw dB bins onto linear frequency columns', () => {
  const history = createWaterfallHistory();
  history.update(interval, binsWithTone(440, -65), sampleRate);
  assert.ok(Math.abs(peakFrequency(history.rowAt(0)) - 440) <= 10000 / 160 / 2);
  assert.equal(Math.max(...history.rowAt(0)), .5);
  for (const hz of [880, 1760, 3520]) {
    const previous = peakFrequency(history.rowAt(0));
    history.update(interval, binsWithTone(hz, -20), sampleRate);
    assert.ok(peakFrequency(history.rowAt(0)) > previous);
    assert.equal(peakFrequency(history.rowAt(1)), previous);
    assert.equal(Math.max(...history.rowAt(0)), 1);
  }
  history.update(interval, binsWithTone(440, -110), sampleRate);
  assert.ok(history.rowAt(0).every(level => level === 0));
});

test('samples on time intervals, freezes on pause, and bounds and clears history', () => {
  const history = createWaterfallHistory();
  const tone = binsWithTone(440, -65);
  history.update(interval / 2, tone, sampleRate);
  assert.equal(history.rowAt(0), null);
  history.update(interval / 2, tone, sampleRate);
  const newest = history.rowAt(0);
  history.update(2, null, sampleRate);
  assert.equal(history.rowAt(0), newest);
  assert.equal(history.rowAt(1), null);
  history.update(interval / 2, tone, sampleRate);
  assert.equal(history.rowAt(0), newest);
  for (let i = 0; i < 200; i++) history.update(interval, tone, sampleRate);
  assert.notEqual(history.rowAt(120), null);
  assert.equal(history.rowAt(121), null);
  history.reset();
  assert.equal(history.rowAt(0), null);
});

test('the standard spectrum exposes its FFT read without sampling again', () => {
  const spectrum = createSpectrum();
  let reads = 0;
  const player = {
    sampleRate,
    hasSource: true,
    readFrequencyData(output) {
      reads++;
      output.set(binsWithTone(440, -60));
      return true;
    }
  };
  const settings = {sensitivity: 1, rise: 28, fall: 8, colorRise: 5, colorFall: 5,
    mode: 'level', layout: 'waterfall', palette: [[0, 0, 0], [255, 255, 255]]};
  assert.equal(Math.max(...spectrum.update(interval, player, settings)), -60);
  assert.equal(reads, 1);
  player.readFrequencyData = () => false;
  assert.equal(spectrum.update(interval, player, settings), null);
});

test('smooths the displayed surface while retaining raw peaks and pause timing', () => {
  const history = createWaterfallHistory();
  const tone = binsWithTone(440, -30);
  history.update(interval, tone, sampleRate);
  const strongest = history.rowAt(0).indexOf(1);
  assert.equal(history.rowAt(0)[strongest - 1], 0);
  const displayed = history.readSurface(0);
  assert.ok(displayed[strongest - 1] > 0 && displayed[strongest] < 1);
  assert.equal(displayed.indexOf(Math.max(...displayed)), strongest);

  history.update(interval / 2, tone, sampleRate);
  assert.equal(history.phase, .5);
  history.update(interval, null, sampleRate);
  assert.equal(history.phase, .5);
  history.reset();
  assert.equal(history.readSurface(0), null);
  assert.equal(history.phase, 0);
});
