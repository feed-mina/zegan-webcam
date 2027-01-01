/*
 * 번호표: 웹캠에 보이는 사람에게 1번, 2번을 달고, 움직여도 같은 사람에게 같은 번호가 남게 한다.
 * 둘이 겹쳤다가 떨어지면 누가 누구였는지 다시 정한다. 머리와 옷 색으로 먼저 보고, 색이 비슷하면 얼마나 오래 겹쳐 있었는지로 짐작한다.
 * 시각(t)은 ms, 자리는 heads.js 의 머리 자리다. 색을 재는 눈(eye)은 밖에서 받는다. 웹캠 없이도 시험할 수 있는 순수 계산이다.
 */
import { distinct, gap } from './heads.js';

export const MOST = 2;             // 함께 읽는 사람 수
const KEEP = 1500;                 // 이만큼 안 보이면 번호를 거둔다
const TRY = 3;                     // 새로 찾은 사람을 이만큼 이어서 읽지 못하면 없던 것으로 한다
const ALONE = 2500;                // 겹친 채 한 명만 보인 지 이만큼 지나면, 한 명은 나간 것으로 본다
const RECALL = 60_000;             // 나간 사람의 머리와 옷 색을 이만큼 기억한다. 둘 다 나갔다 돌아오면 쓰던 번호를 준다
const SURE = 12;                   // 색의 차이가 이보다 커야 색으로 정한다
const QUICK = 1200;                // 이보다 짧게 겹쳤으면 지나친 것으로, 더 오래 겹쳐 있었으면 있던 쪽으로 돌아간 것으로 본다
// 얼굴 너비의 몇 배: 이보다 가까우면 겹침 시작, 이보다 가까우면 한 명이 가려진 것, 이보다 가까우면 둘이 같은 얼굴을 읽은 것, 이보다 멀면 겹침 끝
const NEAR = 1.3, TOUCH = 0.9, SAME = 0.65;
export const APART = 1.8;

/** 색 묶음 두 개가 얼마나 다른가 (0 이면 같은 색). 밝기는 선 자리마다 달라서 덜 본다. 견줄 칸이 없으면 null */
export function unlike(a, b) {
  let sum = 0, n = 0;
  if (a && b) a.forEach((p, i) => { const q = b[i]; if (!p || !q) return; const light = (p[0] + p[1] + p[2] - q[0] - q[1] - q[2]) / 3, red = p[0] - p[1] - q[0] + q[1], blue = p[2] - p[1] - q[2] + q[1]; sum += Math.hypot(light * 0.6, red, blue); n++; });
  return n ? sum / n : null;
}
/** 색으로 보면 둘이 바뀌었나: a 로 알던 사람의 자리에서 ca 를, b 로 알던 사람의 자리에서 cb 를 보았다. 색으로 알 수 없으면 null */
export function swappedBy(a, b, ca, cb) {
  const d = [unlike(a, ca), unlike(b, cb), unlike(a, cb), unlike(b, ca)]; if (d.includes(null)) return null;
  const stay = d[0] + d[1], swap = d[2] + d[3]; return Math.abs(stay - swap) > Math.max(SURE, 0.2 * (stay + swap)) ? swap < stay : null;
}

