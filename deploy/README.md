# 방 화면을 내 서버(도커)에 올리기

핸드폰에서 방 화면을 열려면 https 주소가 필요해요. 여기 있는 파일은 `room.html` 하나를 내주는 작은 웹 서버(Caddy)를 도커로 띄워요. 이미 돌고 있는 다른 서비스는 건드리지 않아요.

올라가는 것은 `room.html` 뿐이에요. 만화 캐릭터 파일과 스캔한 내 방은 올라가지 않아요. 카메라 영상은 핸드폰 안에서만 읽고 서버로 오지 않아요.

> 이 묶음은 진짜 서버에서 아직 돌려 보지 못했어요. 처음 할 때는 한 단계씩 확인하면서 해 주세요.

## 0. 먼저 알아볼 것 하나

서버에서 아래를 쳐서, 80 번과 443 번을 이미 쓰는 상자가 있는지 봐요.

```
docker ps --format "{{.Names}}  {{.Ports}}"
```

- 어느 줄에도 `:80->` 이나 `:443->` 이 없으면 **가** 로 가요.
- 있으면 **나** 로 가요. 그 상자가 지금 https 를 맡고 있는 프로그램이에요.
- 번호가 하나도 안 보이는데 이름에 `traefik` 이 들어간 상자가 있으면 **다** 로 가요. Traefik 이 서버의 80, 443 번을 직접 쓰고 있는 것이에요.

## 1. 주소 연결하기 (가, 나 공통)

도메인 관리 화면에서 하위 주소(예: `room`)의 A 레코드를 서버의 IP 로 연결해요. 퍼지는 데 몇 분에서 길게는 몇 시간 걸려요.

## 2. 파일 받기 (가, 나 공통)

```
git clone https://github.com/feed-mina/zegan-webcam.git
cd zegan-webcam/deploy
cp .env.example .env
```

`.env` 를 열어 `SITE_ADDRESS` 를 1번에서 연결한 내 주소로 바꿔요.

## 3-가. 80, 443 번이 비어 있을 때

```
docker compose up -d
docker compose logs -f room
```

기록에 인증서를 받았다는 줄(certificate obtained)이 보이면 끝이에요. 핸드폰으로 `https://내주소` 를 열어요.

## 3-나. 이미 다른 프로그램이 80, 443 번을 쓸 때

```
docker compose -f docker-compose.behind-proxy.yml up -d
curl -I http://127.0.0.1:8090
```

`200 OK` 가 나오면 방 화면은 서버 안쪽 8090 번에서 돌고 있어요. 이제 **이미 있는 프로그램**에 "내 주소로 온 요청을 `127.0.0.1:8090` 으로 넘겨라"는 규칙 하나만 더해요. 기존 규칙은 그대로 두어요.

- nginx 라면 새 `server` 블록 하나: `server_name 내주소;` 와 `location / { proxy_pass http://127.0.0.1:8090; }`, 그리고 그 주소의 인증서.
- 그 프로그램이 도커 상자 안에 있다면 `127.0.0.1` 이 그 상자 자신을 가리켜요. 이때는 같은 도커 네트워크에 붙여 `room:80` 으로 넘기거나, 서버의 주소(`host.docker.internal` 또는 `172.17.0.1`)를 써요.

어떤 프로그램인지 알려 주시면 그 프로그램에 맞는 규칙을 적어 드려요.

## 3-다. Traefik 이 이미 돌고 있을 때

Traefik 은 상자에 달린 꼬리표를 읽어 길을 만들어요. 들머리 이름과 인증서 이름이 서버의 설정과 같아야 해서, 이미 잘 돌고 있는 서비스의 꼬리표에서 옮겨 와요. 아래에서 `이미_도는_상자` 는 https 로 열리는 내 서비스의 상자 이름이에요.

```
docker inspect 이미_도는_상자 --format '{{range $k,$v := .Config.Labels}}{{println $k "=" $v}}{{end}}' | grep -i "^traefik" | grep -iv "auth\|users\|pass"
```

나온 줄에서 `entrypoints=` 뒤의 이름과 `certresolver=` 뒤의 이름을 `.env` 의 `TRAEFIK_ENTRYPOINT`, `TRAEFIK_CERTRESOLVER` 에 적어요. 그다음:

```
docker compose -f docker-compose.traefik.yml up -d
```

1~2분 뒤 핸드폰으로 `https://내주소` 를 열어요. 안 열리면 `docker logs Traefik상자이름 --tail 50` 에서 내 주소가 나오는 줄을 봐요.

## 새 판으로 바꾸기

파일을 받은 뒤 상자를 새로 띄워야 해요. 다시 시작(restart)만 하면 상자가 예전 파일을 계속 봐요.

```
cd zegan-webcam && git pull
cd deploy && docker compose up -d --force-recreate      # 처음 켤 때 쓴 -p, -f 를 그대로 붙여요 (예: -p zegan-room -f docker-compose.traefik.yml)
```

## 내리기

```
docker compose down      # 나 방식이면 -f docker-compose.behind-proxy.yml 을 붙여요
```

## 알아 둘 것

- 주소를 아는 사람은 누구나 열 수 있어요. 3D 나는 각자의 핸드폰 안에서만 만들어져서 남에게 보이지 않아요.
- 3D 나는 처음에 모델을 50MB쯤 받아요(구글의 공개 저장소에서). 와이파이에서 여는 것이 좋아요.
- 스캔한 내 방처럼 집 안이 보이는 것은 이 묶음으로 올리지 마세요. 그런 것은 비밀번호 잠금이 있는 방식으로 따로 올려야 해요.
