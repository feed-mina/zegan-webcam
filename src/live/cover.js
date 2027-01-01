/* 잠깐 가리기: 방과 캐릭터 대신 보여 주는 안내 한 장. 그림판 안에 그리므로 방송에도 그대로 나간다. 점 세 개가 움직여서 방송이 멈춘 것으로 보이지 않는다. */
import * as THREE from 'three';
const W = 1280, H = 720;

export function createCover({ title = '잠깐 쉬고 있어요', note = '곧 돌아올게요' } = {}) {
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), paper = document.createElement('canvas'); paper.width = W; paper.height = H;
  const ink = paper.getContext('2d'), map = new THREE.CanvasTexture(paper); map.colorSpace = THREE.SRGBColorSpace; map.generateMipmaps = false; map.minFilter = THREE.LinearFilter; scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map, toneMapped: false }))); let painted = '';
  return {
    /** page: 테마의 화면 색 (bg, ink, accent) */
    draw(renderer, t, page) {
      const step = Math.floor(t * 2) % 4, key = step + page.bg + page.ink; if (key !== painted) {
        painted = key; ink.fillStyle = page.bg; ink.fillRect(0, 0, W, H); ink.fillStyle = page.ink; ink.textAlign = 'center'; ink.font = '700 64px "Apple SD Gothic Neo","Malgun Gothic",sans-serif'; ink.fillText(title, W / 2, H / 2 - 10); ink.font = '400 32px "Apple SD Gothic Neo","Malgun Gothic",sans-serif'; ink.fillText(note, W / 2, H / 2 + 52);
        for (let i = 0; i < 3; i++) { ink.globalAlpha = i < step ? 1 : 0.25; ink.fillStyle = page.accent; ink.beginPath(); ink.arc(W / 2 + (i - 1) * 36, H / 2 + 112, 9, 0, 7); ink.fill(); } ink.globalAlpha = 1; map.needsUpdate = true;
      }
      renderer.render(scene, camera);
    },
  };
}
