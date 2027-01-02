/*
 * 컴퓨터에서 "내 방 찍기"를 열었을 때: 방은 핸드폰으로만 찍을 수 있어서, 빨간 오류 글 대신 핸드폰으로 넘어갈 QR 그림과 안내 한 줄을 보여 준다.
 * QR 에는 이 화면의 주소만 담는다. 주소 뒤에 붙은 것(? 와 # 뒤)과 로그인 정보는 담지 않는다. 핸드폰에서 열면 비밀번호부터 묻는다.
 */
import { qrSvg } from '../qr.js';
/** 이 컴퓨터 안에서만 열리는 주소 */
const HERE = /^(localhost|.+\.localhost|127(\.\d+){3}|\[::1\])$/;

/** 핸드폰인지. 크롬 계열은 스스로 알려 주고(userAgentData.mobile), 나머지는 이름표(userAgent)로 가른다. 태블릿은 컴퓨터로 친다: 그림을 핸드폰으로 비출 수 있다 */
export const isPhone = (nav) => nav.userAgentData?.mobile ?? /Android.+Mobile|iPhone|iPod/.test(nav.userAgent || '');
/**
 * 안드로이드인데 크롬이 아니면, 지금 화면을 크롬으로 바로 여는 주소. 아니면 빈 글. QR 그림을 비추면 핸드폰이 정해 둔 브라우저로 열려서 크롬이 아닐 때가 있다.
 * 삼성 인터넷이나 다른 앱 안의 화면도 userAgent 에는 Chrome 이라고 적혀 있어서, 브라우저가 따로 알려 주는 이름(userAgentData)으로 본다
 */
export function toChrome(nav, url) {
  const at = new URL(url); if (at.protocol !== 'https:' || !/Android/.test(nav.userAgent || '') || nav.userAgentData?.brands?.some((b) => b.brand === 'Google Chrome')) return '';
  return `intent://${at.host}${at.pathname}#Intent;scheme=https;package=com.android.chrome;end`;
}

/**
 * 이 기기로 못 찍을 때 무엇을 보여 줄지 정한다. why: 못 찍는 까닭(찍을 수 있으면 빈 글), mobile: 핸드폰인지, url: 지금 주소.
 * 찍을 수 있으면 null. 핸드폰이면 { kind: 'phone', text } 로 까닭을 그대로 보인다 (같은 핸드폰으로 그림을 비출 수는 없다).
 * 컴퓨터면 { kind: 'desk', text, address }. address 는 QR 에 담을 주소이고, 핸드폰에서 열 수 없는 주소면 null 이다
 */
export function handOver({ why, mobile, url }) {
  if (!why) return null; if (mobile) return { kind: 'phone', text: why };
  let at = null; try { at = new URL(url); } catch { /* 주소를 못 읽으면 그림 없이 안내만 한다 */ }
  if (!at || HERE.test(at.hostname)) return { kind: 'desk', address: null, text: '방은 핸드폰으로 찍어요. 지금 주소는 이 컴퓨터에서만 열리니, 핸드폰에서는 서버에 올린 주소로 열어 주세요.' };
  if (at.protocol !== 'https:') return { kind: 'desk', address: null, text: '방은 핸드폰으로 찍어요. 핸드폰에서는 https 로 시작하는 주소로 열어야 카메라를 쓸 수 있어요.' };
  return { kind: 'desk', address: at.origin + at.pathname, text: '핸드폰 카메라로 이 그림을 비추면 핸드폰에서 열려요.' };
}

/**
 * 컴퓨터용 안내를 화면에 보인다. body 에 desk 를 붙여 핸드폰에서만 쓰는 것(찍기 단추와 찍는 법)을 감추게 하고, box 를 보이고, line 에 안내를, picture 에 QR 그림을 넣는다.
 * 그림을 보였으면 true. 주소가 없거나 너무 길어 그림에 못 담으면 그림 없이 글로만 알리고 false
 */
export function showDesk({ body, box, picture, line }, to) {
  body.classList.add('desk'); box.hidden = false; line.textContent = to.text; picture.hidden = true; if (!to.address) return false;
  try { picture.innerHTML = qrSvg(to.address); } catch { line.textContent = `방은 핸드폰으로 찍어요. 핸드폰에서 ${to.address} 주소를 열어 주세요.`; return false; }
  picture.setAttribute('aria-label', `핸드폰으로 열 주소가 담긴 QR 그림: ${to.address}`); picture.hidden = false; return true;
}
