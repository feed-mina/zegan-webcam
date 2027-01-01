/* 인식 프로그램(MediaPipe)의 답을 이 프로젝트가 쓰는 모양으로 바꾼다. 아무도 못 찾았으면 null 이다 */
export const faceOf = (r) => {
  const shapes = r.faceBlendshapes?.[0]; if (!shapes) return null;
  return { blendshapes: Object.fromEntries(shapes.categories.map((c) => [c.categoryName, c.score])), matrix: r.facialTransformationMatrixes?.[0]?.data || null, landmarks: r.faceLandmarks?.[0] || null };
};
export const poseOf = (r) => (r.landmarks?.[0] ? { landmarks: r.landmarks[0], worldLandmarks: r.worldLandmarks[0] } : null);
export const handsOf = (r) => { const sides = r.handedness || r.handednesses || []; return (r.landmarks || []).map((landmarks, i) => ({ landmarks, worldLandmarks: r.worldLandmarks[i], side: sides[i]?.[0]?.categoryName })); };