export function createBadges({ eye = () => null } = {}) {
  /* 사람 하나: { id: 번호(0 이면 아직 없음), slot: 읽는 도구 번호, x, y, size, vx, vy, born: 처음 찾은 시각, at: 마지막으로 본 시각, miss: 이어서 못 읽은 횟수, look: 머리와 옷 색, seen: 방금 잰 색, before: 겹치기 전에 있던 쪽 } */
  let people = [], gone = [], extras = [], doubt = 0, tight = null;      // tight: 둘이 겹쳐 있는 동안의 기록 { from: 겹치기 시작한 시각, two: 두 명이 따로 보인 마지막 시각, hidden: 한 명이 가려진 적이 있나 }
  const info = { mixed: 0, traded: 0 }, both = () => people.filter((p) => p.id).sort((a, b) => a.id - b.id);

  /** 지금쯤 있을 자리 */
  const ahead = (p, t) => { const dt = Math.min(0.4, Math.max(0, t - p.at) / 1000); return { x: p.x + p.vx * dt, y: p.y + p.vy * dt, size: p.size }; };
  /** 그 자리로 옮겨 놓는다. 걷던 빠르기는 잊는다 */
  const put = (p, head, t) => Object.assign(p, { x: head.x, y: head.y, size: head.size, vx: 0, vy: 0, at: t, miss: 0, trail: [], box: null });
  const leave = (p, t) => { people = people.filter((q) => q !== p); if (p.id && p.look) gone = [...gone.filter((g) => g.id !== p.id && t - g.at < RECALL), { id: p.id, look: p.look, at: t }]; };
  /** 둘의 번호를 맞바꾼다. 읽는 도구는 보던 사람을 그대로 본다. 한쪽은 나간 사람(gone)이어도 된다 */
  const trade = (a, b) => { for (const k of ['id', 'look', 'before']) [a[k], b[k]] = [b[k], a[k]]; doubt = 0; info.traded++; };

  const missing = (q) => q.miss > 1;
  /** 새 사람이 보인 뒤에 아는 사람을 아직 다시 보지 못했나. 그러면 둘인지, 한 사람이 옮겨 간 것인지 모른다 */
  const unsure = (p) => people.some((q) => q !== p && q.id && q.at <= p.born && !missing(q));
  /** 번호를 준다. 빈 번호 가운데 앞 번호를 주되, 둘 다 나갔다 돌아왔으면 머리와 옷 색이 가까운 번호를 준다 */
  function number(p, t) {
    // 아는 사람을 놓친 참에 떨어진 자리에서 새로 나타났고 색도 다르지 않으면, 그사이 빨리 움직인 같은 사람이다
    const lost = people.find((q) => q !== p && q.id && missing(q) && gap(q, p) > APART), look = lost && eye(p); if (lost && !(unlike(lost.look, look) > SURE)) { Object.assign(p, { id: lost.id, look: lost.look || look, fresh: !!lost.fresh }); people = people.filter((q) => q !== lost); tight = null; return; }
    const free = Array.from({ length: MOST }, (_, i) => i + 1).filter((n) => !people.some((q) => q.id === n)), now = eye(p), old = gone.filter((g) => free.includes(g.id) && t - g.at < RECALL);
    const like = old.map((g) => [unlike(g.look, now), g.id]).filter(([d]) => d !== null).sort((a, b) => a[0] - b[0]); Object.assign(p, { id: like.length > 1 && like[1][0] - like[0][0] > SURE ? like[0][1] : free[0], look: now, fresh: true });
    // 한 명만 나갔다 온 줄 알았는데, 색을 보니 남아 있던 쪽이 나간 줄 알았던 사람일 때가 있다 (빠르게 엇갈린 때)
    const was = old.find((g) => g.id === p.id), q = people.find((o) => o !== p && o.id); gone = gone.filter((g) => g.id !== p.id); if (was && q && swappedBy(q.look, was.look, eye(q), now)) { p.look = was.look; trade(p, q); }
  }
  /** 겹쳤다 떨어진 둘이 바뀌었나: 지금 a 는 h1 에, b 는 h2 에 있다. 색으로 알 수 없으면, 다 떨어진 뒤(last)에만 겹치기 전의 움직임으로 정한다 */
  function crossed(a, b, h1, h2, t, last) {
    const byColor = swappedBy(a.look, b.look, eye(h1), eye(h2)), quick = t - tight.from < QUICK; if (byColor !== null) return byColor; if (!last || !a.before || !b.before || !(quick || tight.hidden)) return false;
    return ((a.before.x < b.before.x) === (h1.x < h2.x)) === quick;      // 잠깐 겹쳤으면 서로 지나친 것이라 왼쪽과 오른쪽이 바뀌어 있어야 하고, 오래 겹쳤으면 그대로여야 한다
  }
  /** 둘 사이를 지켜본다: 떨어져 있는 동안 누가 왼쪽인지 적어 두고, 겹쳤다 떨어지면 번호를 다시 맞춘다 */
  function watch(t) {
    const [a, b] = both(); if (!b) { tight = null; return; }
    const d = gap(a, b), live = !a.miss && !b.miss;      // 둘 다 바로 앞 차례에 읽혔을 때만 믿는다. 시간으로 재면 느린 컴퓨터에서 늘 틀린다
    if (!tight) {
      if (d > APART && live) for (const p of [a, b]) p.before = { x: p.x };
      else if (d < NEAR) { tight = { from: t, two: t, hidden: false }; info.mixed++; }
      return;
    }
    if (d < TOUCH) tight.hidden = true; if (d > SAME && live) tight.two = t;
    if (d > APART && live) { if (crossed(a, b, a, b, t, true)) trade(a, b); tight = null; }
  }

  return {
    info, ahead,
    get people() { return people; }, get first() { return people.find((p) => p.id === 1) || null; }, get tight() { return !!tight; }, get doubt() { return doubt > 0; },
    /** 자리가 다 차서 번호를 주지 않은 사람들의 머리 */
    get extras() { return extras; },
    /** 지금 읽던 사람을 1번으로 두고 시작한다 */
    seed(head, t) { people = []; put(people[0] = { id: 1, slot: 0, hits: 9, born: t, look: null, before: null, fresh: true }, head, t); },
    clear() { people = []; gone = []; extras = []; tight = null; doubt = 0; },
    /** 한 사람을 읽어서 머리 자리를 알았다. strong: 얼굴까지 읽었다. 몸만 보이면 두 번 보여야 번호를 준다 (옷걸이 같은 것에 속지 않게) */
    move(p, head, t, strong = true) {
      if (!people.includes(p)) return;
      p.trail = [...p.trail.filter((s) => t - s.t < 700), { x: head.x, y: head.y, t }]; const s = p.trail[0], dt = (t - s.t) / 1000;
      Object.assign(p, { x: head.x, y: head.y, size: p.size + (head.size - p.size) * 0.4, vx: dt > 0.15 ? (head.x - s.x) / dt : 0, vy: dt > 0.15 ? (head.y - s.y) / dt : 0, at: t, miss: 0, hits: p.hits + (strong ? 2 : 1) });
      if (!p.id && p.hits >= 2 && !unsure(p)) number(p, t); watch(t);
    },
    /** 이번 차례에 그 사람을 읽지 못했다 */
    lose(p) { p.miss++; },
    /** 옆 사람과 떨어져 있을 때 잰 색을 적어 둔다. 화면이 멈췄거나 드문드문 읽느라 자리 바꾸는 것을 놓쳤어도, 색이 두 번 이어 상대와 닮았으면 번호를 바로잡는다 */
    paint(p, now, t) {
      if (!now || !p.id) return; p.seen = { now, t }; const q = people.find((o) => o !== p && o.id), g = !q && gone.find((o) => o.id !== p.id && t - o.at < RECALL);
      if (q ? q.seen && t - q.seen.t < 2500 && swappedBy(p.look, q.look, now, q.seen.now) : g && unlike(p.look, now) - unlike(g.look, now) > SURE) { if (++doubt > 1) { trade(p, q || g); if (g) p.fresh = true; } return; }
      doubt = 0; p.look = p.look ? p.look.map((c, i) => (c && now[i] ? c.map((v, k) => v * 0.7 + now[i][k] * 0.3) : now[i] || c)) : now;
    },
    /** 화면 전체에서 머리들을 찾았다. 아는 사람과 짝짓고, 남은 머리는 새 사람으로 둔다 (읽어 본 뒤에 번호를 준다) */
    find(found, t) {
      const heads = distinct(found), [a, b] = both();
      if (tight && b) {
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, size: a.size }, [h1, h2] = heads.sort((p, q) => gap(mid, p) - gap(mid, q)); extras = heads.slice(2); if (!h2) { tight.hidden = true; return; }
        const [p, q] = gap(a, h2) + gap(b, h1) < gap(a, h1) + gap(b, h2) ? [h2, h1] : [h1, h2], last = gap(p, q) > APART;
        if (crossed(a, b, p, q, t, last)) trade(a, b);      // 읽는 도구는 가까운 머리에 그대로 두고, 바뀌었으면 번호만 맞바꾼다
        put(a, p, t); put(b, q, t); if (last) tight = null; else tight.two = t; return;
      }
      const pairs = [], known = new Set(), taken = new Set(); for (const p of people) for (const h of heads) { const d = gap(ahead(p, t), h); if (d < 1.5 + Math.min(2.5, (t - p.at) / 400)) pairs.push([d, p, h]); }
      for (const [, p, h] of pairs.sort((x, y) => x[0] - y[0])) { if (known.has(p) || taken.has(h)) continue; known.add(p); taken.add(h); if (p.miss) put(p, h, t); }
      // 먼저 1번이 될 사람: 더 크게(가까이) 보이는 사람. 비슷하면 거울처럼 보이는 미리보기에서 왼쪽 사람
      const left = heads.filter((h) => !taken.has(h) && people.every((p) => gap(ahead(p, t), h) > 1)), room = MOST - people.length; extras = left.slice(room);
      for (const h of left.slice(0, room).sort((p, q) => (p.size > q.size * 1.25 ? -1 : q.size > p.size * 1.25 ? 1 : q.x - p.x))) { const p = { id: 0, slot: h.slot ?? [0, 1].find((s) => !people.some((q) => q.slot === s)), hits: 0, born: t, look: null, before: null }; put(p, h, t); people.push(p); }
    },
    /** 오래 안 보인 사람의 번호를 거둔다. 겹친 동안에는 뒷사람이 안 보이는 것이 당연하므로 더 기다린다 */
    sweep(t) {
      const [a, b] = both();
      if (tight && b && t - tight.two > ALONE) {
        const [stays, other] = a.at >= b.at ? [a, b] : [b, a], now = eye(stays), own = unlike(stays.look, now), its = unlike(other.look, now);
        if (own !== null && its !== null && own - its > SURE) trade(stays, other); leave(other, t); tight = null;      // 남은 사람이 누구인지 색으로 본다
      }
      for (const p of [...people]) if (p.id ? p.miss > 1 && t - p.at > (tight ? ALONE : KEEP) : p.miss >= TRY) leave(p, t);      // 시간만 보면 느린 컴퓨터에서는 읽을 차례가 오기도 전에 거두게 된다
      if (both().length < 2) tight = null;
    },
    /** 1번과 2번을 맞바꾼다 (사람이 단추로). 나간 사람의 번호도 함께 바꾼다 */
    swap() { for (const p of [...people, ...gone]) if (p.id) { p.id = MOST + 1 - p.id; p.fresh = true; } },
  };
}
