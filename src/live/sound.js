/*
 * 방송 소리. 마이크가 꺼져 있어도 소리 줄은 늘 있어야 유튜브가 방송을 제대로 받으므로, 아무 소리 없는 줄을 깔아 두고 그 위에 마이크를 얹는다.
 * 캐릭터는 얼굴을 읽고 그리느라 목소리보다 조금 늦게 움직인다. 그래서 소리를 그만큼 늦춰 입 모양과 맞춘다. 내 스피커로는 내보내지 않는다.
 */
export const LATE = 0.15;

export function createSound({ Context = globalThis.AudioContext, ask = (want) => navigator.mediaDevices.getUserMedia(want) } = {}) {
  let ctx = null, out = null, gate = null, delay = null, meter = null, mic = null, wave = null, late = LATE, hushed = false;
  async function wake() {
    if (!ctx) {
      ctx = new Context({ sampleRate: 48000 }); out = ctx.createMediaStreamDestination(); gate = ctx.createGain(); delay = ctx.createDelay(1); meter = ctx.createAnalyser(); meter.fftSize = 1024; wave = new Float32Array(meter.fftSize);
      const quiet = ctx.createConstantSource(); quiet.offset.value = 0; quiet.connect(out); quiet.start(); delay.delayTime.value = late; gate.gain.value = hushed ? 0 : 1; delay.connect(gate); gate.connect(out);
    }
    if (ctx.state === 'suspended') await ctx.resume();
  }
  const drop = () => { mic?.node.disconnect(); mic?.stream.getTracks().forEach((t) => t.stop()); mic = null; };
  return {
    wake, get on() { return !!mic; }, get late() { return late; },
    /** 방송에 실을 소리 줄 */
    async track() { await wake(); return out.stream.getAudioTracks()[0]; },
    async setMic(on) {
      if (!on) { drop(); return; } if (mic) return; await wake();
      const stream = await ask({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false }); mic = { stream, node: ctx.createMediaStreamSource(stream) }; mic.node.connect(meter); mic.node.connect(delay);
    },
    /** 소리를 늦추는 시간 (초) */
    set late(s) { late = Math.max(0, Math.min(1, s)); if (delay) delay.delayTime.value = late; },
    /** 잠깐 가리는 동안에는 마이크도 막는다 */
    hush(on) { hushed = on; if (gate) gate.gain.value = on ? 0 : 1; },
    /** 마이크에 들어오는 소리 크기 0~1. 속삭임(-60dB)이 0, 큰 소리(0dB)가 1이다 */
    level() { if (!mic) return 0; meter.getFloatTimeDomainData(wave); let sum = 0; for (const v of wave) sum += v * v; return Math.max(0, Math.min(1, 1 + Math.log10(Math.sqrt(sum / wave.length) + 1e-6) / 3)); },
  };
}
