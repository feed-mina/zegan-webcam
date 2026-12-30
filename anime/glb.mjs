/* GLB(VRM) 파일을 풀고, 옷이나 머리카락 같은 조각을 더하고, 다시 묶는다. VRM 전용 정보는 건드리지 않고 그대로 둔다. */
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }, KIND = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };

export function unpack(file) {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength), size = view.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(file.subarray(20, 20 + size))), bin = file.subarray(28 + size);
  const parts = json.bufferViews.map((v) => bin.slice(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength));
  return {
    json, parts,
    /** 숫자 표 하나를 읽는다 (조금씩 띄어 적은 표는 다루지 않는다) */
    table(i) { const a = json.accessors[i], T = KIND[a.componentType], v = json.bufferViews[a.bufferView]; if (v.byteStride && v.byteStride !== SIZE[a.type] * T.BYTES_PER_ELEMENT) throw new Error('띄어 적은 표'); return new T(parts[a.bufferView].slice(a.byteOffset ?? 0, (a.byteOffset ?? 0) + a.count * SIZE[a.type] * T.BYTES_PER_ELEMENT).buffer); },
    part(bytes, target) { parts.push(bytes); json.bufferViews.push({ buffer: 0, byteOffset: 0, byteLength: bytes.byteLength, ...(target ? { target } : {}) }); return parts.length - 1; },
    put(values, type, { bounds = false, target = 34962, normalized = false } = {}) {
      const componentType = Number(Object.keys(KIND).find((k) => values instanceof KIND[k])), n = SIZE[type], a = { bufferView: this.part(new Uint8Array(values.buffer, values.byteOffset, values.byteLength).slice(), target), componentType, count: values.length / n, type, ...(normalized ? { normalized } : {}) };
      if (bounds) { a.min = Array(n).fill(Infinity); a.max = Array(n).fill(-Infinity); values.forEach((v, i) => { a.min[i % n] = Math.min(a.min[i % n], v); a.max[i % n] = Math.max(a.max[i % n], v); }); }
      json.accessors.push(a); return json.accessors.length - 1;
    },
    pack() {
      // 아무도 쓰지 않는 조각은 빼고, 4바이트에 맞춰 이어 붙인다
      const used = new Set(); JSON.stringify(json, (k, v) => { if (k === 'bufferView') used.add(v); return v; });
      const moved = new Map(), keep = []; let at = 0; parts.forEach((p, i) => { if (!used.has(i)) return; moved.set(i, keep.length); keep.push([p, at]); json.bufferViews[i].byteOffset = at; at += Math.ceil(p.byteLength / 4) * 4; });
      const out = JSON.parse(JSON.stringify(json, (k, v) => (k === 'bufferView' ? moved.get(v) : v))); out.bufferViews = json.bufferViews.filter((_, i) => used.has(i)).map((v, i) => ({ ...v, byteLength: keep[i][0].byteLength })); out.buffers = [{ byteLength: at }];
      let text = JSON.stringify(out); while (Buffer.byteLength(text) % 4) text += ' '; const head = Buffer.from(text), file = Buffer.alloc(28 + head.length + at), w = (v, o) => file.writeUInt32LE(v, o);
      w(0x46546c67, 0); w(2, 4); w(file.length, 8); w(head.length, 12); w(0x4e4f534a, 16); head.copy(file, 20); w(at, 20 + head.length); w(0x004e4942, 24 + head.length); for (const [p, o] of keep) file.set(p, 28 + head.length + o); return file;
    },
  };
}
