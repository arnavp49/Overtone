import {bandCount, spectrumColor} from '../spectrum.js';

const ringStart = 152 * Math.PI / 180;
const ringSweep = 299 * Math.PI / 180;
const ringStep = ringSweep / bandCount;

export function drawRing(ctx, {width, height, immersive, spectrum, palette}) {
  const {levels, barColor} = spectrum;
  const [first, second] = palette;
  const size = Math.min(width, height);
  const radius = size * .325;
  const outer = levels.map((level, i) => {
    const next = levels[Math.min(i + 1, bandCount - 1)];
    return radius + size * (.038 + .096 * (level * .7 + next * .3));
  });

  ctx.save();
  // Leave room for the playback dock on shorter screens.
  const dockInset = immersive ? 0 : Math.max(0, Math.min(25, (775 - height) * .16));
  ctx.translate(width / 2, height * .515 - dockInset);

  // One connected silhouette casts a soft halo without dark seams between bars.
  ctx.beginPath();
  for (let i = 0; i < bandCount; i++) {
    const start = ringStart + i * ringStep;
    ctx.arc(0, 0, outer[i], start, start + ringStep);
  }
  ctx.arc(0, 0, radius, ringStart + ringSweep, ringStart, true);
  ctx.closePath();
  ctx.fillStyle = spectrumColor(first, second, .42);
  ctx.shadowColor = ctx.fillStyle;
  ctx.shadowBlur = size * .085 * (ctx.canvas.width / width);
  ctx.globalAlpha = .74;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;

  for (let i = 0; i < bandCount; i++) {
    const start = ringStart + i * ringStep;
    const end = Math.min(start + ringStep * 1.08, ringStart + ringSweep);
    ctx.fillStyle = barColor(i);
    ctx.beginPath();
    ctx.arc(0, 0, outer[i], start, end);
    ctx.arc(0, 0, radius, end, start, true);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
