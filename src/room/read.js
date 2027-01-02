/*
 * "나" 서랍의 캐릭터 카드와 "내 모습 읽기". 나를 읽는 단추는 이것 하나다. 정면 얼굴을 한 번 보여 주면 두 가지를 함께 잰다.
 * - 생김새 숫자 (src/me.js): "나 닮은 캐릭터"와 병아리 둘이 쓴다. 사진이 아니라 숫자만 이 브라우저에 남는다.
 * - 얼굴 점과 사진 한 장 (src/me3d/face.js): "3D 나"가 쓴다. 이 화면의 메모리에만 있고 창을 닫으면 사라진다.
 * "나 닮은 캐릭터"는 그 숫자를 캐릭터 만드는 프로그램(내 서버나 내 컴퓨터)에 보내 만든다. 10~20초 걸리고, 머리와 색은 고른 뒤 다시 만들 수 있다.
 */
import { createMe, SHOTS } from '../me.js'; import { recipe } from '../anime/mine.js'; import { twice } from './ui.js';

/** 나 닮은 캐릭터의 고르는 칸. 화면의 이름표는 앞에 w_ 를 붙인 것이다 */
export const WISHES = ['hair', 'bangs', 'wave', 'dye', 'eye', 'tone', 'amount'];
const ASK = '정면을 보고 편안한 표정으로 있어 주세요', WHY = { turned: '카메라를 똑바로 봐 주세요', moving: '입을 다물고 편안한 표정을 지어 주세요', far: '카메라에 조금 더 가까이 와 주세요', near: '머리 위까지 보이게 조금 뒤로 가 주세요' };
const TIP = (both) => `정면 얼굴을 잠깐 보여 주면 ${both ? '나 닮은 캐릭터와 ' : ''}3D 나를 만들어요. 안경과 모자는 벗어 주세요. 사진은 저장하지 않아요.`, numeric = (k) => k === 'tone' || k === 'amount', FILE = 'model/me';

/**
 * toon: 만화 캐릭터 { ready 파일이 있는지, own 나 닮은 캐릭터를 입었는지, wear(own) 갈아입는다. 못 입으면 false }
 * solid: "3D 나" 카드 (src/whole/panel.js 의 connectMe 가 돌려준 것)
 * sample: 예시 인물 { on, leave() 예시를 내리고 진짜 웹캠을 켠다. 못 켜면 false }
 * say(글, 오류인지, 몇 ms 뒤에 거둘지): 안내 글을 보낼 곳. wrong(까닭): 상태 복사에 남길 오류
 */
