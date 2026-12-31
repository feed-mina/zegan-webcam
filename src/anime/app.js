/*
 * 화면: VRM 캐릭터를 띄우고, 웹캠에서 읽은 표정, 고개, 팔, 손가락을 넘긴다. 병아리 화면과 따로 돈다.
 * 읽은 값을 연기 값으로 바꾸는 일은 follow.js 가 한다.
 */
import { createGnm } from '../gnm.js'; import { createFollower, HINTS } from './follow.js'; import { openStage } from './stage.js';

const $ = (id) => document.getElementById(id), press = (id, on) => $(id).setAttribute('aria-pressed', String(on)), MODEL = '/model/person.vrm';
const VIEWS = ['bust', 'face', 'full'], NEXT = { bust: '얼굴 보기', face: '온몸 보기', full: '윗몸 보기' };
let status = 'off', stage = null, stageError = '';
const showHint = () => { $('hint').textContent = HINTS[status] || '그림을 옆으로 끌면 돌려 볼 수 있어요'; };

const gnmMode = document.documentElement?.dataset?.gnm || '', gnm = gnmMode ? createGnm({ url: `ws://${location.host}/ws` }) : null;
const follow = createFollower({ video: $('webcam'), gnm, gnmMode, onStatus(s) { status = s; showHint(); } }), { tracker, act } = follow;

function setCam(on) { follow.set(on); $('cam').textContent = on ? '웹캠 끄기' : '웹캠 켜기'; press('cam', on); $('webcam').hidden = !on; $('center').hidden = $('arms').hidden = !on; showHint(); }
$('cam').onclick = () => { if (follow.on) { tracker.stop(); setCam(false); return; } setCam(true); return tracker.start().catch((error) => { console.warn(error); setCam(false); }); };
$('center').onclick = () => follow.recenter();
$('arms').onclick = () => { const on = $('arms').getAttribute('aria-pressed') !== 'true'; press('arms', on); follow.setArms(on); };
if (gnm) { $('gnm').hidden = false; tracker.setGnm(true); }
$('gnm').onclick = () => { const on = $('gnm').getAttribute('aria-pressed') !== 'true'; press('gnm', on); follow.setGnm(on); };
$('whole').onclick = () => { if (!stage) return; stage.view = VIEWS[(VIEWS.indexOf(stage.view) + 1) % 3]; $('whole').textContent = NEXT[stage.view]; };
let drag = null; const canvas = $('stage');
canvas.addEventListener('pointerdown', (e) => { if (stage) drag = [e.clientX, stage.turned]; canvas.setPointerCapture?.(e.pointerId); });
canvas.addEventListener('pointermove', (e) => { if (drag) stage.turned = drag[1] + (e.clientX - drag[0]) * 0.008; });
for (const k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, () => { drag = null; });

export const report = () => { const g = stage?.info(); return ['애니메이션 캐릭터 상태', `단계: ${status}`, `그림: 1초에 ${g?.fps.toFixed(1) ?? '-'}번, 한 번 그리는 준비 ${g?.cost.toFixed(1) ?? '-'}ms, 삼각형 ${g?.triangles ?? '-'}`, ...follow.lines(), `브라우저: ${navigator.userAgent}`, `오류: ${tracker.info.error || stageError || '없음'}`].join('\n'); };
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(report()); $('copy').textContent = '복사했어요'; } catch { prompt('아래 글을 복사해 주세요', report()); } setTimeout(() => { $('copy').textContent = '상태 복사'; }, 1500); };
setInterval(() => { showHint(); if (!tracker.info.arms && tracker.info.armsOff) { press('arms', false); follow.dropArms(); } }, 1000);

export const ready = (async () => {
  const answer = await fetch(MODEL).catch(() => null); if (!answer?.ok) { stageError = '캐릭터 파일 없음'; $('note').textContent = '캐릭터 파일이 아직 없어요. 터미널에서 node anime/make.mjs 를 한 번 돌린 뒤 새로고침해 주세요'; return null; }
  try { stage = await openStage({ canvas, bytes: await answer.arrayBuffer(), act }); $('note').hidden = true; stage.start(); return stage; }
  catch (error) { console.warn(error); stageError = String(error?.message || error); $('note').textContent = '3D 화면을 띄우지 못했어요. "상태 복사"를 눌러 알려 주세요'; return null; }
})();
globalThis.__anime = { get stage() { return stage; } };
