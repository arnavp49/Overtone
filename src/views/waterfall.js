import {fftSize, spectrumColor} from '../spectrum.js?v=waterfall';

const maxHz = 10000;
const minDb = -100;
const maxDb = -30;
const historySeconds = 4;
const sampleInterval = 1 / 30;
const rowCount = Math.round(historySeconds / sampleInterval) + 1;
const columnCount = 161;
const columnHz = maxHz / (columnCount - 1);

export function createWaterfallHistory() {
  const rows = Array.from({length: rowCount}, () => new Float32Array(columnCount));
  let head = -1;
  let size = 0;
  let elapsed = 0;

  function update(dt, bins, sampleRate) {
    if (!bins) return;
    elapsed += dt;
    if (elapsed < sampleInterval) return;
    const steps = Math.min(rowCount, Math.floor(elapsed / sampleInterval));
    elapsed %= sampleInterval;

    head = (head + 1) % rowCount;
    const row = rows[head];
    row.fill(0);
    const binHz = sampleRate / fftSize;
    const lastBin = Math.min(bins.length - 1, Math.floor(maxHz / binHz));
    for (let bin = 0; bin <= lastBin; bin++) {
      // Keep narrow peaks by taking the loudest bin nearest each linear column.
      const column = Math.round(bin * binHz / columnHz);
      const level = Math.min(1, (bins[bin] - minDb) / (maxDb - minDb));
      if (level > row[column]) row[column] = level;
    }

    // When frames arrive late, repeat the available sample for the missing time slots.
    for (let step = 1; step < steps; step++) {
      head = (head + 1) % rowCount;
      rows[head].set(row);
    }
    size = Math.min(rowCount, size + steps);
  }

  return {
    update,
    rowAt(age) {
      return age >= 0 && age < size ? rows[(head + rowCount - age) % rowCount] : null;
    },
    reset() {
      head = -1;
      size = 0;
      elapsed = 0;
    }
  };
}

const boxWidth = 5.1;
const boxDepth = 3.5;
const boxHeight = 1.32;
const halfWidth = boxWidth / 2;
const ageGroups = 5;
const intensityGroups = 8;
const meshStyles = Array.from({length: ageGroups * intensityGroups}, (_, index) => {
  const intensity = (index % intensityGroups) / (intensityGroups - 1);
  const age = Math.floor(index / intensityGroups) / (ageGroups - 1);
  const green = [48, 198, 53];
  const color = intensity < .66
    ? spectrumColor([10, 44, 19], green, intensity / .66)
    : spectrumColor(green, [255, 171, 30], (intensity - .66) / .34);
  return {color, opacity: (0.36 + intensity * .62) * (1 - age * .68)};
});

function makeProjector(width, height, terrain) {
  const yaw = terrain ? 0 : -.26;
  const pitch = terrain ? .25 : .32;
  const distance = terrain ? 4.25 : 6.4;
  const sinYaw = Math.sin(yaw), cosYaw = Math.cos(yaw);
  const sinPitch = Math.sin(pitch), cosPitch = Math.cos(pitch);

  function project(x, y, z) {
    const centeredZ = z - boxDepth / 2;
    const side = x * cosYaw - centeredZ * sinYaw;
    const depth = x * sinYaw + centeredZ * cosYaw;
    const screenY = y * cosPitch + depth * sinPitch;
    const perspective = 1 / (distance + depth * cosPitch - y * sinPitch);
    return [side * perspective, -screenY * perspective];
  }

  const corners = [-halfWidth, halfWidth].flatMap(x => [0, boxHeight].flatMap(y =>
    [0, boxDepth].map(z => project(x, y, z))
  ));
  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  const left = Math.min(...xs), right = Math.max(...xs);
  const top = Math.min(...ys), bottom = Math.max(...ys);
  const margin = terrain ? 10 : width < 600 ? 53 : 78;
  const scale = Math.min(
    Math.max(1, width - 2 * margin) / (right - left),
    height * (terrain ? .69 : .64) / (bottom - top)
  );
  const offsetX = width / 2 - (left + right) * scale / 2;
  const offsetY = height * (terrain ? .59 : .51) - (top + bottom) * scale / 2;
  return (x, y, z) => {
    const [px, py] = project(x, y, z);
    return [offsetX + px * scale, offsetY + py * scale];
  };
}

function drawFrame(ctx, project) {
  ctx.strokeStyle = 'rgba(234, 237, 228, .56)';
  ctx.lineWidth = .8;
  ctx.beginPath();
  for (const x of [-halfWidth, halfWidth]) {
    ctx.moveTo(...project(x, 0, 0));
    ctx.lineTo(...project(x, 0, boxDepth));
    ctx.lineTo(...project(x, boxHeight, boxDepth));
    ctx.lineTo(...project(x, boxHeight, 0));
    ctx.lineTo(...project(x, 0, 0));
  }
  for (const z of [0, boxDepth]) {
    for (const y of [0, boxHeight]) {
      ctx.moveTo(...project(-halfWidth, y, z));
      ctx.lineTo(...project(halfWidth, y, z));
    }
  }
  ctx.stroke();
}

