# VPS 에서 도는 상자: Node(화면과 서버) + 파이썬 Open3D(방 다듬기) + ffmpeg(유튜브 방송 보내기)
FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-venv libegl1 libgl1 libgomp1 libx11-6 libusb-1.0-0 && rm -rf /var/lib/apt/lists/*
# 그래픽 카드가 없으므로 CPU 전용 Open3D 를 쓴다 (400MB 대신 105MB)
RUN python3 -m venv /opt/py && /opt/py/bin/pip install --no-cache-dir open3d-cpu==0.20.0 numpy
# 유튜브 방송을 보내는 도구. 위의 큰 묶음을 다시 받지 않게 따로 둔다
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN mkdir -p anime/cache anime/model scan/out live/out && chown node:node anime/cache anime/model scan/out live/out
ENV PYTHON=/opt/py/bin/python HOST=0.0.0.0 PORT=8080
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD ["node", "-e", "fetch('http://localhost:8080/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "server.mjs"]
