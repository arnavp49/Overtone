import {fftSize} from '../spectrum.js?v=waterfall';
import {createWaterfallSurface} from './waterfall-gl.js?v=waterfall-shortcuts';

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
  const surfaceRows = rows.map(() => new Float32Array(columnCount));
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

    // Smooth the displayed geometry while retaining the original levels in the history.
    const previous = size ? surfaceRows[(head + rowCount - 1) % rowCount] : null;
    const smooth = surfaceRows[head];
    for (let column = 0; column < columnCount; column++) {
      const nearLeft = row[Math.max(0, column - 1)];
      const nearRight = row[Math.min(columnCount - 1, column + 1)];
      const farLeft = row[Math.max(0, column - 2)];
      const farRight = row[Math.min(columnCount - 1, column + 2)];
      const averaged = (farLeft + 4 * nearLeft + 6 * row[column] + 4 * nearRight + farRight) / 16;
      const level = averaged * .76 + row[column] * .24;
      const last = previous?.[column] ?? 0;
      const weight = level > last ? .68 : .36;
      smooth[column] = last + (level - last) * weight;
    }

    // When frames arrive late, repeat the available sample for the missing time slots.
    for (let step = 1; step < steps; step++) {
      head = (head + 1) % rowCount;
      rows[head].set(row);
      surfaceRows[head].set(smooth);
    }
    size = Math.min(rowCount, size + steps);
  }

  return {
    update,
    rowAt(age) {
      return age >= 0 && age < size ? rows[(head + rowCount - age) % rowCount] : null;
    },
    readSurface(age) {
      return age >= 0 && age < size ? surfaceRows[(head + rowCount - age) % rowCount] : null;
    },
    get phase() { return elapsed / sampleInterval; },
    reset() {
      head = -1;
      size = 0;
      elapsed = 0;
    }
  };
}

const boxWidth = 4.8;
const boxDepth = 4.2;
const boxHeight = 1.55;
const halfWidth = boxWidth / 2;
const toneSteps = 32;
const ageSteps = 8;
const shadeSteps = 4;
const colorStops = [
  [0, [0, 64, 0]],
  [.22, [0, 255, 0]],
  [.45, [255, 255, 0]],
  [.65, [255, 122, 0]],
  [.85, [255, 0, 0]],
  [1, [255, 0, 0]]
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
  const brightness = (1 - age / ageSteps * .14) * (.90 + shade / shadeSteps * .10);
  const rgb = a.map((value, channel) => Math.round((value + (b[channel] - value) * blend) * brightness));
  return 'rgb(' + rgb.join(',') + ')';
});

