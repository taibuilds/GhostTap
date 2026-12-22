import { CliError } from './client.js';

export const tap = ([x, y], holdMs = 60) => [[[x, y, 0], [x, y, holdMs]]];

export const drag = ([x1, y1], [x2, y2], durationMs = 300) => [[[x1, y1, 0], [x2, y2, durationMs]]];

const DIRECTIONS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const SWIPE_LENGTH = 0.5;

export function swipe(direction, { width, height }, durationMs) {
  const vector = DIRECTIONS[direction];
  if (!vector) throw new CliError(`Swipe up, down, left or right, or give x1 y1 x2 y2. Got "${direction}"`);
  const offset = [(vector[0] * width * SWIPE_LENGTH) / 2, (vector[1] * height * SWIPE_LENGTH) / 2];
  const center = [width / 2, height / 2];
  return drag(
    [center[0] - offset[0], center[1] - offset[1]],
    [center[0] + offset[0], center[1] + offset[1]],
    durationMs
  );
}
