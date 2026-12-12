import { Box3, Ray, Vector3 } from 'three';

export type ReplayCameraPose = { position: Vector3; target: Vector3 };

export function replayCameraPose(board: ReplayCameraPose, subjects: Vector3[], blockers: Box3[], fov: number, aspect: number, wide = false): ReplayCameraPose {
  if (!subjects.length) return board;
  const bounds = new Box3().setFromPoints(subjects);
  const target = wide ? board.target : bounds.getCenter(new Vector3()).add(new Vector3(0, 1.15, 0));
  const boardOffset = board.position.clone().sub(board.target);
  const yaw = Math.atan2(boardOffset.x, boardOffset.z);
  const normalPitch = Math.atan2(boardOffset.y, Math.hypot(boardOffset.x, boardOffset.z));
  const spread = bounds.getSize(new Vector3()).length();
  const verticalTangent = Math.tan(fov * Math.PI / 360);
  const boardDistance = boardOffset.length();
  const closeDistance = Math.max(7, (spread / 2 + 1.8) / (verticalTangent * Math.min(1, aspect))) + spread * 0.25;
  const ray = new Ray();
  const hit = new Vector3();
  let best = board;
  let bestScore = Infinity;
  for (const pitch of [normalPitch, 1.05, 1.3]) {
    for (const offset of [0, 0.42, -0.42, 0.85, -0.85, 1.45, -1.45, Math.PI]) {
      const angle = yaw + offset;
      const horizontal = Math.cos(pitch);
      const direction = new Vector3(horizontal * Math.sin(angle), Math.sin(pitch), horizontal * Math.cos(angle));
      let distance = boardDistance;
      if (!wide) {
        const right = new Vector3(Math.cos(angle), 0, -Math.sin(angle));
        const up = direction.clone().cross(right);
        distance = closeDistance;
        for (const subject of subjects) {
          const relative = subject.clone().sub(target);
          // Reserve room above heads for the card names, including on raised terrain.
          for (const height of [0, 2.6]) {
            relative.y = subject.y - target.y + height;
            const verticalLimit = relative.dot(up) >= 0 ? .60 : .88;
            distance = Math.max(distance, relative.dot(direction) + Math.max(
              Math.abs(relative.dot(right)) / (verticalTangent * aspect * .78),
              Math.abs(relative.dot(up)) / (verticalTangent * verticalLimit),
            ));
          }
        }
        if (distance > boardDistance * .95) continue;
      }
      const position = target.clone().addScaledVector(direction, distance);
      let score = Math.abs(offset) + Math.abs(pitch - normalPitch) * 2;
      for (const subject of subjects) {
        for (const height of [0.55, 1.4]) {
          const point = subject.clone().add(new Vector3(0, height, 0));
          ray.origin.copy(position);
          ray.direction.copy(point).sub(position).normalize();
          const length = position.distanceTo(point);
          if (blockers.some(box => ray.intersectBox(box, hit) && position.distanceTo(hit) < length - 0.04)) score += 10;
        }
      }
      if (wide && score === 0) return board;
      if (score < bestScore) {
        bestScore = score;
        best = { position, target };
      }
    }
  }
  if (!wide && best === board) return replayCameraPose(board, subjects, blockers, fov, aspect, true);
  return best;
}
