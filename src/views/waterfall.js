import {fftSize} from '../spectrum.js?v=waterfall';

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
const toneSteps = 32;
const ageSteps = 8;
const shadeSteps = 4;
const colorStops = [
  [0, [5, 30, 10]],
  [.22, [7, 99, 21]],
  [.48, [50, 255, 4]],
  [.76, [170, 245, 0]],
  [1, [255, 159, 11]]
];
const surfaceColors = Array.from({
  length: (toneSteps + 1) * (ageSteps + 1) * (shadeSteps + 1)
}, (_, index) => {
  const level = (index % (toneSteps + 1)) / toneSteps;
  const age = Math.floor(index / (toneSteps + 1)) % (ageSteps + 1);
  const shade = Math.floor(index / ((toneSteps + 1) * (ageSteps + 1)));
  const upper = colorStops.findIndex(([position]) => position >= level);
  const [low, a] = colorStops[Math.max(0, upper - 1)];
  const [high, b] = colorStops[Math.max(1, upper)];
  const blend = (level - low) / (high - low);
  const brightness = (1 - age / ageSteps * .56) * (.66 + shade / shadeSteps * .34);
  const rgb = a.map((value, channel) => Math.round((value + (b[channel] - value) * blend) * brightness));
  return 'rgb(' + rgb.join(',') + ')';
});

function makeProjector(width, height, terrain, yawOffset, pitchOffset) {
  const compact = width < 600;
  const yaw = (terrain ? 0 : compact ? -.36 : -.56) + yawOffset;
  const pitch = Math.max(.09, (terrain ? .25 : .37) + pitchOffset);
  const distance = terrain ? 4.2 : 4.65;
  const sinYaw = Math.sin(yaw), cosYaw = Math.cos(yaw);
  const sinPitch = Math.sin(pitch), cosPitch = Math.cos(pitch);

  function project(x, y, z) {
    const centeredZ = z - boxDepth / 2;
    const side = x * cosYaw - centeredZ * sinYaw;
    const depth = x * sinYaw + centeredZ * cosYaw;
    const screenY = y * cosPitch + depth * sinPitch;
    const cameraDepth = distance + depth * cosPitch - y * sinPitch;
    return [side / cameraDepth, -screenY / cameraDepth, cameraDepth];
  }

  const corners = [-halfWidth, halfWidth].flatMap(x => [0, boxHeight].flatMap(y =>
    [0, boxDepth].map(z => project(x, y, z))
  ));
  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  const left = Math.min(...xs), right = Math.max(...xs);
  const top = Math.min(...ys), bottom = Math.max(...ys);
  const margin = terrain ? 10 : compact ? 53 : 66;
  const scale = Math.min(
    Math.max(1, width - 2 * margin) / (right - left),
    height * (terrain ? .82 : .76) / (bottom - top)
  );
  const offsetX = width / 2 - (left + right) * scale / 2;
  const offsetY = height * (terrain ? .55 : .48) - (top + bottom) * scale / 2;
  return (x, y, z) => {
    const [px, py, depth] = project(x, y, z);
    return [offsetX + px * scale, offsetY + py * scale, depth];
  };
}

