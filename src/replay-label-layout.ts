type ReplayLabel = { x: number; bottom: number; width: number; height: number };

const GUTTER = 12;
const GAP = 8;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Keep the two combat labels inside the board even while the camera is moving. */
export function layoutReplayLabels(labels: ReplayLabel[], viewportWidth: number, viewportHeight: number, headerBottom: number) {
  const upper = Math.max(GUTTER, headerBottom + GAP);
  const lower = viewportHeight - GUTTER;
  const positions = labels.map(label => ({
    x: clamp(label.x, GUTTER + label.width / 2, viewportWidth - GUTTER - label.width / 2),
    bottom: clamp(label.bottom, upper + label.height, lower),
  }));
  if (labels.length !== 2) return positions;
  const [first, second] = positions;
  const [a, b] = labels;
  const horizontalClearance = (a.width + b.width) / 2 + GAP;
  const overlaps = Math.abs(first.x - second.x) < horizontalClearance
    && first.bottom > second.bottom - b.height - GAP && second.bottom > first.bottom - a.height - GAP;
  if (!overlaps) return positions;

  const [left, right] = first.x <= second.x ? [0, 1] : [1, 0];
  if (a.width + b.width + GAP <= viewportWidth - 2 * GUTTER) {
    const midpoint = (first.x + second.x) / 2;
    positions[left].x = clamp(midpoint - horizontalClearance / 2, GUTTER + labels[left].width / 2,
      viewportWidth - GUTTER - labels[right].width / 2 - horizontalClearance);
    positions[right].x = positions[left].x + horizontalClearance;
  } else {
    const [top, bottom] = a.bottom <= b.bottom ? [0, 1] : [1, 0];
    positions[top].bottom = clamp(positions[top].bottom, upper + labels[top].height,
      lower - GAP - labels[bottom].height);
    positions[bottom].bottom = positions[top].bottom + GAP + labels[bottom].height;
  }
  return positions;
}
