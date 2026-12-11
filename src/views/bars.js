import {bandCount, spectrumMinHz, spectrumMaxHz, spectrumColor} from '../spectrum.js';

const flatBarCount = 144;
const tau = Math.PI * 2;
const pulseRanges = {
  bass: [spectrumMinHz, 170],
  mid: [170, 2500],
  treble: [2500, spectrumMaxHz]
};

export function createBarsView() {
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
    const {width, height, spectrum} = frame;
    const {levels, barColor, strongestBand} = spectrum;
    drawPulses(ctx, frame);
    const left = Math.min(24, width * .04);
    const step = (width - 2 * left) / flatBarCount;
    const barWidth = step * .76;
    const baseline = height * .72;
    const maxBarHeight = baseline - Math.min(48, height * .08);
    ctx.strokeStyle = '#ffffff20';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = baseline - i * height * .115;
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(width - left, y);
      ctx.stroke();
    }
    for (let i = 0; i < flatBarCount; i++) {
      const band = strongestBand(
        Math.floor(i * bandCount / flatBarCount),
        Math.floor((i + 1) * bandCount / flatBarCount)
      );
      const barHeight = Math.max(4, levels[band] * maxBarHeight);
      const x = left + i * step + (step - barWidth) / 2;
      const y = baseline - barHeight;
      ctx.fillStyle = barColor(band);
      ctx.fillRect(x, y, barWidth, barHeight);
    }
  }

  return {
    draw,
    reset() { pulseLevel = 0; }
  };
}