function drawLabels(ctx, project, width) {
  const compact = width < 600;
  ctx.fillStyle = '#e4e8df';
  ctx.font = (compact ? 10 : 12) + 'px Tahoma, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'center';
  for (const frequency of compact ? [0, 5000, maxHz] : [0, 2000, 4000, 6000, 8000, maxHz]) {
    const [x, y] = project(-halfWidth + boxWidth * frequency / maxHz, 0, 0);
    ctx.fillText(frequency === 0 ? '0 Hz' : frequency / 1000 + ' kHz', x, y + 8);
  }

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  for (const db of compact ? [minDb, -65, maxDb] : [minDb, -82, -65, -47, maxDb]) {
    const [x, y] = project(-halfWidth, boxHeight * (db - minDb) / (maxDb - minDb), 0);
    ctx.fillText('−' + Math.abs(db) + ' dB', x - 6, y);
  }

  ctx.textAlign = 'left';
  for (const seconds of compact ? [0, 2, historySeconds] : [0, 1, 2, 3, historySeconds]) {
    const [x, y] = project(halfWidth, 0, boxDepth * seconds / historySeconds);
    ctx.fillText(seconds === 0 ? 'Now' : '−' + seconds + ' s', x + 6, y);
  }
}

export function createWaterfallView() {
  const history = createWaterfallHistory();
  // Draw every other time sample to keep the wireframe clear at typical screen resolutions.
  const rowStride = 2;
  const drawRows = Math.floor((rowCount - 1) / rowStride) + 1;
  const xs = new Float32Array(drawRows * columnCount);
  const ys = new Float32Array(xs.length);
  const levels = new Float32Array(xs.length);
  let projector, lastWidth, lastHeight, lastTerrain;

  function draw(ctx, {width, height, waterfallView}) {
    const terrain = waterfallView === 'terrain';
    if (!projector || width !== lastWidth || height !== lastHeight || terrain !== lastTerrain) {
      projector = makeProjector(width, height, terrain);
      lastWidth = width;
      lastHeight = height;
      lastTerrain = terrain;
    }

    for (let rowIndex = 0; rowIndex < drawRows; rowIndex++) {
      const historyRow = history.rowAt(rowIndex * rowStride);
      const depth = boxDepth * rowIndex / (drawRows - 1);
      for (let column = 0; column < columnCount; column++) {
        const i = rowIndex * columnCount + column;
        const level = historyRow?.[column] ?? 0;
        const [x, y] = projector(boxWidth * column / (columnCount - 1) - halfWidth, level * boxHeight, depth);
        xs[i] = x;
        ys[i] = y;
        levels[i] = level;
      }
    }

    const paths = meshStyles.map(() => new Path2D());
    function addEdge(first, second, age) {
      const intensity = Math.round(Math.max(levels[first], levels[second]) * (intensityGroups - 1));
      const path = paths[age * intensityGroups + intensity];
      path.moveTo(xs[first], ys[first]);
      path.lineTo(xs[second], ys[second]);
    }

    for (let row = drawRows - 1; row >= 0; row--) {
      const age = Math.round(row * (ageGroups - 1) / (drawRows - 1));
      for (let column = 0; column < columnCount; column++) {
        const i = row * columnCount + column;
        if (column < columnCount - 1) addEdge(i, i + 1, age);
        if (row < drawRows - 1) addEdge(i, i + columnCount, age);
      }
    }

    ctx.save();
    if (!terrain) drawFrame(ctx, projector);
    ctx.lineWidth = .7;
    // Stroke quieter colors first so the active ridges stay visible.
    for (let intensity = 0; intensity < intensityGroups; intensity++) {
      for (let age = ageGroups - 1; age >= 0; age--) {
        const index = age * intensityGroups + intensity;
        ctx.globalAlpha = meshStyles[index].opacity;
        ctx.strokeStyle = meshStyles[index].color;
        ctx.stroke(paths[index]);
      }
    }

    ctx.globalAlpha = 1;
    ctx.strokeStyle = terrain ? 'rgba(216, 236, 201, .58)' : '#f1f1e7';
    ctx.lineWidth = terrain ? 1 : 1.4;
    ctx.beginPath();
    ctx.moveTo(xs[0], ys[0]);
    for (let column = 1; column < columnCount; column++) ctx.lineTo(xs[column], ys[column]);
    ctx.stroke();

    if (!terrain) drawLabels(ctx, projector, width);
    ctx.restore();
  }

  return {draw, update: history.update, reset: history.reset};
}
