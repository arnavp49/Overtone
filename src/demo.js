const tau = Math.PI * 2;

export function makeDemo() {
  const sampleRate = 24000;
  const beat = .5;
  const length = sampleRate * beat * 16;
  const wav = new ArrayBuffer(44 + length * 2);
  const view = new DataView(wav);
  for (const [offset, tag] of [[0, 'RIFF'], [8, 'WAVE'], [12, 'fmt '], [36, 'data']]) {
    for (let i = 0; i < 4; i++) view.setUint8(offset + i, tag.charCodeAt(i));
  }
  view.setUint32(4, wav.byteLength - 8, true);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  view.setUint32(40, length * 2, true);

  const notes = [55, 55, 65.41, 49];
  const melody = [4, 7, 12, 7, 3, 7, 10, 14];
  let seed = 113;
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const quarter = Math.floor(t / beat);
    const eighth = Math.floor(t / (beat / 2));
    const b = t % beat;
    const e = t % (beat / 2);
    const root = notes[Math.floor(quarter / 4)];
    const kick = Math.sin(tau * (47 * b + 2.7 * (1 - Math.exp(-32 * b)))) * Math.exp(-19 * b);
    const bassPhase = tau * root * e;
    const bass = (Math.sin(bassPhase) + .25 * Math.sin(3 * bassPhase)) * Math.exp(-9 * e);
    const pluckPhase = tau * root * 4 * 2 ** (melody[eighth % 8] / 12) * e;
    const pluck = (Math.sin(pluckPhase) + .38 * Math.sin(2 * pluckPhase)) * Math.exp(-13 * e);
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = (seed / 2147483648 - 1) * Math.exp(-65 * e);
    const attack = Math.min(1, e * 250, (length - i) / 90);
    const sample = (.39 * kick + .24 * bass + .13 * pluck + .09 * noise) * attack;
    view.setInt16(44 + i * 2, sample * 32767, true);
  }
  return new Blob([wav], {type: 'audio/wav'});
}