function drawFrame(ctx, project) {
  const point = (x, y, z) => {
    const [px, py] = project(x, y, z);
    return [px, py];
  };
  ctx.strokeStyle = 'rgba(234, 237, 228, .65)';
  ctx.lineWidth = .8;
  ctx.beginPath();
  for (const x of [-halfWidth, halfWidth]) {
    ctx.moveTo(...point(x, 0, 0));
    ctx.lineTo(...point(x, 0, boxDepth));
    ctx.lineTo(...point(x, boxHeight, boxDepth));
    ctx.lineTo(...point(x, boxHeight, 0));
    ctx.lineTo(...point(x, 0, 0));
  }
  for (const z of [0, boxDepth]) {
    for (const y of [0, boxHeight]) {
      ctx.moveTo(...point(-halfWidth, y, z));
      ctx.lineTo(...point(halfWidth, y, z));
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
  // Retain the full FFT history and draw a coarser surface with the peaks preserved.
  const rowStride = 3;
  const columnStride = 2;
  const meshRows = Math.floor((rowCount - 1) / rowStride) + 1;
  const meshColumns = Math.floor((columnCount - 1) / columnStride) + 1;
  const vertexCount = meshRows * meshColumns;
  const xs = new Float32Array(vertexCount);
  const ys = new Float32Array(vertexCount);
  const depths = new Float32Array(vertexCount);
  const levels = new Float32Array(vertexCount);
  const faces = [];
  for (let row = 0; row < meshRows - 1; row++) {
    const age = Math.round(row * ageSteps / (meshRows - 1));
    for (let column = 0; column < meshColumns - 1; column++) {
      const a = row * meshColumns + column;
      const b = a + 1;
      const c = a + meshColumns;
      const d = c + 1;
      faces.push({a, b, c, age, depth: 0}, {a: d, b: c, c: b, age, depth: 0});
    }
  }
  let projector, lastWidth, lastHeight, lastTerrain, lastYaw, lastPitch;

  function draw(ctx, {width, height, waterfallView, waterfallOrbit}) {
    const terrain = waterfallView === 'terrain';
    const {yaw, pitch} = waterfallOrbit;
    if (!projector || width !== lastWidth || height !== lastHeight || terrain !== lastTerrain ||
        yaw !== lastYaw || pitch !== lastPitch) {
      projector = makeProjector(width, height, terrain, yaw, pitch);
      lastWidth = width;
      lastHeight = height;
      lastTerrain = terrain;
      lastYaw = yaw;
      lastPitch = pitch;
    }

    for (let row = 0; row < meshRows; row++) {
      const historyRow = history.rowAt(row * rowStride);
      const z = boxDepth * row / (meshRows - 1);
      for (let column = 0; column < meshColumns; column++) {
        const i = row * meshColumns + column;
        const bin = column * columnStride;
        const level = historyRow ? Math.max(historyRow[bin], historyRow[bin - 1] ?? 0) : 0;
        const x = boxWidth * column / (meshColumns - 1) - halfWidth;
        const [px, py, depth] = projector(x, level * boxHeight, z);
        xs[i] = px;
        ys[i] = py;
        depths[i] = depth;
        levels[i] = level;
      }
    }

    for (const face of faces) {
      face.depth = depths[face.a] + depths[face.b] + depths[face.c];
    }
    // Draw back to front so the outer ridges stay solid as the camera orbits.
    faces.sort((a, b) => b.depth - a.depth);

    ctx.save();
    if (!terrain) drawFrame(ctx, projector);
    ctx.strokeStyle = 'rgba(0, 9, 1, .84)';
    ctx.lineWidth = .69;
    for (const {a, b, c, age} of faces) {
      const tone = Math.round((levels[a] + levels[b] + levels[c]) * toneSteps / 3);
      const slope = Math.max(-1, Math.min(1, 3 * (levels[b] - levels[c])));
      const shade = Math.round((.68 + slope * .32) * shadeSteps);
      ctx.fillStyle = surfaceColors[(shade * (ageSteps + 1) + age) * (toneSteps + 1) + tone];
      ctx.beginPath();
      ctx.moveTo(xs[a], ys[a]);
      ctx.lineTo(xs[b], ys[b]);
      ctx.lineTo(xs[c], ys[c]);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Use the original frequency columns for the live trace and its frequency labels.
    const newest = history.rowAt(0);
    ctx.strokeStyle = terrain ? 'rgba(216, 236, 201, .62)' : '#f1f1e7';
    ctx.lineWidth = terrain ? 1 : 1.4;
    ctx.beginPath();
    for (let column = 0; column < columnCount; column++) {
      const x = boxWidth * column / (columnCount - 1) - halfWidth;
      const [px, py] = projector(x, (newest?.[column] ?? 0) * boxHeight, 0);
      if (column === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    if (!terrain) drawLabels(ctx, projector, width);
    ctx.restore();
  }

  return {draw, update: history.update, reset: history.reset};
}
