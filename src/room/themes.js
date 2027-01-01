/* 방의 크기, 부분 이름표, 테마 표. 방이나 분위기를 바꿀 때는 이 파일만 고친다 */

/** 방 치수 (미터). 벽과 바닥이 이 값에 맞춰진다. 가구 자리는 room.js 에서 따로 옮긴다 */
export const ROOM = { w: 4.2, d: 3.6, h: 2.4 };

/** 방의 모든 물건은 아래 부분 중 하나에 속한다 */
export const PARTS = {
  wall: '벽', floor: '바닥', trim: '창틀과 몰딩', wood: '나무 가구', soft: '이불과 커튼',
  cushion: '쿠션과 의자', rug: '러그', metal: '금속과 전자기기', plant: '식물', lamp: '조명', chara: '캐릭터'
};

/** 테마마다 부분의 색, 빛, 화면 색을 정한다. self 는 3D 나가 스스로 내는 빛(1 이면 그대로, 어두운 테마일수록 작게). 빛은 [색, 밝기], hemi 는 [위쪽 색, 아래쪽 색, 밝기] */
export const THEMES = {
  cozy: {
    name: '포근한 낮', mood: '햇살이 드는 따뜻한 오후',
    page: { bg: '#f0cfa6', ink: '#3b2417', panel: '#fff8ee', accent: '#b9472f', on: '#ffffff' },
    parts: { wall: '#f6dfc0', floor: '#c98f5a', trim: '#fffaf0', wood: '#b87440', soft: '#fff1dc', cushion: '#d9664a', rug: '#e9a65b', metal: '#5b4a40', plant: '#6f9a4a', lamp: '#ffd08a' },
    self: 1, glow: 0.5, hemi: ['#fff3df', '#b98256', 1.7], key: ['#ffe2b0', 2.3], lampLight: ['#ffb765', 3], strip: ['#ffb765', 0], patch: ['#ffe3a1', 0.5]
  },
  neon: {
    name: '네온 밤', mood: '도시 불빛이 번지는 늦은 밤',
    page: { bg: '#170f33', ink: '#f4eeff', panel: '#2b1d57', accent: '#ff4fa3', on: '#1b0a24' },
    parts: { wall: '#4a3a8c', floor: '#3a2d66', trim: '#7d6bd0', wood: '#5a4596', soft: '#6a4fd0', cushion: '#ff4fa3', rug: '#2fb9d6', metal: '#1d1738', plant: '#2fae9c', lamp: '#ff7ac0' },
    self: 0.45, glow: 1.6, hemi: ['#a090ff', '#4a2a80', 2.2], key: ['#a9b4ff', 1.1], lampLight: ['#ff5fb0', 9], strip: ['#28d7ff', 11], patch: ['#7aa0ff', 0.16]
  },
  forest: {
    name: '숲속 아침', mood: '이슬이 마르기 전의 숲',
    page: { bg: '#b9cf9a', ink: '#1d3020', panel: '#f3f7e4', accent: '#2f6b3c', on: '#ffffff' },
    parts: { wall: '#a9c08a', floor: '#8a6a48', trim: '#efe8cf', wood: '#7a5636', soft: '#e6edcf', cushion: '#e2b23f', rug: '#5e8f4e', metal: '#4b4a3a', plant: '#3f8a3f', lamp: '#fff0a8' },
    self: 0.9, glow: 0.8, hemi: ['#eef8d8', '#5d6b3a', 1.6], key: ['#fff2c0', 1.9], lampLight: ['#ffe08a', 3], strip: ['#c8ff8a', 0], patch: ['#f4ffb8', 0.4]
  }
};

/**
 * 한자리에서 앞을 보는 테마. 방(room.js) 대신 서재(study.js)를 쓰므로 부분의 색이 없다.
 * 빛은 [색, 밝기]. key 는 얼굴을 비추는 앞쪽 빛, fire 는 벽난로, moon 은 창밖 달, candle 은 책상의 초, rim 은 캐릭터 어깨에 묻는 불빛이다
 */
export const SEATS = {
  wizard: {
    name: '마법사 서재', mood: '벽난로 앞에 촛불과 책이 떠다니는 밤',
    page: { bg: '#1d110b', ink: '#fbeed8', panel: '#3a2418', accent: '#e8a33d', on: '#24140a' },
    self: 0.55, gold: '#ffcf5a', hemi: ['#8f97b8', '#4a2c1c', 0.35], key: ['#ffe3c4', 0.5], fire: ['#ff7d38', 6.5], moon: ['#9db8ff', 4], candle: ['#ffb060', 1.6], rim: ['#ff8a3c', 1.3]
  }
};

/** 폰으로 찍은 진짜 방 (scan.js). 색은 사진에서 오므로 화면 색과, 캐릭터가 받는 빛만 정한다 */
export const SCANS = {
  myroom: {
    name: '내 방', mood: '폰으로 찍은 진짜 내 방',
    page: { bg: '#d9dde3', ink: '#1f2933', panel: '#f8fafc', accent: '#2b5f8f', on: '#ffffff' },
    self: 0.9, hemi: ['#ffffff', '#b8a898', 1.9], key: ['#fff4e4', 1.6]
  }
};
