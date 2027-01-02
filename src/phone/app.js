/* 화면: 핸드폰으로 방을 한 바퀴 찍어 점을 모으고, 서버로 보내 3D 방으로 다듬게 한다. 서버로는 점만 보낸다. 영상 저장을 켰을 때만 영상을 내 Cloudinary 로 바로 올린다. */
import { handOver, isPhone, showDesk, toChrome } from './desk.js'; import { able, shoot } from './eye.js'; import { ENOUGH } from './floor.js'; import { createFilm } from './film.js'; import { guide } from './round.js'; import { sendFile } from './send.js'; import { findThings, NAMES, note } from './spot.js';
const $ = (id) => document.getElementById(id), LEAST = 20000;
let shot = null, last = {}, file = null, sending = false, film = null, clips = null, pushing = false, places = [];
const store = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v); } catch { return null; } };
const say = (text, bad) => { $('say').textContent = text; $('say').classList.toggle('bad', !!bad); };
const steps = (name) => { for (const id of ['ready', 'check', 'wait', 'done']) $(id).hidden = id !== name; };
/** 찍기 단추 바로 위에 알린다. 핸드폰에서는 아래쪽 글(#say)이 화면 밖에 있을 때가 많다 */
const warn = (text) => { $('no').textContent = text; $('no').hidden = false; };
/** 크롬이 아닌 안드로이드 브라우저면 이 화면을 크롬으로 여는 단추를 보인다. 보였으면 true */
const offer = () => { const link = toChrome(navigator, location.href); $('chrome').hidden = !link; if (link) $('chrome').href = link; return !!link; };

