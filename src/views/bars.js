import {bandCount, spectrumMinHz, spectrumMaxHz, spectrumColor} from '../spectrum.js';

const flatBarCount = 144;
const tau = Math.PI * 2;
const pulseRanges = {
  bass: [spectrumMinHz, 170],
  mid: [170, 2500],
  treble: [2500, spectrumMaxHz]
};

export function createBarsView() {
  const peaks = new Float32Array(flatBarCount);
  const peakSpeeds = new Float32Array(flatBarCount);
  let pulseLevel = 0;

  function updatePulse(dt, rangeName, sampleRate, {levels, strongestBand}) {
    const range = pulseRanges[rangeName];
    if (!range) {
      pulseLevel = 0;
      return;
    }
    const upperHz = Math.min(spectrumMaxHz, sampleRate / 2);
    const index = hz => Math.ceil(bandCount * Math.log(hz / spectrumMinHz) / Math.log(upperHz / spectrumMinHz));
    const start = index(range[0]);
    const end = Math.min(bandCount, index(range[1]));
    const target = start < end ? levels[strongestBand(start, end)] : 0;
    pulseLevel += (target - pulseLevel) * (1 - Math.exp(-9 * dt));
  }

  function drawPulses(ctx, {width, height, dt, pulseBand, palette, sampleRate, spectrum}) {
    updatePulse(dt, pulseBand, sampleRate, spectrum);
    if (pulseBand === 'off') return;
    const size = Math.min(width, height);
    ctx.save();
    ctx.strokeStyle = spectrumColor(palette[0], palette[3], pulseLevel);
    ctx.lineWidth = 1.3 + pulseLevel * 2;
    ctx.globalAlpha = .14 + pulseLevel * .42;
    for (const fraction of [.052, .075, .099, .123, .148]) {
      const radius = size * fraction * (1 + pulseLevel * .66);
      ctx.beginPath();
      ctx.arc(width / 2, height * .46, radius, 0, tau);
      ctx.stroke();
    }
    ctx.restore();
  }

  function draw(ctx, frame) {
    const {width, height, dt, palette, reducedMotion, spectrum} = frame;
    const {levels, barColor, strongestBand} = spectrum;
    drawPulses(ctx, frame);
    const left = Math.min(24, width * .04);
    const step = (width - 2 * left) / flatBarCount;
    const barWidth = step * .76;
    const baseline = height * .72;
    const maxBarHeight = baseline - Math.min(48, height * .08);
    const peakColor = spectrumColor(palette[1], [255, 255, 255], .25);

    ctx.save();
    for (let i = 0; i < flatBarCount; i++) {
      const band = strongestBand(
        Math.floor(i * bandCount / flatBarCount),
        Math.floor((i + 1) * bandCount / flatBarCount)
      );
      const level = levels[band];
      if (reducedMotion || level >= peaks[i]) {
        peaks[i] = level;
        peakSpeeds[i] = 0;
      } else {
        peakSpeeds[i] += dt * 2;
        peaks[i] = Math.max(level, peaks[i] - peakSpeeds[i] * dt);
      }

      const barHeight = Math.max(4, level * maxBarHeight);
      const peakHeight = Math.max(barHeight, peaks[i] * maxBarHeight);
      const x = left + i * step + (step - barWidth) / 2;
      const y = baseline - barHeight;
      ctx.fillStyle = barColor(band);
      ctx.fillRect(x, y, barWidth, barHeight);

      ctx.globalAlpha = .19;
      ctx.fillRect(x, baseline + 1, barWidth, barHeight * .34);
      ctx.globalAlpha = 1;

      ctx.fillStyle = peakColor;
      ctx.fillRect(x, baseline - peakHeight - 4, barWidth, 2);
    }
    ctx.restore();
  }

  return {
    draw,
    reset() {
      pulseLevel = 0;
      peaks.fill(0);
      peakSpeeds.fill(0);
    }
  };
}
