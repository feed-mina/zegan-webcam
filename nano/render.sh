#!/usr/bin/env bash
# 영상 만들기: bash nano/render.sh  →  nano/out/chick.mp4
# 필요한 것: npm install, npm install -g playwright, 크롬, ffmpeg, 파이썬 numpy
set -euo pipefail
cd "$(dirname "$0")" && mkdir -p out build
npx esbuild film.js --bundle --format=esm --loader:.glb=binary --target=chrome110 --outfile=build/scene.js --log-level=error
cp capture.cjs build/ && python3 audio.py
export NODE_PATH="$(npm root -g)"
node build/capture.cjs build/silent.mp4
ffmpeg -v error -y -i build/silent.mp4 -i build/audio.wav -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 128k -movflags +faststart out/chick.mp4
rm -r build