$('start').onclick = async () => {
  $('start').disabled = true; say(''); $('no').hidden = $('chrome').hidden = true;
  try { shown = {}; shownAt = 0; $('left').hidden = $('right').hidden = true; $('tip').hidden = false; $('tip').textContent = '시작하는 중이에요…'; $('num').textContent = ''; $('stop').style.setProperty('--done', '0%'); $('live').hidden = false; film = $('film').checked && !$('filmrow').hidden ? createFilm() : null; clips = null; $('clip').hidden = true; shot = await shoot({ overlay: $('live'), tell, ended, film }); }
  catch (error) { $('live').hidden = true; last.wrong = String(error?.message || error); warn(error?.name === 'NotAllowedError' ? '카메라와 AR 허용이 필요해요. 다시 누르고 허용을 골라 주세요.' : offer() ? '이 브라우저에서는 찍기를 시작하지 못했어요. 크롬으로 열어 주세요.' : 'AR 촬영을 시작하지 못했어요. 맨 아래 "상태 복사"를 눌러 알려 주세요.'); }
  $('start').disabled = false;
};
$('stop').onclick = () => shot?.stop();
let shownAt = 0, shown = {};
/** 찍는 동안에는 둥근 단추와 얼마나 찍었는지만 보인다. 글과 화살표는 덜 찍힌 쪽이나 문제가 있을 때만 나온다. 글이 깜박이지 않게 한 번 바꾸면 0.8초는 둔다 */
function tell(s) {
  last = { ...last, ...s, usage: shot?.usage, format: shot?.format }; const g = guide(s), now = performance.now();
  if (g.percent !== shown.percent) { shown.percent = g.percent; $('num').textContent = `${g.percent}% 찍었어요`; $('stop').style.setProperty('--done', g.percent + '%'); }
  if ((g.tip === shown.tip && g.way === shown.way) || now - shownAt < 800) return; shownAt = now; shown.tip = g.tip; shown.way = g.way;
  $('tip').textContent = g.tip; $('tip').hidden = !g.tip; $('left').hidden = g.way !== -1; $('right').hidden = g.way !== 1;
}
async function ended({ cloud, colored, floor, ground, album }) {
  $('live').hidden = true; steps('wait'); $('work').textContent = '모은 점을 정리하는 중이에요…'; await new Promise((ok) => setTimeout(ok, 60)); const made = cloud.ply(2); last.kept = made.points; last.flip = cloud.flip;
  if (film) { const now = new Date(), two = (n) => String(n).padStart(2, '0'), when = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`, place = $('place').value; const files = await film.finish({ flip: cloud.flip, place: places.find((p) => p.id === place)?.name, when }).catch((e) => { last.filmWrong = String(e?.message || e); return []; }); last.filmWrong ||= film.wrong; clips = files.length ? { files, place, when, sent: 0, done: 0 } : null; }
  if (made.points < LEAST) { file = null; steps('ready'); return warn(`점이 ${made.points.toLocaleString()}개뿐이라 방을 만들기에 모자라요. 벽, 바닥, 가구를 1~2분 더 천천히 찍어 주세요.`); }
  $('work').textContent = '침대나 의자 같은 물건을 알아보는 중이에요…'; last.looked = album.shots.length; const things = await findThings(album, cloud.flip).catch((e) => { last.thingsWrong = String(e?.message || e); return []; }); last.things = things.map((t) => t.kind).join(); album.shots.length = 0; if (things.length) made.file = note(made.file, things);
  file = { body: new Blob([made.file]), kind: 'ply', floor }; last.floor = floor; last.ground = +ground.toFixed(1); $('low').hidden = ground >= ENOUGH; steps('check'); $('sum').textContent = `점 ${made.points.toLocaleString()}개를 모았어요 (${(made.file.length / 1e6).toFixed(1)}MB).${colored ? '' : ' 카메라 색을 받지 못해 회색 방이 돼요.'}${things.length ? ` 알아본 물건: ${[...new Set(things.map((t) => NAMES[t.kind]))].join(', ')}.` : ''}${clips ? ` 영상은 ${mb(size(clips))}MB예요.` : film ? ' 영상은 만들지 못했어요. "상태 복사"를 눌러 알려 주세요.' : ''}`; say('');
}
$('again').onclick = () => { file = null; steps('ready'); say(''); };
$('pick').onchange = () => { const f = $('pick').files[0]; if (!f) return; file = { body: f, kind: f.name.split('.').pop().toLowerCase() }; send(); };
$('send').onclick = () => { send(); if (clips && !clips.ok) push(); };

/* ---------- 영상: 서버가 서명해 준 값으로 Cloudinary 에 바로 올린다 ---------- */
const size = (c) => c.files.reduce((n, f) => n + f.body.size, 0), mb = (n) => Math.max(1, Math.round(n / 1e6));
async function push() {
  const c = clips; if (!c || pushing) return; pushing = true; $('clip').hidden = false; $('clipagain').hidden = $('clipsave').hidden = true; $('clipbar').hidden = false; const all = size(c), show = (n) => { $('clipbar').value = n / all; $('cliptext').textContent = `영상을 올리는 중이에요… ${mb(n)} / ${mb(all)}MB. 끝날 때까지 이 화면을 켜 두세요.`; }; show(c.sent);
  const ask = async (name) => { const r = await fetch('/scan/film', { method: 'POST', body: JSON.stringify({ place: c.place, when: c.when, name }) }); if (!r.ok) throw new Error(await r.text()); return r.json(); };
  try { for (; c.done < c.files.length; c.done++) { const f = c.files[c.done]; await sendFile(f, ask, (n) => show(c.sent + n)); c.sent += f.body.size; } c.ok = true; $('cliptext').textContent = `영상을 내 Cloudinary에 저장했어요 (${mb(all)}MB, ${c.when}).`; $('clipbar').hidden = true; }
  catch (error) { last.filmWrong = String(error?.message || error); $('cliptext').textContent = `영상을 올리지 못했어요: ${last.filmWrong}. 화면을 닫으면 영상이 사라져요.`; $('clipagain').hidden = $('clipsave').hidden = false; } pushing = false;
}
$('clipagain').onclick = push;
$('clipsave').onclick = async () => { for (const f of clips?.files || []) { const a = document.createElement('a'); a.href = URL.createObjectURL(f.body); a.download = `${clips.when}-${f.file}`; a.click(); await new Promise((ok) => setTimeout(ok, 800)); URL.revokeObjectURL(a.href); } };
addEventListener('beforeunload', (e) => { if (pushing) e.preventDefault(); });

/** 서버가 일을 마칠 때까지 기다렸다가 결과를 보여 준다. 안 됐으면 까닭을 던진다 */
async function follow(doing, undo = null) {
  for (const began = Date.now(); ;) {
    await new Promise((ok) => setTimeout(ok, 1500)); const s = await fetch('/scan/status').then((x) => x.json()).catch(() => ({ state: 'working' }));
    if (s.state === 'failed') throw new Error(s.text); if (s.state === 'idle') throw new Error('서버가 다시 켜졌어요. 한 번 더 해 주세요.'); if (s.state !== 'done') { $('work').textContent = `${doing} ${Math.round((Date.now() - began) / 1000)}초`; continue; }
    store('room-theme', 'myroom'); show(s.text, undo); await shelf(); return;
  }
}
function show(text, undo) { $('result').textContent = text; $('image').src = '/scan/room.png?' + Date.now(); steps('done'); $('undo').hidden = !undo; $('undo').onclick = async () => { const r = await fetch('/scan/rooms/' + undo, { method: 'POST' }).catch(() => null); if (!r?.ok) return say('되돌리지 못했어요. 아래 목록에서 전에 쓰던 방을 골라 주세요.', true); say('합치기 전 방으로 되돌렸어요. 합친 방은 아래 목록에 남아 있어요.'); show('합치기 전 방이에요.', null); shelf(); }; }
/** 지금 쓰는 방과 지난 방을 합친다. 안 되면 아무것도 바뀌지 않는다 */
async function join(now, past) {
  if (sending) return; sending = true; say(''); steps('wait'); $('work').textContent = '두 방을 맞추는 중이에요…'; scrollTo(0, 0);
  try { const r = await fetch('/scan/merge', { method: 'POST', body: JSON.stringify({ id: past.id }) }); if (!r.ok) throw new Error(await r.text()); await follow('두 방을 맞추는 중이에요…', now.at); }
  catch (error) { last.wrong = String(error?.message || error); show('합치지 않은 방이에요.', null); say(last.wrong, true); await shelf(); } sending = false;
}

async function send() {
  if (!file || sending) return; sending = true; steps('wait'); say(''); $('work').textContent = '보내는 중이에요…'; const tall = parseFloat($('tall').value), q = new URLSearchParams({ kind: file.kind, place: $('place').value }); if (tall >= 1.8 && tall <= 5) q.set('ceiling', tall); if ($('pick').files[0] !== file.body) { q.set('up', 'y'); if (Number.isFinite(file.floor)) q.set('floor', file.floor.toFixed(3)); }
  try {
    const r = await fetch('/scan/upload?' + q, { method: 'POST', body: file.body, headers: { 'Content-Type': 'application/octet-stream' } }); if (!r.ok) throw new Error(await r.text());
    await follow('방을 다듬는 중이에요…');
  } catch (error) { last.wrong = String(error?.message || error); steps(file.kind === 'ply' && $('pick').files[0] !== file.body ? 'check' : 'ready'); say(last.wrong || '보내지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.', true); }
  $('pick').value = ''; sending = false;
}
/** 지난 방 목록. 마음에 드는 방을 골라 다시 쓸 수 있다 */
async function shelf(pick) {
  const got = await fetch('/scan/rooms').then((r) => (r.ok ? r.json() : null)).catch(() => null); if (!got) return; const { hold, rooms } = got; ({ places } = got); $('shelf').hidden = false; $('hold').textContent = `공간마다 쓰는 방 말고 ${hold}개까지 보관해요. 넘으면 가장 오래된 방부터 지워져요.`;
  const keep = pick || $('place').value || store('phone-place'); $('place').replaceChildren(...places.map((p) => new Option(p.name, p.id))); if (places.some((p) => p.id === keep)) $('place').value = keep;
  $('filmrow').hidden = !got.film; if (got.film) { $('film').checked = store('phone-film') !== ''; $('promise').textContent = '내 서버로는 모은 점(자리와 색)만 가고, 다듬고 나면 처음 보낸 파일은 지워요. 영상 저장을 켜면 영상, 카메라 자리, 거리 그림이 내 Cloudinary에 비공개로 저장돼요. 방을 지워도 영상은 남으니 Cloudinary 화면에서 따로 지워 주세요.'; }
  const change = async (at, method, body, done) => { const a = await fetch(at, { method, body: body && JSON.stringify(body) }).catch(() => null); say(a?.ok ? done : (await a?.text()) || '인터넷을 확인하고 다시 눌러 주세요.', !a?.ok); return a?.ok ? a : null; };
  const button = (label, kind, go) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.className = kind; b.onclick = go; return b; };
  $('newplace').onclick = async () => { const name = prompt('새 공간 이름을 적어 주세요 (예: 원룸, 본가, 회사)'); if (!name) return; const a = await change('/scan/places', 'POST', { name }, '공간을 만들었어요.'); if (a) shelf((await a.json()).id); };
  const head = (p) => {
    const h = document.createElement('h3'), name = document.createElement('span'), mine = rooms.filter((r) => r.place === p.id).length; name.textContent = p.name; h.append(name, button('이름 바꾸기', '', async () => { const t = prompt('새 이름', p.name); if (t && await change('/scan/places/' + p.id, 'POST', { name: t }, '이름을 바꿨어요.')) shelf(); }));
    if (places.length > 1) h.append(button('공간 지우기', 'del', async () => { if (confirm(`"${p.name}"과 그 안의 방 ${mine}개를 지울까요? 되돌릴 수 없어요.`) && await change('/scan/places/' + p.id, 'DELETE', null, '지웠어요.')) shelf(); })); const none = document.createElement('p'); none.className = 'small'; none.textContent = '아직 찍은 방이 없어요.'; return mine ? [h] : [h, none];
  };
  const cur = rooms.find((r) => r.current), fit = (r) => cur && !r.current && r.place === cur.place && !r.sources.some((s) => cur.sources.includes(s)), mate = rooms.find(fit); $('join').hidden = $('joinnote').hidden = !mate; $('join').onclick = () => join(cur, mate);
  const row = (r) => {
    const box = document.createElement('div'), img = new Image(), text = document.createElement('div'), name = document.createElement('b'), when = new Date(r.at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }); box.className = 'past'; img.src = r.current ? '/scan/room.png?' + r.at : `/scan/rooms/${r.id}.png`; img.alt = when + '에 찍은 방'; name.textContent = when + (r.current ? ' (쓰는 중)' : '') + (r.sources.length > 1 ? `, ${r.sources.length}번 찍어 합침` : '');
    text.append(name, r.size ? `${r.size.w.toFixed(1)} x ${r.size.d.toFixed(1)}m, 높이 ${r.size.h.toFixed(1)}m` : ''); box.append(img, text); if (r.current) return box; text.append(document.createElement('br'));
    text.append(button('이 방 쓰기', '', async () => { await change('/scan/rooms/' + r.id, 'POST', null, '이 방으로 바꿨어요.'); shelf(); }), ...(fit(r) ? [button('쓰는 방과 합치기', '', () => join(cur, r))] : []), button('지우기', 'del', async () => { if (!confirm(`${when}에 찍은 방을 지울까요? 되돌릴 수 없어요.`)) return; await change('/scan/rooms/' + r.id, 'DELETE', null, '지웠어요.'); shelf(); }));
    return box;
  };
  $('rooms').replaceChildren(...places.flatMap((p) => [...head(p), ...rooms.filter((r) => r.place === p.id).map(row)]));
}
$('place').onchange = () => store('phone-place', $('place').value); $('film').onchange = () => store('phone-film', $('film').checked ? '1' : ''); shelf();
$('copy').onclick = async () => { const text = JSON.stringify({ page: 'phone', agent: navigator.userAgent, xr: !!navigator.xr, blocked: $('no').textContent, ...last }); try { await navigator.clipboard.writeText(text); $('copy').textContent = '복사했어요. 대화에 붙여 넣어 주세요'; setTimeout(() => { $('copy').textContent = '상태 복사'; }, 2500); } catch { say(text); } };
// 이 기기로 못 찍으면: 핸드폰에서는 까닭을 보이고, 컴퓨터에서는 그 대신 핸드폰으로 넘어갈 QR 그림과 안내 한 줄을 보인다 (desk.js). 파일 올리기와 지난 방 목록은 어디서나 쓴다
able().then((why) => { const to = handOver({ why, mobile: isPhone(navigator), url: location.href }), desk = to?.kind === 'desk'; $('no').textContent = why; $('no').hidden = !why || desk; $('start').disabled = !!why; if (desk) last.qr = showDesk({ body: document.body, box: $('tophone'), picture: $('qr'), line: $('toline') }, to); else if (why) offer(); });
