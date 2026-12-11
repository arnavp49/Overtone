export const bandCount = 300;
export const fftSize = 4096;
export const spectrumMinHz = 40;
export const spectrumMaxHz = 16000;

const ringShade = Array.from({length: bandCount}, (_, i) => {
  const fraction = Math.sin((i + 1) * 127.1) * 43758.5453;
  return fraction - Math.floor(fraction);
});
const preview = Array.from({length: bandCount}, (_, i) => {
  const t = i / (bandCount - 1);
  return .14 + .34 * Math.exp(-((t - .045) ** 2) / .0015)
    + .09 * Math.sin(t * 22.88) + .045 * Math.sin(t * 65.78)
    + .11 * Math.exp(-((t - .56) ** 2) / .003);
});

export function buildBands(sampleRate) {
  const upperHz = Math.min(spectrumMaxHz, sampleRate / 2);
  const binHz = sampleRate / fftSize;
  const edge = i => Math.ceil(spectrumMinHz * (upperHz / spectrumMinHz) ** (i / bandCount) / binHz);
  return Array.from({length: bandCount}, (_, index) => {
    // Log spacing gives each octave approximately the same number of bars.
    const start = Math.min(edge(index), fftSize / 2 - 1);
    return [start, Math.max(start + 1, edge(index + 1))];
  });
}

export function spectrumColor(first, second, mix) {
  const channels = first.map((channel, i) => Math.round(channel + (second[i] - channel) * mix));
  return 'rgb(' + channels.join(',') + ')';
}

function clampColorChannel(strength, minimum, maximum) {
  const lower = Math.min(minimum, maximum);
  const upper = Math.max(minimum, maximum);
  return Math.max(lower, Math.min(255 * strength, upper));
}

export function createSpectrum() {
  const levels = new Float32Array(bandCount);
  const targets = new Float32Array(bandCount);
  const colorLevels = new Float32Array(bandCount);
  const bandColors = Array.from({length: bandCount}, () => new Float32Array(3));
  const colorPulsing = new Uint8Array(bandCount);
  const frequencies = new Float32Array(fftSize / 2);
  const accentIndices = Uint8Array.from(ringShade, shade => 1 + Math.floor(3 * shade));
  let colorsReady = false;
  let sampleRate, bands;

  function resetSpectrum() {
    levels.fill(0);
    targets.fill(0);
    colorLevels.fill(0);
    colorPulsing.fill(0);
    for (let i = 0; i < bandCount; i++) {
      bandColors[i].fill(0);
      accentIndices[i] = 1 + Math.floor(3 * ringShade[i]);
    }
    colorsReady = false;
    sampleRate = undefined;
    bands = undefined;
  }

  function sampleBands(dt, player, {sensitivity, rise, fall}) {
    const active = player.readFrequencyData(frequencies);
    if (active && sampleRate !== player.sampleRate) {
      sampleRate = player.sampleRate;
      bands = buildBands(sampleRate);
    }
    for (let i = 0; i < bandCount; i++) {
      let target = player.hasSource ? 0 : preview[i];
      if (active) {
        let peak = -Infinity;
        const [start, end] = bands[i];
        for (let bin = start; bin < end; bin++) peak = Math.max(peak, frequencies[bin]);
        target = Math.min(1, Math.max(0, (peak + 78) / 67) * sensitivity);
      }
      targets[i] = target;
      const rate = target > levels[i] ? rise : fall;
      levels[i] += (target - levels[i]) * (1 - Math.exp(-rate * dt));
    }
    return active ? frequencies : null;
  }

  function updateColors(dt, {mode, palette, colorRise, colorFall, layout}, hasSource) {
    const [minimum, maximum] = palette;
    for (let i = 0; i < bandCount; i++) {
      const target = targets[i];
      const rate = target > colorLevels[i] ? colorRise : colorFall;
      const step = 1 - Math.exp(-rate * dt);
      colorLevels[i] += (target - colorLevels[i]) * step;

      if (mode === 'each' && hasSource) {
        // Keep the tint stable through a hit and move to another palette color on the next one.
        if (target >= .36 && !colorPulsing[i]) {
          accentIndices[i] = 1 + (accentIndices[i] + Math.floor(2 * Math.random())) % 3;
          colorPulsing[i] = 1;
        } else if (target <= .24) {
          colorPulsing[i] = 0;
        }
      }

      const shade = ringShade[i];
      const level = levels[i];
      const accent = mode === 'each' ? palette[accentIndices[i]] : maximum;
      let mix = target * .25 + shade * .45 + .26;
      if (mode === 'band') mix = layout === 'ring' ? .05 + .72 * shade + .18 * level : i / (bandCount - 1);
      if (mode === 'level') mix = layout === 'ring' ? .12 + .72 * level + .16 * shade : level;

      for (let channel = 0; channel < 3; channel++) {
        const low = minimum[channel];
        const high = accent[channel];
        const value = mode === 'clamp'
          ? clampColorChannel(colorLevels[i], low, high)
          : low + (high - low) * mix;
        const color = bandColors[i];
        if (mode === 'each' && colorsReady) color[channel] += (value - color[channel]) * step;
        else color[channel] = value;
      }
    }
    colorsReady = true;
  }

  function barColor(index, light = 1) {
    const [red, green, blue] = bandColors[index];
    return 'rgb(' + Math.min(255, Math.round(red * light)) +
      ',' + Math.min(255, Math.round(green * light)) +
      ',' + Math.min(255, Math.round(blue * light)) + ')';
  }

  function strongestBand(start, end) {
    let strongest = start;
    for (let i = start + 1; i < end; i++) {
      if (levels[i] > levels[strongest]) strongest = i;
    }
    return strongest;
  }

  function update(dt, player, settings) {
    const bins = sampleBands(dt, player, settings);
    updateColors(dt, settings, player.hasSource);
    return bins;
  }

  return {levels, barColor, strongestBand, update, reset: resetSpectrum};
}
