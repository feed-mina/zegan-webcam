/*
 * 방송 칸: 방 화면(src/room)을 16:9 로 담아 유튜브로 보낸다. 방, 캐릭터, 웹캠은 방 화면의 것을 그대로 쓰고, 여기서는 카메라 구도, 소리, 보내기만 맡는다.
 * 방 화면에서 단추를 누르면 그 자리에서 열리고(enter) 닫힌다(leave). 켜 둔 웹캠과 3D 나가 그대로 이어진다. /live 주소로 열면 처음부터 열려 있다.
 * 그림판만 방송에 나간다. 이 칸의 글자와 단추, 웹캠에 비친 내 얼굴은 나가지 않는다.
 */
import { Color } from 'three';
import { createBroadcastGate } from './broadcast-gate.js';
import { createClock } from './clock.js'; import { createCover } from './cover.js'; import { createSender, QUALITY } from './send.js'; import { PAN, placeFor, SHOTS, swaying } from './shots.js'; import { createSound, LATE } from './sound.js';

/** 연습 녹화 길이(초), 내 방을 켤 때 두 번째로 누를 때까지 기다리는 시간(ms), 이보다 적게 그리면 끊겨 보인다 */
const TRIAL = 10, SURE = 8000, CHOPPY = 15, KEPT = 'zegan-live';
const clock2 = (s) => [s / 3600, s / 60 % 60, s % 60].map((v) => String(Math.floor(v)).padStart(2, '0')).join(':').replace(/^00:/, '');
/** 유튜브 설명란에 넣을 출처. 캐릭터 모델의 이용 조건이 방송 설명란에 적으라고 정해 두었다 */
export const creditFor = (person) => [...(person ? ['3D model: anime-body (Model Data Terms 1.1)', 'https://github.com/aigamedev916/anime-body'] : []), '3D face and body: Google GNM (Apache-2.0)', 'https://github.com/google/gnm'].join('\n');

/** 보내는 프로그램이 알려 준 상태를 사람 말 한두 줄로 */
export function describe(i, fps = 0, t = 0, { light = false, hidden = false } = {}) {
  const live = i.mode === 'live', tip = light ? '다른 프로그램을 닫아 보세요.' : '화질을 "가볍게"로 바꿔 보세요.', slow = fps > 0 && fps < CHOPPY ? ' 화면이 끊겨 보일 수 있어요. ' + tip : '';
  if (i.state === 'starting') return live ? '유튜브에 연결하는 중이에요' : '연습 녹화를 준비하는 중이에요';
  if (i.state === 'on') return live ? `방송 중 ${clock2((t - i.since) / 1000)}${fps ? ` · 1초에 ${Math.round(fps)}장씩 보내요` : ''}.${hidden ? ' 지금은 가린 화면이 나가고 소리도 꺼져 있어요.' : ''}${i.behind > 3000 ? ` 인터넷이 느려서 ${Math.round(i.behind / 1000)}초 밀려 있어요.` : ''}${slow}` : `연습 녹화 중이에요. ${Math.max(0, Math.ceil(TRIAL - i.seconds))}초 남았어요`;
  if (i.state === 'ending') return '마지막 장면을 보내고 있어요';
  if (i.state === 'done') { const rate = i.seconds ? i.frames / i.seconds : 0; return live ? '방송을 끝냈어요. 유튜브 스튜디오에서도 방송이 끝났는지 봐 주세요' : `연습 영상이 나왔어요. 1초에 ${Math.round(rate)}장이에요.${rate && rate < CHOPPY ? ' 끊겨 보이면 ' + tip : ''}`; }
  return i.text || '아직 아무 데도 보내지 않아요';
}

