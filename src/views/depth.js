import {bandCount} from '../spectrum.js';

const tau = Math.PI * 2;
const depthBarCount = 20;
const depthPitch = .43;
const depthSin = Math.sin(depthPitch);
const depthCos = Math.cos(depthPitch);
const depthFaces = [
  {corners: [4, 7, 6, 5], light: 1.18},
  {corners: [0, 4, 5, 1], light: .85},
  {corners: [1, 5, 6, 2], light: 1},
  {corners: [2, 6, 7, 3], light: .70},
  {corners: [3, 7, 4, 0], light: .94},
];

export function createDepthView() {
  let depthAngle = 0;

  function projectDepth(width, height, x, y, z) {
    const depth = 4 - z * depthCos - y * depthSin;
    const scale = Math.min(width, height) * 1.04 / depth;
    return [width / 2 + x * scale, height * .56 - (y * depthCos - z * depthSin) * scale, depth];
  }

  function draw(ctx, {width, height, dt, reducedMotion, spectrum}) {
    const {levels, barColor, strongestBand} = spectrum;
    if (!reducedMotion) depthAngle = (depthAngle + dt * .35) % tau;
    const faces = [];
    for (let i = 0; i < depthBarCount; i++) {
      const band = strongestBand(
        Math.floor(i * bandCount / depthBarCount),
        Math.floor((i + 1) * bandCount / depthBarCount)
      );
      const angle = depthAngle + i * tau / depthBarCount;
      const cosine = Math.cos(angle);
      const sine = Math.sin(angle);
      const barHeight = .1 + levels[band] * 1.15;
      const base = [[1.13, -.122], [1.33, -.122], [1.33, .122], [1.13, .122]];
      const vertices = [0, barHeight].flatMap(y => base.map(([radius, tangent]) =>
        projectDepth(width, height, radius * cosine - tangent * sine, y, radius * sine + tangent * cosine)
      ));
      for (const {corners, light} of depthFaces) {
        const points = corners.map(index => vertices[index]);
        const [a, b, c] = points;
        // A clockwise face in world space may face away from the camera.
        if ((b[0] - a[0]) * (c[1] - a[1]) >= (b[1] - a[1]) * (c[0] - a[0])) continue;
        const depth = (a[2] + b[2] + c[2] + points[3][2]) / 4;
        faces.push({points, depth, band, light});
      }
    }

    ctx.strokeStyle = '#ffffff25';
    for (const radius of [1, 1.52]) {
      ctx.beginPath();
      for (let i = 0; i <= 64; i++) {
        const angle = i * tau / 64;
        const [x, y] = projectDepth(width, height, radius * Math.cos(angle), 0, radius * Math.sin(angle));
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    faces.sort((a, b) => b.depth - a.depth);
    for (const {points, band, light} of faces) {
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fillStyle = barColor(band, light);
      ctx.fill();
    }
  }

  return {
    draw,
    reset() { depthAngle = 0; }
  };
}