export function connectRead({ $, press, video, loadSegmenter, face, whole, follow, toon, solid, sample, say, wrong = () => {}, sure = twice(8000), send = (...a) => fetch(...a), create = createMe }) {
  // turn: 몇 번째 읽기인지. 도구를 받는 사이에 그만뒀다 다시 누른 것과 섞이지 않게 한다. want: 다 읽으면 보여 줄 것(toon, solid)
  let turn = 0, tool = false, making = false, want = '', at = { state: '', count: 0 }, asked = 0, was = false;
  const me = create({ video, loadSegmenter, onRead }), busy = () => tool || me.reading || face.learning || !!whole.fitting, in3d = () => whole.on || solid.busy;

  /** 두 가지를 얼마나 쟀는지 한 줄로 합쳐 알려 준다. 다 쟀으면 마지막 %를 거둔다 */
  function tell() {
    if (!busy()) { say(''); return; } if (tool && !face.learning) { say('모습 읽는 도구를 받는 중이에요 (16MB, 처음 한 번)'); return; }
    const parts = [face.learning ? face.part : 1, ...(toon.ready ? [me.reading ? at.count / SHOTS : tool ? 0 : 1] : [])];
    say((me.reading && WHY[at.state]) || (face.learning && face.wait) || `${ASK} ${Math.round(parts.reduce((a, b) => a + b, 0) / parts.length * 100)}%`);
  }
  function onRead({ state, count }) {
    at = { state, count };
    if (state === 'done') { me.turn(was); if (want === 'toon') { face.quit(); build(); } else if (!face.learning) { say('다 읽었어요', false, 3000); more(); } }
    else if (state === 'stuck' || state === 'broken') { if (state === 'broken') wrong('모습을 재지 못함: ' + me.info.error); if (want === 'toon') { stop(); say(state === 'stuck' ? '정면 얼굴을 다 재지 못했어요. 밝은 곳에서 정면을 보고 다시 눌러 주세요' : '모습을 재지 못했어요. 설정의 "상태 복사"를 눌러 알려 주세요', true, 10_000); } else more(); }
    else tell();
    show();
  }
  /** 3D 나의 얼굴까지 다 읽었고 몸도 따라 하는 중이면, 이어서 몸 비율을 잰다. 생김새 숫자와 3D 나 가운데 늦게 끝난 쪽에서 한 번만 잰다 */
  function more() { if (want !== 'solid' || busy() || !whole.shown || sample.on) return; want = ''; if (follow.tracker?.info.arms) solid.measure(true); }
  /** 읽기 시작. 3D 나를 보고 있으면 그것을 새로 만들고, 아니면 나 닮은 캐릭터를 만든다. 만화 캐릭터 파일이 없는 곳에서는 3D 나에 쓸 것만 잰다 */
  async function start(to) {
    const mine = ++turn; want = to; was = me.on;      // was: 찰흙 병아리 화면에서 병아리와 나 가운데 무엇을 골라 두었는지. 여기서 읽는다고 그 화면의 고른 것이 바뀌지 않게 되돌린다
    if (sample.on) { want = 'solid'; if (!await sample.leave() || mine !== turn) { show(); return; } } else if (!follow.on) $('cam').onclick();
    if (want === 'solid') solid.open(true, tell, more); else face.learn(tell, show);
    if (!toon.ready) { show(); return; }
    tool = true; show(); tell(); const ok = await me.ready().then(() => true, (error) => { console.warn(error); return false; }); if (mine !== turn) return; tool = false;
    if (ok) me.start(); else { wrong('모습 읽는 도구를 받지 못함: ' + me.info.error); if (want === 'toon') { stop(); say('모습 읽는 도구를 받지 못했어요. 인터넷을 확인하고 다시 눌러 주세요', true, 10_000); } else more(); }
    show();
  }
  /** 그만 읽기. 전에 읽은 것은 그대로 둔다. 웹캠을 못 켜거나 껐을 때도 불린다. 3D 나의 모델을 받는 중이고 재어 둔 얼굴이 없으면 그것도 그만둔다. 그냥 두면 다 받은 뒤에 꺼진 웹캠 앞에서 계속 기다린다 */
  function stop() { turn++; const waiting = solid.busy && !face.taken; if (!busy() && !waiting) return; tool = false; want = ''; me.cancel(); face.quit(); if (whole.fitting) whole.unfit(); if (waiting || (whole.on && !face.fit)) solid.close(); say(''); show(); }

  /** 읽은 숫자와 고른 칸으로 캐릭터를 만들어 입는다 */
  async function build() {
    if (making || !me.look) return; making = true; show(); say('나를 닮은 캐릭터를 만드는 중이에요. 10~20초쯤 걸려요');
    try {
      const answer = await send(FILE, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(recipe(me.look, me.wish)) }); if (!answer.ok) throw new Error(await answer.text() || `서버 답 ${answer.status}`);
      if (!await toon.wear(true)) throw new Error('만든 파일을 읽지 못함'); say('다 만들었어요. 다르면 "머리와 색 고르기"에서 바꿔 보세요', false, 8000);
    } catch (error) { console.warn(error); wrong('나 닮은 캐릭터를 만들지 못함: ' + String(error?.message || error)); say('캐릭터를 만들지 못했어요. 잠시 뒤 다시 눌러 주세요. 계속 안 되면 설정의 "상태 복사"를 눌러 알려 주세요', true, 12_000); }
    making = false; show();
  }

  /** 카드, 단추 이름, 고르는 칸을 지금 상태에 맞춘다 */
  function show() {
    const reading = busy(), known = !!me.look || (face.taken && !sample.on), own = toon.own && !in3d();
    press('toon', !own && !in3d()); press('like', own); $('like').hidden = !toon.ready; $('like_panel').hidden = !own; $('read_tip').textContent = TIP(toon.ready); $('big').hidden = $('turn_row').hidden = $('turns').hidden = !toon.ready && !whole.on;      // 방에 아무도 없으면 움직임을 키우거나 돌려 볼 것도 없다
    $('read').textContent = reading ? '그만 읽기' : known ? '내 모습 다시 읽기' : '내 모습 읽기'; $('read').disabled = making; $('read_tip').hidden = known || reading; $('erase').hidden = reading || making || !known;
    $('make').disabled = making || reading; $('make').textContent = making ? '만드는 중…' : '이대로 만들기';
    for (const k of WISHES) { const s = $('w_' + k), v = me.wish[k]; s.value = k === 'wave' ? (v ? '1' : '') : numeric(k) ? [...s.options].reduce((a, b) => (Math.abs(b.value - v) < Math.abs(a.value - v) ? b : a)).value : v ?? 'auto'; }      // 찰흙 병아리에서는 막대로 고르므로, 숫자는 가장 가까운 칸으로 보여 준다
  }

  // 카드: 만화 캐릭터, 나 닮은 캐릭터, 3D 나. 읽는 중에 다른 카드를 누르면 읽기를 그만둔다
  $('toon').onclick = () => { stop(); if (in3d()) solid.close(); toon.wear(false); show(); };
  $('like').onclick = async () => { if (making) return; stop(); if (in3d()) solid.close(); if (!toon.own) { if (!me.look) start('toon'); else if (!await toon.wear(true)) build(); } show(); };
  $('body3d').onclick = () => { const up = in3d(); stop(); if (up) solid.close(); else solid.open(); show(); };
  $('read').onclick = () => { if (busy()) stop(); else start(!toon.ready || in3d() ? 'solid' : 'toon'); };
  for (const k of WISHES) $('w_' + k).onchange = () => { const v = $('w_' + k).value; me.set({ [k]: k === 'wave' ? !!v : numeric(k) ? Number(v) : v }); };
  $('make').onclick = build;
  // 지우기: 되돌릴 수 없어서 두 번 눌러야 지운다. 숫자, 재어 둔 얼굴, 서버에 만든 캐릭터 파일이 함께 사라진다
  $('erase').onclick = async () => {
    clearTimeout(asked); const name = (t) => { $('erase').textContent = t; }; if (!sure()) { name('한 번 더'); say('한 번 더 누르면 읽은 내 모습과 만든 캐릭터를 지워요', false, 8000); asked = setTimeout(() => name('지우기'), 8000); return; }
    name('지우기'); stop(); me.forget(); if (in3d()) solid.close(); face.forget(); if (toon.own) await toon.wear(false); await send(FILE, { method: 'DELETE' }).catch(() => null); say('읽은 내 모습과 만든 캐릭터를 지웠어요', false, 5000); show();
  };
  return { me, show, stop, get busy() { return busy(); }, get making() { return making; }, /** 얼굴을 읽을 때마다. 생김새 숫자를 재는 중일 때만 쓴다 */ see(s, stamp) { if (me.reading) me.see(s, stamp); } };
}