export function createLive({ $, press, renderer, still = false }) {
  const view = renderer.domElement, clock = createClock(), cover = createCover(), sound = createSound(); let shot = 'bust', quality = 'plain', drift = !still, hidden = false, kind = 'home', page = {}, marks = [], rate = 0, retake = () => {}, person = () => false, close = () => {}, asked = '', askedAt = 0, agreed = false, ready = null, fps = 0, open = false, spots = [], title = '', dressed = new Map(), magicState = () => null;
  const keep = () => { try { localStorage.setItem(KEPT, JSON.stringify({ shot, quality, drift, late: sound.late })); } catch { /* 기억하지 못해도 된다 */ } };
  try { const v = JSON.parse(localStorage.getItem(KEPT)) || {}; if (v.shot in SHOTS) shot = v.shot; if (v.quality in QUALITY) quality = v.quality; if (typeof v.drift === 'boolean') drift = v.drift; sound.late = v.late >= 0 && v.late <= 0.5 ? v.late : LATE; } catch { /* 처음 값으로 시작한다 */ }
  const server = () => ready?.where === 'server', sender = createSender({ canvas: view, sound, tell, rest: clock.rest, far: server });
  const gate=createBroadcastGate(), keyForGate=()=>JSON.stringify({kind,shot,quality,drift,mic:sound.on,late:sound.late,hidden,magic:magicState()});
  function renderGate(){ const panel=$('live_wizard_preflight'), review=$('live_reviewed'), privacy=$('live_private'); panel.hidden=kind!=='seat'; const g=gate.check(keyForGate());review.checked=g.reviewed;privacy.checked=g.privacy;review.disabled=!g.valid||sender.on;privacy.disabled=sender.on;
    $('live_preflight_status').textContent=g.ready?'점검 통과 · 방송 시작 가능':g.valid?'녹화 '+g.seconds.toFixed(1)+'초 / '+g.rate.toFixed(1)+'fps · 직접 영상과 공개 범위를 확인하세요.':'현재 설정으로 연습 녹화(8초 이상, 15fps 이상)를 먼저 완료하세요.';
  }
  function resetGate(){gate.reset();renderGate();}
  $('live_reviewed').onchange=e=>{gate.review(e.target.checked);renderGate();};
  $('live_private').onchange=e=>{gate.confirmPrivacy(e.target.checked);renderGate();};

  /* ---------- 상태 보여 주기 ---------- */
  function tell(i) {
    const t = performance.now(); if (i.state === 'on') { marks.push({ f: i.frames, t }); while (marks.length > 12) marks.shift(); const a = marks[0], s = (t - a.t) / 1000; rate = s > 2 ? (i.frames - a.f) / s : 0; } else { marks = []; rate = 0; }
    const busy = sender.on, live = busy && i.mode === 'live', bad = i.state === 'failed'; document.body.classList.toggle('onair', live && i.state === 'on'); $('live_state').textContent = describe(i, rate, t, { light: quality === 'light', hidden }); $('live_state').dataset.state = bad ? 'bad' : i.state;
    $('live_go').textContent = live ? '방송 끝내기' : '방송 시작'; press('live_go', live); $('live_go').disabled = busy && (!live || i.state === 'ending'); $('live_try').disabled = busy; $('live_quality').disabled = busy; $('live_key').disabled = busy; $('live_close').disabled = busy;
    if (i.state === 'on' && i.mode === 'practice' && i.seconds >= TRIAL) sender.stop();
    if (i.mode==='practice' && i.state==='done' && kind==='seat') { gate.finish(i,keyForGate());renderGate(); } else if(i.mode==='practice' && i.state==='failed')resetGate();
    if (i.state === 'done') { ready && (ready.hasKey ||= i.mode === 'live' && !server()); if (i.mode === 'practice') { const v = $('live_result'); v.src = '/live/practice.mp4?' + Date.now(); v.hidden = false; v.scrollIntoView({ block: 'nearest' }); } else if (!server()) { $('live_key').value = ''; $('live_key').placeholder = '조금 전에 쓴 키를 다시 써요'; } }
    renderGate(); if (live !== !!awake) stayAwake(live);
  }
  let awake = null;
  /** 방송하는 동안 모니터가 꺼지거나 컴퓨터가 잠들지 않게 한다 */
  async function stayAwake(on) { if (!on) { const a = awake; awake = null; a?.release?.().catch?.(() => {}); return; } awake = {}; try { awake = await navigator.wakeLock.request('screen'); } catch { /* 못 해도 방송은 된다 */ } }
  document.addEventListener('visibilitychange', () => { if (awake && document.visibilityState === 'visible') stayAwake(true); });
  // 실수로 창을 닫으면 한 번 묻고, 정말 닫으면 유튜브에도 바로 끝났다고 알린다
  addEventListener('beforeunload', (e) => { if (sender.on) e.preventDefault(); }); addEventListener('pagehide', () => { if (sender.on) navigator.sendBeacon?.('/live/stop?page=' + sender.page); });

  /* ---------- 칸 잇기 ---------- */
  for (const id in SHOTS) { const b = document.createElement('button'); b.type = 'button'; b.id = 'live_shot_' + id; b.textContent = SHOTS[id]; b.onclick = () => { shot = id; resetGate(); mark(); keep(); retake(); }; $('live_shots').append(b); }
  for (const id in QUALITY) { const q = QUALITY[id]; $('live_quality').append(new Option(`${q.name} (${q.h}p)`, id, false, id === quality)); }
  const mark = () => { for (const id in SHOTS) press('live_shot_' + id, id === shot); }; mark();
  $('live_quality').onchange = (e) => { quality = e.target.value; resetGate(); keep(); start(); fit(); }; $('live_drift').checked = drift; $('live_drift').onchange = (e) => { drift = e.target.checked; resetGate(); keep(); };
  $('live_late').value = Math.round(sound.late * 1000); $('live_late').oninput = (e) => { sound.late = Number(e.target.value) / 1000; resetGate(); keep(); };
  async function setMic(on) {
    resetGate(); $('live_mic').disabled = true; try { await sound.setMic(on); $('live_sound').textContent = on ? '말해 보세요. 막대가 움직이면 방송에 목소리가 나가요' : '지금은 방송에 소리가 나가지 않아요'; } catch { $('live_sound').textContent = '마이크를 켜지 못했어요. 주소창 왼쪽 아이콘에서 마이크를 허용해 주세요'; }
    resetGate(); $('live_mic').disabled = false; press('live_mic', sound.on); $('live_mic').textContent = sound.on ? '마이크 끄기' : '마이크 켜기'; $('live_late_row').hidden = !sound.on;
  }
  $('live_mic').onclick = () => setMic(!sound.on);
  function setCover(on) { if(hidden!==on)resetGate(); hidden = on; sound.hush(on); press('live_cover', on); $('live_cover').textContent = on ? '다시 보여 주기' : '잠깐 가리기'; if (sender.on) tell(sender.info); }
  $('live_cover').onclick = () => setCover(!hidden); $('live_close').onclick = () => { if (!sender.on) close(); };
  $('live_try').onclick = () => { if(kind==='seat'&&hidden){$('live_state').textContent='가리기를 해제한 뒤 연습 녹화하세요.';return;} if(kind==='seat'){gate.begin(keyForGate());renderGate();} $('live_result').hidden = true; $('live_result').removeAttribute('src'); sender.go('practice', { look: QUALITY[quality] }); };
  $('live_go').onclick = () => { if (sender.on) { sender.stop(); return; } if(kind==='seat'&&!gate.check(keyForGate()).ready){$('live_state').textContent='마법사 방송 준비 체크를 먼저 완료하세요.';renderGate();return;} const key = $('live_key').value.trim(); if (!key && !ready?.hasKey) { $('live_state').textContent = '유튜브 스튜디오에서 스트림 키를 복사해 붙여 넣어 주세요'; $('live_key').focus(); return; }
    if (kind === 'scan' && !agreed && !sure('go', (why) => { $('live_state').textContent = why; })) return; sender.go('live', { key, look: QUALITY[quality] });
  };
  $('live_full').onclick = () => view.requestFullscreen?.().catch(() => {});
  $('live_credit').onclick = async () => { const text = creditFor(person()); try { await navigator.clipboard.writeText(text); $('live_credit').textContent = '복사했어요'; } catch { prompt('아래 글을 복사해 주세요', text); } setTimeout(() => { $('live_credit').textContent = '설명란 글 복사'; }, 1500); };
  /** 보내는 프로그램과 ffmpeg 가 있는지 본다. 없으면 무엇을 해야 하는지 알려 준다 */
  async function look() {
    try { const r = await fetch('/live/status'); ready = r.ok ? await r.json() : null; } catch { ready = null; } if (!open) return;
    const need = $('live_need'), line = (text, cmd) => { const c = document.createElement('code'); c.textContent = cmd; need.replaceChildren(text, c); }; need.hidden = !!ready?.ready;
    if (!ready) need.textContent = '보내는 프로그램을 찾지 못했어요. 새로고침해 보고, 내 컴퓨터에서 켰다면 터미널에서 npm run live 로 켠 주소로 열어 주세요.'; else if (!ready.ready) { if (server()) line('서버에 영상 보내는 도구가 아직 없어요. 서버에서 새로 받아 다시 켜 주세요: ', 'git pull && docker compose up -d --build'); else line('영상 보내는 도구(ffmpeg)가 아직 없어요. 터미널에서 이 줄을 한 번 실행해 주세요: ', ready.install); }
    $('live_keep').textContent = server() ? '키는 비밀번호와 같아요. 방송하는 동안만 내 서버가 기억하고, 끝나면 바로 잊어요.' : '키는 비밀번호와 같아서 저장하지 않아요.';
    $('live_go').disabled = $('live_try').disabled = sender.on || !ready?.ready; if (ready && !ready.ready) setTimeout(look, 4000);
  }
  setInterval(() => { if (open) $('live_level').value = sound.level(); }, 100);
  /** 진짜 내 방은 두 번 눌러야 나간다. 집 안 모습이 방송에 나가기 때문이다. what: room 은 내 방 켜기, go 는 내 방이 켜진 채로 방송 시작 */
  function sure(what, tellWhy) {
    const t = performance.now(); if (asked === what && t - askedAt < SURE) { asked = ''; return agreed = true; } asked = what; askedAt = t;
    tellWhy(what === 'go' ? '"내 방"이 켜져 있어서 진짜 방 모습이 방송에 나가요. 괜찮으면 "방송 시작"을 한 번 더 눌러 주세요' : '내 방을 켜면 진짜 방 모습이 방송에 나가요. 괜찮으면 "내 방"을 한 번 더 눌러 주세요'); return false;
  }

  /* ---------- 그리기 ---------- */
  /*
   * 그래픽 장치가 아직 못 그린 장이 둘이면 이번 차례는 건너뛴다. 그냥 밀어 넣으면 숫자로는 1초에 24장이지만 그리기 명령이 수십 장씩 쌓여서,
   * 방송이 몇 초씩 늦어지고 창이 가려지는 순간 그만큼 멈춘다 (2027-01-01 에 재 보니 6.9초). 제때 그리는 컴퓨터에서는 건너뛸 일이 없다.
   */
  const gl = renderer.getContext(), ahead = []; let beat = null, skipped = 0;
  function roomy() {
    while (ahead.length && (gl.isContextLost() || gl.getSyncParameter(ahead[0], gl.SYNC_STATUS) === gl.SIGNALED)) gl.deleteSync(ahead.shift());
    if (ahead.length < 2) { skipped = 0; return true; } return ++skipped > fps * 3;      // 대답이 영영 안 오면 그냥 그린다
  }
  function ordered() { const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (sync) { ahead.push(sync); gl.flush(); } }
  const start = () => { fps = QUALITY[quality].fps; if (beat) clock.start(fps, (t) => { if (roomy()) beat(t); }); };
  /** 그림판은 늘 방송 크기로 그리고, 화면에는 빈자리에 맞춰 줄여 보여 준다. 창 크기만 바뀌면 그림판은 건드리지 않아서 방송에 티가 나지 않는다 */
  function fit() {
    // 좁은 창에서는 칸을 그림 아래로 내린다
    const q = QUALITY[quality], narrow = innerWidth < 900, low = document.querySelector('footer').offsetHeight + 24, room = { w: innerWidth - (narrow ? 16 : 372) - 16, h: narrow ? innerHeight * 0.5 : innerHeight - low - 16 }, k = Math.max(0.1, Math.min(room.w / q.w, room.h / q.h)); document.body.style.paddingTop = narrow ? q.h * k + 28 + 'px' : '';
    if (view.width !== q.w || view.height !== q.h) { renderer.setPixelRatio(1); renderer.setSize(q.w, q.h, false); } Object.assign(view.style, { width: q.w * k + 'px', height: q.h * k + 'px', left: 16 + Math.max(0, (room.w - q.w * k) / 2) + 'px', top: '16px' }); return q.w / q.h;
  }
  new ResizeObserver(() => { if (open) fit(); }).observe(document.querySelector('footer'));      // 테마에 따라 아래 단추 줄이 늘었다 줄었다 한다
  return {
    sender, sound, clock, resetPreflight:resetGate, get shot() { return shot; }, get hidden() { return hidden; },
    /** 웹캠 읽기에 넘기는 것: 가려져도 멈추지 않는 시계, 그리기를 막지 않게 따로 돌리기 */
    camera: { frames: clock.frames, apart: true },
    /** 구도를 바꾸면 부를 것, 캐릭터가 있는지 묻는 것, 닫기를 눌렀을 때 할 것 */
    connect(o) { ({ retake, person, close } = o); magicState=o.magicState||(()=>null); },
    /** 방송 칸을 연다. 웹캠 단추와 내 얼굴을 칸 안으로 옮긴다 */
    enter() {
      if (open) return; open = true; resetGate(); agreed = false; title = document.title; document.title = '3D 캐릭터로 방송하기'; document.body.classList.add('live'); $('livePanel').hidden = false;
      spots = ['cam', 'center', 'webcam', 'tags', 'pair'].map((id) => [$(id), $(id).parentNode, $(id).nextSibling]); $('live_cam').append($('cam'), $('center')); $('live_eye').prepend($('webcam'), $('tags')); $('live_eye').after($('pair')); $('webcam').play?.()?.catch?.(() => {}); look();
    },
    /** 방송 칸을 닫고 방 화면으로 되돌린다. 보내는 중에는 부르지 않는다 */
    leave() {
      if (!open || sender.on) return; resetGate(); open = false; beat = null; clock.stop(); setCover(false); if (sound.on) setMic(false); for (const [n, home, next] of spots.reverse()) home.insertBefore(n, next); $('webcam').play?.()?.catch?.(() => {});
      for (const [scene, was] of dressed) scene.background = was; dressed.clear(); Object.assign(view.style, { width: '', height: '', left: '', top: '' }); document.body.style.paddingTop = ''; document.body.classList.remove('live', 'onair'); $('livePanel').hidden = true; document.title = title;
    },
    fit, place: (k, more) => placeFor(k, shot, more),
    /** 테마가 바뀌었을 때: 방 밖으로 보이는 빈자리를 테마 색으로 채운다. 비워 두면 방송에서는 까맣게 나온다 */
    dress(k, scene, look) { kind = k; resetGate(); page = look; if (k === 'seat') return; if (!dressed.has(scene)) dressed.set(scene, scene.background); scene.background = new Color(look.bg); },
    /** 사람이 끌어서 돌리거나 다가갈 수 있는 만큼. turn: 서재에서 고개를 돌릴 수 있는 폭. 천천히 움직이는 몫을 남겨 둔다 */
    reach: (turn) => (turn ? { minAzimuthAngle: PAN.bust - turn.right, maxAzimuthAngle: turn.left - PAN.bust } : { minDistance: 0.6, maxDistance: 8 }),
    sure: (tellWhy) => sure('room', tellWhy),
    /** f(시각)을 방송 빠르기로 부른다 */
    run(f) { beat = f; start(); }, get beat() { return beat; },
    /** 한 장을 그려 방송에 넘긴다 */
    show(draw, camera, target, t) { if (hidden) cover.draw(renderer, t, page); else if (drift) swaying(camera, target, t, kind, shot, draw); else draw(); sender.frame(); ordered(); },
    lines: () => [`방송: ${server() ? '내 서버' : '내 컴퓨터'}에서 보냄, ${sender.info.mode || '아직'} ${sender.info.state}, ${QUALITY[quality].name}, 1초에 ${fps}번 그리려고 함, 보낸 것 1초에 ${rate.toFixed(1)}장 ${sender.info.kbps}kbit, 끊김 ${sender.info.breaks}번${sender.info.text ? ', ' + sender.info.text : ''}`],
  };
}
