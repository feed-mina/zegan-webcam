"""얼굴을 GNM 으로 읽는 서버. 켜고 나서 크롬에서 http://localhost:8000/room (캐릭터가 사는 방), http://localhost:8000 (3D 병아리), http://localhost:8000/clay (찰흙 병아리)를 연다.

  python gnm/server.py            가벼운 모드 (얼굴 점 모델, 약 33MB)
  python gnm/server.py --precise  정밀 모드 (GMR 모델, 약 1.9GB. 그래픽 카드가 없으면 많이 느리다)
  python gnm/server.py --check    웹캠 없이 예시 얼굴로 방향과 속도만 확인한다
  --threads 4 처럼 CPU 일꾼 수를 직접 정할 수 있다. 정하지 않으면 코어 수보다 하나 적게, 많아야 4개를 쓴다.
  --gpu 를 붙이면 그래픽 카드를 써 본다. 안 되면 보통 칩으로 켠다.

웹캠은 브라우저가 켜고, 사진은 이 컴퓨터 안에서만 오간다.
"""

import argparse
import asyncio
from functools import partial
import json
from pathlib import Path
import shutil
import subprocess
import sys
import time

import cv2
from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, HTMLResponse, RedirectResponse, Response
import numpy as np

HOME = Path(__file__).resolve().parent.parent
PAGES = {'/': HOME / 'soft-chick.html', '/3d': HOME / 'soft-chick.html', '/clay': HOME / 'clay-chick.html', '/room': HOME / 'room.html'}
MOVED = {'/anime': '/room#near'}             # 방으로 합친 옛 주소. 새 자리로 잇는다 (build.mjs 의 MOVED 와 같다)
MODEL = HOME / 'anime/model/person.vrm'      # node anime/make.mjs 가 만든다
ME = HOME / 'anime/model/me.vrm'             # 화면의 "내 모습 읽기"가 만든다


def make_me(numbers):
    """내 모습 숫자(사진 아님)로 캐릭터를 만든다. 잘되면 '' 를, 아니면 까닭을 돌려준다."""
    node = shutil.which('node')
    if not node:
        return 'Node.js 가 없어서 캐릭터를 만들 수 없어요'
    done = subprocess.run([node, str(HOME / 'anime/make.mjs'), '--mine'], input=numbers, capture_output=True, cwd=HOME)
    return '' if done.returncode == 0 else done.stderr.decode('utf-8', 'replace').strip()[-300:] or '만들지 못했어요'


def make_app(engine, port=8000):
    app, busy, making = FastAPI(docs_url=None, redoc_url=None, openapi_url=None), asyncio.Lock(), asyncio.Lock()
    homes = {f'http://localhost:{port}', f'http://127.0.0.1:{port}'}

    def page(file):
        mode = 'precise' if engine.precise else 'light'
        return HTMLResponse(file.read_text(encoding='utf-8').replace('<html lang="ko">', f'<html lang="ko" data-gnm="{mode}">', 1), headers={'Cache-Control': 'no-store'})

    for path, file in PAGES.items():
        app.add_api_route(path, partial(page, file))

    def go(new):
        return RedirectResponse(new, status_code=302)

    for path, new in MOVED.items():
        app.add_api_route(path, partial(go, new), response_model=None)

    @app.get('/model/person.vrm')
    def model():
        return FileResponse(MODEL, media_type='model/gltf-binary', headers={'Cache-Control': 'no-store'}) if MODEL.exists() else Response(status_code=404)

    @app.get('/model/me.vrm')
    def me():
        return FileResponse(ME, media_type='model/gltf-binary', headers={'Cache-Control': 'no-store'}) if ME.exists() else Response(status_code=404)

    @app.api_route('/model/me', methods=['POST', 'DELETE'])
    async def mine(request: Request):
        if request.headers.get('origin') not in homes:      # 다른 웹사이트가 몰래 부르지 못하게 한다
            return Response('이 화면에서만 만들 수 있어요', 403)
        if request.method == 'DELETE':
            ME.unlink(missing_ok=True)
            return Response('ok')
        numbers = await request.body()
        if len(numbers) > 5000:
            return Response('너무 길어요', 413)
        if making.locked():
            return Response('이미 만드는 중이에요', 409)
        async with making:
            wrong = await asyncio.to_thread(make_me, numbers)
        return Response(wrong or 'ok', 500 if wrong else 200, media_type='text/plain; charset=utf-8')

    @app.websocket('/ws')
    async def talk(ws: WebSocket):
        if ws.headers.get('origin') not in homes:          # 다른 웹사이트가 몰래 붙지 못하게 한다
            await ws.close(code=1008)
            return
        await ws.accept()
        if busy.locked():
            await ws.close(code=1013, reason='busy')
            return
        async with busy:
            engine.reset()
            try:
                while True:
                    message = await ws.receive()
                    if message['type'] == 'websocket.disconnect':
                        return
                    if message.get('text') == 'reset':
                        engine.reset()
                        continue
                    if not message.get('bytes'):
                        continue
                    start = time.perf_counter()
                    try:
                        answer = await asyncio.to_thread(look, engine, message['bytes'])
                    except Exception as error:             # 한 장이 잘못돼도 서버는 계속 돈다
                        engine.reset()
                        answer = {'error': f'{type(error).__name__}: {error}'[:200]}
                    answer['ms'] = round((time.perf_counter() - start) * 1000)
                    await ws.send_text(json.dumps(answer))
            except WebSocketDisconnect:
                return
    return app


def look(engine, jpeg):
    image = cv2.imdecode(np.frombuffer(jpeg, np.uint8), cv2.IMREAD_COLOR)
    if image is None or max(image.shape[:2]) > 2000:
        return {'error': '사진을 열 수 없음'}
    face = engine.read(cv2.cvtColor(image, cv2.COLOR_BGR2RGB))
    return {'face': {key: face.get(key) for key in ('matrix', 'blendshapes', 'points')} if face else None}


def start_engine(args):
    from engine import Engine
    if args.gpu:
        try:
            return Engine(args.precise, 'gpu', threads=args.threads)
        except Exception as error:
            print(f'그래픽 카드로는 켜지 못해서 보통 칩으로 켜요 ({type(error).__name__}: {str(error)[:120]})')
    return Engine(args.precise, threads=args.threads)


def main():
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(errors='replace', line_buffering=True)
    ask = argparse.ArgumentParser(description='병아리 GNM 서버')
    ask.add_argument('--precise', action='store_true', help='정밀 모드 (약 1.9GB 모델)')
    ask.add_argument('--gpu', action='store_true', help='그래픽 카드 써 보기')
    ask.add_argument('--threads', type=int, help='CPU 일꾼 수')
    ask.add_argument('--check', action='store_true', help='예시 얼굴로 확인만 하기')
    ask.add_argument('--port', type=int, default=8000)
    args = ask.parse_args()
    if not all(page.exists() for page in PAGES.values()):
        sys.exit('화면 파일이 없어요. 먼저 npm run build 를 해 주세요.')
    engine = start_engine(args)
    if args.check:
        from engine import check
        sys.exit(0 if check(engine) else 1)
    engine.warm_up()
    import uvicorn
    print(f'준비됐어요. 크롬에서 http://localhost:{args.port} 을 여세요. 끄려면 Ctrl+C 를 누르세요.', flush=True)
    uvicorn.run(make_app(engine, args.port), host='127.0.0.1', port=args.port, log_level='warning', ws_max_size=2_000_000)


if __name__ == '__main__':
    main()
