/*
 * 찍은 방을 공간(원룸, 본가, 회사…)별로 보관한다. 데이터베이스 없이 폴더만 쓴다.
 *   rooms/            지금 쓰는 방
 *   rooms/old/<때>/   지난 방. 때는 room.json 의 시각이라 옮겨도 그대로다
 *   things.json       그 방의 가구 목록 (things.mjs). 방과 함께 옮겨진다
 *   rooms/places.json 공간 이름. 방마다 place 파일에 공간 번호가 적혀 있고, 없으면(예전에 찍은 방) 첫 공간으로 본다
 */
import { randomBytes } from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'; import { checkThings } from './things.mjs';
export const PARTS = ['room.ply', 'room.png', 'room.json']; const ALL = [...PARTS, 'place', 'things.json'], FIRST = { id: 'home', name: '내 방' }, MANY = 30;
/** 공간 이름: 한 줄, 20자까지. 클라우드 폴더 이름으로도 쓰므로 쓸 수 없는 글자는 뺀다 */
export const tidyName = (t) => String(t ?? '').normalize('NFC').replace(/[\p{C}?&#\\/%<>+]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 20).trim();

export function createStore(rooms, hold = 10) {
  const old = path.join(rooms, 'old'), book = path.join(rooms, 'places.json'), at = (id) => path.join(old, String(id));
  const read = (file) => { try { return fs.readFileSync(file, 'utf8'); } catch { return ''; } }, born = (dir) => { try { return Math.floor(fs.statSync(path.join(dir, 'room.json')).mtimeMs); } catch { return 0; } };
  const places = () => { try { const l = JSON.parse(read(book)); if (Array.isArray(l) && l.length) return l; } catch { /* 아직 만든 공간이 없다 */ } return [FIRST]; };
  const write = (l) => { fs.mkdirSync(rooms, { recursive: true }); fs.writeFileSync(book + '.new', JSON.stringify(l)); fs.renameSync(book + '.new', book); };
  const placeOf = (dir, l = places()) => { const id = read(path.join(dir, 'place')).trim(); return l.some((p) => p.id === id) ? id : l[0].id; };
  const past = () => { try { return fs.readdirSync(old).filter((n) => /^\d+$/.test(n) && born(at(n))).sort((a, b) => b - a); } catch { return []; } };
  const shift = (from, to) => { fs.mkdirSync(to, { recursive: true }); for (const n of ALL) { fs.rmSync(path.join(to, n), { force: true }); if (fs.existsSync(path.join(from, n))) fs.renameSync(path.join(from, n), path.join(to, n)); } };
  const shelve = () => { let id = born(rooms); if (!id) return; while (fs.existsSync(at(id))) id++; shift(rooms, at(id)); };
  const trim = () => { const n = {}, l = places(); for (const id of past()) { const p = placeOf(at(id), l); n[p] = (n[p] || 0) + 1; if (n[p] > hold) fs.rmSync(at(id), { recursive: true, force: true }); } };
  const clear = () => { for (const n of ALL) fs.rmSync(path.join(rooms, n), { force: true }); };
  const card = (dir, id, current, l) => { let size = null, points = 0, sources; try { ({ size, points, sources } = JSON.parse(read(path.join(dir, 'room.json')))); } catch { /* 크기를 모르면 날짜만 보여준다 */ } return { id: String(id), at: born(dir), place: placeOf(dir, l), size, points, current, sources: Array.isArray(sources) && sources.length ? sources.map(String) : [String(born(dir))] }; };
  const use = (id) => { if (!born(at(id))) return false; shelve(); shift(at(id), rooms); fs.rmSync(at(id), { recursive: true, force: true }); trim(); return true; };
  return {
    places, has: (id) => places().some((p) => p.id === id), use, picture: (id) => path.join(at(id), 'room.png'),
    list() { const l = places(); return { hold, places: l, rooms: [...(born(rooms) ? [card(rooms, 'now', true, l)] : []), ...past().map((id) => card(at(id), id, false, l))] }; },
    /** 다듬은 방을 쓰고, 쓰던 방은 지난 방으로 옮긴다 */
    put(from, place) { fs.mkdirSync(rooms, { recursive: true }); for (const n of PARTS) fs.copyFileSync(path.join(from, n), path.join(rooms, n + '.new')); shelve(); for (const n of PARTS) fs.renameSync(path.join(rooms, n + '.new'), path.join(rooms, n)); fs.writeFileSync(path.join(rooms, 'place'), place || places()[0].id); if (fs.existsSync(path.join(from, 'things.json'))) fs.copyFileSync(path.join(from, 'things.json'), path.join(rooms, 'things.json')); trim(); },
    /** 쓰는 방의 가구 목록을 읽거나(list 없이) 통째로 바꾼다. 방이 없으면 null */
    things(list) { const file = path.join(rooms, 'things.json'); if (!born(rooms)) return null; if (!list) { try { return checkThings(JSON.parse(read(file))); } catch { return { version: 1, things: [] }; } } fs.writeFileSync(file + '.new', JSON.stringify(list)); fs.renameSync(file + '.new', file); return list; },
    /** 지금 방과 지난 방 id 를 합쳐도 되는지 보고, 합칠 파일과 바탕이 된 방들의 번호를 준다. 안 되면 까닭을 던진다 */
    pair(id) {
      if (!born(rooms) || !born(at(id))) throw new Error('합칠 방이 없어요.'); const l = places(), a = card(rooms, 'now', true, l), b = card(at(id), id, false, l); if (a.place !== b.place) throw new Error('같은 공간의 방끼리만 합칠 수 있어요.');
      if (a.sources.some((s) => b.sources.includes(s))) throw new Error('이미 합쳐진 방이에요.'); return { now: path.join(rooms, 'room.ply'), past: path.join(at(id), 'room.ply'), sources: [...a.sources, ...b.sources], place: a.place };
    },
    drop(id) { if (!born(at(id))) return false; fs.rmSync(at(id), { recursive: true, force: true }); return true; },
    /** 방은 모두 지우고 공간 이름은 남긴다 */
    empty() { clear(); fs.rmSync(old, { recursive: true, force: true }); },
    /** 공간을 만들거나(id 없이) 이름을 바꾼다. 안 되면 까닭을 던진다 */
    name(text, id) {
      const name = tidyName(text), l = places(); if (!name) throw new Error('공간 이름을 적어 주세요.'); if (l.some((p) => p.name === name && p.id !== id)) throw new Error('같은 이름의 공간이 이미 있어요.');
      if (id) { const p = l.find((x) => x.id === id); if (!p) throw new Error('그 공간이 없어요.'); p.name = name; write(l); return p; }
      if (l.length >= MANY) throw new Error(`공간은 ${MANY}개까지 만들 수 있어요.`); const p = { id: 'p' + randomBytes(5).toString('hex'), name }; write([...l, p]); return p;
    },
    /** 공간과 그 안의 방을 지운다. 쓰던 방이 지워지면 남은 방 가운데 가장 새 것을 쓴다 */
    close(id) {
      const l = places(); if (!l.some((p) => p.id === id)) throw new Error('그 공간이 없어요.'); if (l.length < 2) throw new Error('마지막 공간은 지울 수 없어요. 이름을 바꿔서 써 주세요.');
      const mine = placeOf(rooms, l) === id, gone = past().filter((n) => placeOf(at(n), l) === id); for (const n of gone) fs.rmSync(at(n), { recursive: true, force: true }); if (mine) clear(); write(l.filter((p) => p.id !== id)); if (mine) { const next = past()[0]; if (next) use(next); }
    },
  };
}
