import wave
import numpy as np
DUR, SR = 12, 44100
span = lambda d: np.arange(int(round(d * SR))) / SR
mix = np.zeros(DUR * SR)
def note(m, t0, g=0.3, d=1.4):
    t, i = span(d), int(round(t0 * SR)); f = 440 * 2 ** ((m - 69) / 12)
    x = (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t)) * np.exp(-4 * t) * np.minimum(1, t / 0.005) * g
    n = min(len(x), len(mix) - i); mix[i:i + n] += x[:n]
CHORDS = [(60, 64, 67), (57, 60, 64), (65, 69, 72), (67, 71, 74)]      # 장면마다 화음 하나
for bar, chord in enumerate(CHORDS):
    for step in range(8): note(chord[step % 3] + 12 * (step % 4 == 3), bar * 3 + step * 0.375)
    note(chord[0] - 12, bar * 3, 0.35, 2.5)
note(84, 6.7, 0.35); note(72, 11, 0.4, 1)
mix[-SR // 2:] *= np.linspace(1, 0, SR // 2)
peak = np.abs(mix).max(); assert np.isfinite(peak) and peak > 1e-3
with wave.open('build/audio.wav', 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix / peak * 0.7 * 32767).astype('<i2').tobytes())
