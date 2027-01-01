/* 화면: 핸드폰으로 방을 한 바퀴 찍어 점을 모으고, 서버로 보내 3D 방으로 다듬게 한다. 사진이나 영상은 보내지 않고 점만 보낸다. */
import { able, shoot } from './eye.js';
const $ = (id) => document.getElementById(id), LEAST = 20000;
const TIPS = { lost: '자리를 찾는 중이에요. 물건이 많은 쪽을 비춰 주세요', wait: '거리를 재는 중이에요. 옆으로 조금 움직여 주세요', fast: '너무 빨라요. 천천히 돌려 주세요', flat: '거리가 잘 안 잡혀요. 1~3m 떨어져서 비춰 주세요', good: '좋아요. 빈 곳이 초록 점으로 덮이게 천천히 움직여 주세요', full: '충분히 모았어요. 다 찍었어요를 눌러 주세요' };
let shot = null, last = {}, file = null, sending = false;
const say = (text, bad) => { $('say').textContent = text; $('say').classList.toggle('bad', !!bad); };
const steps = (name) => { for (const id of ['ready', 'check', 'wait', 'done']) $(id).hidden = id !== name; };

$('start').onclick = async () => {
  $('start').disabled = true; say('');
  try { $('live').hidden = false; shot = await shoot({ overlay: $('live'), tell, ended }); }
  catch (error) { $('live').hidden = true; last.wrong = String(error?.message || error); say(error?.name === 'NotAllowedError' ? '카메라와 AR 허용이 필요해요. 다시 누르고 허용을 골라 주세요.' : 'AR 촬영을 시작하지 못했어요. "상태 복사"를 눌러 알려 주세요.', true); }
  $('start').disabled = false;
};
$('stop').onclick = () => shot?.stop();
function tell(s) { last = { ...last, ...s, usage: shot?.usage, format: shot?.format }; $('tip').textContent = TIPS[s.state]; $('num').textContent = `점 ${s.points.toLocaleString()}개`; }
async function ended({ cloud, colored }) {
  $('live').hidden = true; steps('wait'); $('work').textContent = '모은 점을 정리하는 중이에요…'; await new Promise((ok) => setTimeout(ok, 60)); const made = cloud.ply(2); last.kept = made.points; last.flip = cloud.flip;
  if (made.points < LEAST) { file = null; steps('ready'); return say(`점이 ${made.points.toLocaleString()}개뿐이라 방을 만들기에 모자라요. 벽, 바닥, 가구를 1~2분 더 천천히 찍어 주세요.`, true); }
  file = { body: new Blob([made.file]), kind: 'ply' }; steps('check'); $('sum').textContent = `점 ${made.points.toLocaleString()}개를 모았어요 (${(made.file.length / 1e6).toFixed(1)}MB).${colored ? '' : ' 카메라 색을 받지 못해 회색 방이 돼요.'}`; say('');
}
$('again').onclick = () => { file = null; steps('ready'); say(''); };
$('pick').onchange = () => { const f = $('pick').files[0]; if (!f) return; file = { body: f, kind: f.name.split('.').pop().toLowerCase() }; send(); };
$('send').onclick = () => send();

async function send() {
  if (!file || sending) return; sending = true; steps('wait'); say(''); $('work').textContent = '보내는 중이에요…'; const tall = parseFloat($('tall').value), q = new URLSearchParams({ kind: file.kind }); if (tall >= 1.8 && tall <= 5) q.set('ceiling', tall); if ($('pick').files[0] !== file.body) q.set('up', 'y');
  try {
    const r = await fetch('/scan/upload?' + q, { method: 'POST', body: file.body, headers: { 'Content-Type': 'application/octet-stream' } }); if (!r.ok) throw new Error(await r.text());
    for (const began = Date.now(); ;) {
      await new Promise((ok) => setTimeout(ok, 1500)); const s = await fetch('/scan/status').then((x) => x.json()).catch(() => ({ state: 'working' }));
      if (s.state === 'done') { try { localStorage.setItem('room-theme', 'myroom'); } catch { /* 방 화면에서 직접 고르면 된다 */ } $('result').textContent = s.text; $('image').src = '/scan/room.png?' + Date.now(); steps('done'); shelf(); break; }
      if (s.state === 'failed') throw new Error(s.text); if (s.state === 'idle') throw new Error('서버가 다시 켜졌어요. 한 번 더 보내 주세요.'); $('work').textContent = `방을 다듬는 중이에요… ${Math.round((Date.now() - began) / 1000)}초`;
    }
  } catch (error) { last.wrong = String(error?.message || error); steps(file.kind === 'ply' && $('pick').files[0] !== file.body ? 'check' : 'ready'); say(last.wrong || '보내지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.', true); }
  $('pick').value = ''; sending = false;
}
/** 지난 방 목록. 마음에 드는 방을 골라 다시 쓸 수 있다 */
async function shelf() {
  const { hold, rooms } = await fetch('/scan/rooms').then((r) => (r.ok ? r.json() : { rooms: [] })).catch(() => ({ rooms: [] })); $('shelf').hidden = !rooms.length; $('hold').textContent = `쓰는 방 말고 ${hold}개까지 보관해요. 넘으면 가장 오래된 방부터 지워져요.`;
  $('rooms').replaceChildren(...rooms.map((r) => {
    const row = document.createElement('div'), img = new Image(), text = document.createElement('div'), name = document.createElement('b'), when = new Date(r.at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }); row.className = 'past'; img.src = r.current ? '/scan/room.png?' + r.at : `/scan/rooms/${r.id}.png`; img.alt = when + '에 찍은 방'; name.textContent = when + (r.current ? ' (쓰는 중)' : '');
    text.append(name, r.size ? `${r.size.w.toFixed(1)} x ${r.size.d.toFixed(1)}m, 높이 ${r.size.h.toFixed(1)}m` : ''); row.append(img, text); if (r.current) return row; text.append(document.createElement('br'));
    for (const [label, method, kind] of [['이 방 쓰기', 'POST', ''], ['지우기', 'DELETE', 'del']]) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.className = kind; b.onclick = async () => { if (kind && !confirm(`${when}에 찍은 방을 지울까요? 되돌릴 수 없어요.`)) return; const a = await fetch('/scan/rooms/' + r.id, { method }).catch(() => null); say(a?.ok ? (kind ? '지웠어요.' : '이 방으로 바꿨어요.') : (await a?.text()) || '인터넷을 확인하고 다시 눌러 주세요.', !a?.ok); shelf(); }; text.append(b); }
    return row;
  }));
}
shelf();
$('copy').onclick = async () => { const text = JSON.stringify({ page: 'phone', agent: navigator.userAgent, xr: !!navigator.xr, blocked: $('no').textContent, ...last }); try { await navigator.clipboard.writeText(text); say('복사했어요. 대화에 붙여 넣어 주세요.'); } catch { say(text); } };
able().then((why) => { $('no').textContent = why; $('no').hidden = !why; $('start').disabled = !!why; });
