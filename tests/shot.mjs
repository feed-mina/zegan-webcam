// faces.json 의 줄인 자료를 사진 한 장처럼 펼친다
import fs from 'node:fs';
export const F = JSON.parse(fs.readFileSync(new URL('./faces.json', import.meta.url)));
export const shot = (name) => { const f = F[name], mask = new Uint8Array(f.width * f.height), rgba = new Uint8ClampedArray(mask.length * 4); let i = 0;
  for (let r = 0; r < f.runs.length; r += 2) for (let n = 0; n < f.runs[r + 1]; n++, i++) { mask[i] = f.runs[r]; rgba.set([...f.colors[f.runs[r]], 255], i * 4); }
  return { width: f.width, height: f.height, matrix: f.matrix, blendshapes: f.blendshapes, landmarks: f.landmarks.map(([x, y, z]) => ({ x, y, z })), mask, rgba }; };
