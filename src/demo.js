// 웹캠 없이 보여 주는 12초짜리 시범: 인사 → 만세 → 갸웃 윙크 → 깜짝
export function demoAt(time) {
  const t = time % 12, beat = Math.sin(time * 9), blink = time % 3.4 < 0.17 ? 1 : 0;
  if (t < 3) return { head: { turn: -0.12, tilt: -0.12 }, face: { mouthSmile: 1, jawOpen: 0.4 + 0.3 * Math.sin(time * 6), eyeBlinkLeft: blink, eyeBlinkRight: blink }, arms: { L: [0.75 + 0.2 * beat, 0.75, 0.15] }, ears: 0.1 * beat };
  if (t < 6) { const hop = Math.abs(Math.sin(time * 4)); return { head: { nod: -0.1, tilt: 0.1 * Math.sin(time * 4) }, face: { mouthSmile: 1, jawOpen: 0.9, eyeBlinkLeft: 1, eyeBlinkRight: 1 }, arms: { L: [0.7, 0.8, 0.1], R: [-0.7, 0.8, 0.1] }, lift: 0.35 * hop, squash: 0.95 + 0.1 * hop }; }
  if (t < 9) return { head: { nod: 0.06, turn: 0.3, tilt: 0.28 }, face: { mouthSmile: 0.9, eyeBlinkLeft: t > 6.6 && t < 8 ? 1 : 0, eyeBlinkRight: 0 }, arms: { L: [0.75, 0.5, 0.45] } };
  return { head: { turn: -0.35 }, face: { surprise: t > 9.4 ? 1 : 0, jawOpen: t > 9.4 ? 0.6 : 0 } };
}