function makeProjector(width, height, terrain, yawOffset, pitchOffset, zoom = 1) {
  const compact = width < 600;
  const baseYaw = terrain ? 0 : compact ? -.36 : -.56;
  const basePitch = terrain ? .25 : .37;
  const yaw = baseYaw + yawOffset;
  const pitch = Math.max(.05, Math.min(1.45, basePitch + pitchOffset));
  const distance = terrain ? 4.8 : 5.2;
  const centerY = boxHeight / 2;

  function projectAt(x, y, z, angleYaw, anglePitch) {
    const sinYaw = Math.sin(angleYaw), cosYaw = Math.cos(angleYaw);
    const sinPitch = Math.sin(anglePitch), cosPitch = Math.cos(anglePitch);
    const centeredY = y - centerY;
    const centeredZ = z - boxDepth / 2;
    const side = x * cosYaw - centeredZ * sinYaw;
    const depth = x * sinYaw + centeredZ * cosYaw;
    const screenY = centeredY * cosPitch + depth * sinPitch;
    const cameraDepth = distance + depth * cosPitch - centeredY * sinPitch;
    return [side / cameraDepth, -screenY / cameraDepth, cameraDepth];
  }

  // Fit scale once against the default orientation so orbiting stays centered without wobbling.
  const baseCorners = [-halfWidth, halfWidth].flatMap(x => [0, boxHeight].flatMap(y =>
    [0, boxDepth].map(z => projectAt(x, y, z, baseYaw, basePitch))
  ));
  const xs = baseCorners.map(([x]) => x);
  const ys = baseCorners.map(([, y]) => y);
  const left = Math.min(...xs), right = Math.max(...xs);
  const top = Math.min(...ys), bottom = Math.max(...ys);
  const margin = terrain ? 10 : compact ? 53 : 66;
  const baseScale = Math.min(
    Math.max(1, width - 2 * margin) / (right - left),
    height * (terrain ? .82 : .76) / (bottom - top)
  );
  const scale = baseScale * zoom;
  const offsetX = width / 2;
  const offsetY = height * (terrain ? .55 : .48);
  const sinYaw = Math.sin(yaw), cosYaw = Math.cos(yaw);
  const sinPitch = Math.sin(pitch), cosPitch = Math.cos(pitch);

  return (x, y, z) => {
    const centeredY = y - centerY;
    const centeredZ = z - boxDepth / 2;
    const side = x * cosYaw - centeredZ * sinYaw;
    const depth = x * sinYaw + centeredZ * cosYaw;
    const screenY = centeredY * cosPitch + depth * sinPitch;
    const cameraDepth = distance + depth * cosPitch - centeredY * sinPitch;
    return [offsetX + (side / cameraDepth) * scale, offsetY - (screenY / cameraDepth) * scale, cameraDepth];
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

const gpuColumns = 128;
const gpuRows = 128;
const fallbackColumns = 65;
const fallbackRows = 41;
const vertexStride = 6;

function createFallbackMesh(columns, rows) {
  const faces = [];
  for (let row = 0; row < rows - 1; row++) {
    const age = Math.round(row * ageSteps / (rows - 1));
    for (let column = 0; column < columns - 1; column++) {
      const a = (row * columns + column) * vertexStride;
      const b = a + vertexStride;
      const c = a + columns * vertexStride;
      const d = c + vertexStride;
      faces.push({a, b, c, age, depth: 0}, {a: d, b: c, c: b, age, depth: 0});
    }
  }

  return (ctx, data) => {
    for (const face of faces) face.depth = data[face.a + 2] + data[face.b + 2] + data[face.c + 2];
    faces.sort((a, b) => b.depth - a.depth);
    ctx.strokeStyle = 'rgba(0, 9, 1, .54)';
    ctx.lineWidth = .65;
    for (const {a, b, c, age} of faces) {
      const tone = Math.round((data[a + 3] + data[b + 3] + data[c + 3]) * toneSteps / 3);
      const shade = Math.round((data[a + 5] + data[b + 5] + data[c + 5]) * shadeSteps / 3);
      ctx.fillStyle = surfaceColors[(shade * (ageSteps + 1) + age) * (toneSteps + 1) + tone];
      ctx.beginPath();
      ctx.moveTo(data[a], data[a + 1]);
      ctx.lineTo(data[b], data[b + 1]);
      ctx.lineTo(data[c], data[c + 1]);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  };
}

export function createWaterfallView(surface) {
  const history = createWaterfallHistory();
  const gpuVertices = new Float32Array(gpuColumns * gpuRows * vertexStride);
  const fallbackVertices = new Float32Array(fallbackColumns * fallbackRows * vertexStride);
  const drawFallback = createFallbackMesh(fallbackColumns, fallbackRows);
  let renderer;
  let projector, lastWidth, lastHeight, lastTerrain, lastYaw, lastPitch, lastZoom;
  let smoothYaw = 0, smoothPitch = 0, smoothZoom = 1, orbitInitialized = false;

  surface.addEventListener('webglcontextlost', event => event.preventDefault());
  surface.addEventListener('webglcontextrestored', () => { renderer = undefined; });

  const maxDisplayAge = rowCount - 2;

  function surfaceAt(age) {
    // Scroll through the last complete time interval instead of jumping to the newest sample.
    const sampleAge = age + 1 - history.phase;
    const whole = Math.floor(sampleAge);
    const newer = history.readSurface(whole);
    const fraction = sampleAge - whole;
    if (fraction === 0) return column => newer?.[column] ?? 0;
    const older = history.readSurface(whole + 1);
    return column => {
      const a = newer?.[column] ?? 0;
      return a + ((older?.[column] ?? 0) - a) * fraction;
    };
  }

  function shapeLevel(raw, sensitivity) {
    if (raw <= 0) return 0;
    return Math.min(1, Math.pow(raw * sensitivity * 1.38, .88));
  }

  function prepareMesh(data, columns, rows, sensitivity) {
    for (let row = 0; row < rows; row++) {
      const age = row / (rows - 1);
      const sample = surfaceAt(age * maxDisplayAge);
      const z = boxDepth * age;
      for (let column = 0; column < columns; column++) {
        const index = (row * columns + column) * vertexStride;
        const position = column / (columns - 1);
        const bin = position * (columnCount - 1);
        const floor = Math.floor(bin);
        const next = Math.min(columnCount - 1, floor + 1);
        const base = sample(floor);
        const rawLevel = base + (sample(next) - base) * (bin - floor);
        const level = shapeLevel(rawLevel, sensitivity);
        const slope = sample(Math.min(columnCount - 1, floor + 2)) - sample(Math.max(0, floor - 2));
        const [x, y, depth] = projector(boxWidth * position - halfWidth, level * boxHeight, z);
        data[index] = x;
        data[index + 1] = y;
        data[index + 2] = depth;
        data[index + 3] = level;
        data[index + 4] = age;
        data[index + 5] = .84 + .16 * Math.max(-1, Math.min(1, 4 * slope));
      }
    }
  }

  function draw(ctx, {width, height, dt = 1 / 60, reducedMotion = false, sensitivity = 1, waterfallView, waterfallOrbit}) {
    const terrain = waterfallView === 'terrain';
    const targetYaw = waterfallOrbit.yaw;
    const targetPitch = waterfallOrbit.pitch;
    const targetZoom = waterfallOrbit.zoom ?? 1;
    if (!orbitInitialized || reducedMotion) {
      smoothYaw = targetYaw;
      smoothPitch = targetPitch;
      smoothZoom = targetZoom;
      orbitInitialized = true;
    } else {
      const damping = 1 - Math.exp(-Math.min(.1, Math.max(.001, dt)) * 14);
      let yawDelta = targetYaw - smoothYaw;
      if (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
      else if (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
      smoothYaw = (smoothYaw + yawDelta * damping) % (Math.PI * 2);
      smoothPitch += (targetPitch - smoothPitch) * damping;
      smoothZoom += (targetZoom - smoothZoom) * damping;
      if (Math.abs(yawDelta) < 1e-4) smoothYaw = targetYaw;
      if (Math.abs(targetPitch - smoothPitch) < 1e-4) smoothPitch = targetPitch;
      if (Math.abs(targetZoom - smoothZoom) < 1e-4) smoothZoom = targetZoom;
    }
    const yaw = smoothYaw;
    const pitch = smoothPitch;
    const zoom = smoothZoom;
    if (!projector || width !== lastWidth || height !== lastHeight || terrain !== lastTerrain ||
        yaw !== lastYaw || pitch !== lastPitch || zoom !== lastZoom) {
      projector = makeProjector(width, height, terrain, yaw, pitch, zoom);
      lastWidth = width;
      lastHeight = height;
      lastTerrain = terrain;
      lastYaw = yaw;
      lastPitch = pitch;
      lastZoom = zoom;
    }

    if (renderer === undefined) {
      try {
        renderer = createWaterfallSurface(surface, gpuColumns, gpuRows);
      } catch {
        renderer = null;
      }
    }
    let gpuDrawn = false;
    if (renderer) {
      prepareMesh(gpuVertices, gpuColumns, gpuRows, sensitivity);
      gpuDrawn = renderer.draw(gpuVertices, width, height, ctx.canvas.width, ctx.canvas.height);
    }
    if (surface.hidden === gpuDrawn) surface.hidden = !gpuDrawn;

    ctx.save();
    if (!gpuDrawn) {
      prepareMesh(fallbackVertices, fallbackColumns, fallbackRows, sensitivity);
      drawFallback(ctx, fallbackVertices);
    }
    if (!terrain) drawFrame(ctx, projector);

    const drawEdgeTrace = (sample, z) => {
      ctx.beginPath();
      for (let column = 0; column < columnCount; column++) {
        const x = boxWidth * column / (columnCount - 1) - halfWidth;
        const [px, py] = projector(x, shapeLevel(sample(column), sensitivity) * boxHeight, z);
        if (column === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };

    ctx.strokeStyle = terrain ? 'rgba(216, 236, 201, .62)' : '#f1f1e7';
    ctx.lineWidth = terrain ? 1 : 1.4;
    // Back/output edge (−4 s) and front/input edge (Now)
    drawEdgeTrace(surfaceAt(maxDisplayAge), boxDepth);
    drawEdgeTrace(surfaceAt(0), 0);

    if (!terrain) drawLabels(ctx, projector, width);
    ctx.restore();
  }

  return {
    draw,
    hide() { if (!surface.hidden) surface.hidden = true; },
    update: history.update,
    reset: history.reset
  };
}
