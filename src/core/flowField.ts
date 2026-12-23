/**
 * Real benchmark & visualization engine comparing:
 *   - Vanilla/Paper style: M separate A* pathfinding searches (one per mob)
 *   - KvantCore Shared Flow Field: 1 BFS vector field centered on player + O(1) lookups per mob
 */

export interface GridPoint {
  x: number;
  y: number;
}

export interface FlowFieldComparison {
  width: number;
  height: number;
  mobCount: number;
  target: GridPoint;
  walls: boolean[];
  mobs: GridPoint[];
  /** Direction vector (-1, 0, 1) per cell pointing toward target */
  dirX: number[];
  dirY: number[];
  /** Distance from target (-1 = unreachable / wall) */
  dist: number[];
  /** Sample traced paths from the first few mobs following the Flow Field */
  samplePaths: GridPoint[][];
  /** Measured work comparison */
  aStarSearches: number;
  aStarNodeVisits: number;
  aStarMs: number;
  flowBfsBuilds: number;
  flowNodeVisits: number;
  flowLookupOps: number;
  flowMs: number;
  savedVisitsPercent: number;
  speedupRatio: number;
  reachableMobs: number;
}

const DIRS_X = [1, -1, 0, 0];
const DIRS_Y = [0, 0, 1, -1];

function runSingleAStar(
  width: number,
  height: number,
  walls: boolean[],
  start: GridPoint,
  goal: GridPoint
): { found: boolean; visited: number } {
  const total = width * height;
  const gScore = new Int32Array(total).fill(1e9);
  const fScore = new Int32Array(total).fill(1e9);
  const closed = new Uint8Array(total);
  const inOpen = new Uint8Array(total);

  const startIdx = start.y * width + start.x;
  const goalIdx = goal.y * width + goal.x;
  if (walls[startIdx] || walls[goalIdx]) {
    return { found: false, visited: 0 };
  }

  gScore[startIdx] = 0;
  fScore[startIdx] = Math.abs(goal.x - start.x) + Math.abs(goal.y - start.y);
  const open: number[] = [startIdx];
  inOpen[startIdx] = 1;

  let visited = 0;
  while (open.length > 0) {
    // Pick node with lowest fScore
    let bestPos = 0;
    let bestIdx = open[0];
    let bestF = fScore[bestIdx];
    for (let i = 1; i < open.length; i++) {
      const idx = open[i];
      if (fScore[idx] < bestF) {
        bestF = fScore[idx];
        bestIdx = idx;
        bestPos = i;
      }
    }
    open.splice(bestPos, 1);
    inOpen[bestIdx] = 0;

    if (closed[bestIdx]) continue;
    closed[bestIdx] = 1;
    visited++;

    if (bestIdx === goalIdx) {
      return { found: true, visited };
    }

    const cy = Math.floor(bestIdx / width);
    const cx = bestIdx - cy * width;
    const tentativeG = gScore[bestIdx] + 1;

    for (let d = 0; d < 4; d++) {
      const nx = cx + DIRS_X[d];
      const ny = cy + DIRS_Y[d];
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const nIdx = ny * width + nx;
      if (walls[nIdx] || closed[nIdx]) continue;
      if (tentativeG < gScore[nIdx]) {
        gScore[nIdx] = tentativeG;
        fScore[nIdx] = tentativeG + Math.abs(goal.x - nx) + Math.abs(goal.y - ny);
        if (!inOpen[nIdx]) {
          open.push(nIdx);
          inOpen[nIdx] = 1;
        }
      }
    }
  }
  return { found: false, visited };
}

export function buildSharedFlowField(
  width: number,
  height: number,
  walls: boolean[],
  target: GridPoint
): { dist: number[]; dirX: number[]; dirY: number[]; visited: number } {
  const total = width * height;
  const dist = new Array<number>(total).fill(-1);
  const dirX = new Array<number>(total).fill(0);
  const dirY = new Array<number>(total).fill(0);

  const goalIdx = target.y * width + target.x;
  if (target.x < 0 || target.x >= width || target.y < 0 || target.y >= height || walls[goalIdx]) {
    return { dist, dirX, dirY, visited: 0 };
  }

  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  dist[goalIdx] = 0;
  queue[tail++] = goalIdx;
  let visited = 0;

  while (head < tail) {
    const cur = queue[head++];
    visited++;
    const cy = Math.floor(cur / width);
    const cx = cur - cy * width;
    const nextDist = dist[cur] + 1;

    for (let d = 0; d < 4; d++) {
      const nx = cx + DIRS_X[d];
      const ny = cy + DIRS_Y[d];
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const nIdx = ny * width + nx;
      if (walls[nIdx] || dist[nIdx] !== -1) continue;
      dist[nIdx] = nextDist;
      dirX[nIdx] = cx - nx;
      dirY[nIdx] = cy - ny;
      queue[tail++] = nIdx;
    }
  }
  return { dist, dirX, dirY, visited };
}

export function comparePathfinding(
  width: number,
  height: number,
  walls: boolean[],
  target: GridPoint,
  mobCount: number
): FlowFieldComparison {
  const total = width * height;
  const safeWalls = Array.from({ length: total }, (_, i) => Boolean(walls[i]));
  safeWalls[target.y * width + target.x] = false;

  // Pick deterministic spread of walkable mob starting points far enough from target
  const candidates: GridPoint[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (safeWalls[idx]) continue;
      const md = Math.abs(x - target.x) + Math.abs(y - target.y);
      if (md >= 4) candidates.push({ x, y });
    }
  }

  const mobs: GridPoint[] = [];
  const count = Math.max(1, Math.min(200, Math.round(mobCount)));
  if (candidates.length > 0) {
    for (let i = 0; i < count; i++) {
      // Deterministic scatter around candidate list (allows stacking in horde mode)
      const pick = candidates[(i * 17 + Math.floor(i / 5) * 3) % candidates.length];
      mobs.push(pick);
    }
  }

  // 1. Measure vanilla/Paper-style: separate A* per mob
  const t0 = performance.now();
  let aStarNodeVisits = 0;
  for (const mob of mobs) {
    const res = runSingleAStar(width, height, safeWalls, mob, target);
    aStarNodeVisits += res.visited;
  }
  const aStarMs = Math.max(0.001, performance.now() - t0);

  // 2. Measure KvantCore Shared Flow Field: 1 BFS + O(1) lookup per mob
  const t1 = performance.now();
  const field = buildSharedFlowField(width, height, safeWalls, target);
  let flowLookupOps = 0;
  let reachableMobs = 0;
  for (const mob of mobs) {
    const idx = mob.y * width + mob.x;
    flowLookupOps++;
    if (field.dist[idx] >= 0) reachableMobs++;
  }
  const flowMs = Math.max(0.001, performance.now() - t1);

  // Trace first 5 sample mob routes using only O(1) lookups
  const samplePaths: GridPoint[][] = [];
  for (let i = 0; i < Math.min(5, mobs.length); i++) {
    const start = mobs[i];
    const path: GridPoint[] = [start];
    let cx = start.x;
    let cy = start.y;
    for (let step = 0; step < width * height; step++) {
      const idx = cy * width + cx;
      if (field.dist[idx] <= 0) break;
      const dx = field.dirX[idx];
      const dy = field.dirY[idx];
      if (dx === 0 && dy === 0) break;
      cx += dx;
      cy += dy;
      path.push({ x: cx, y: cy });
    }
    if (path.length > 1) samplePaths.push(path);
  }

  const totalFlowWork = field.visited + flowLookupOps;
  const savedVisitsPercent =
    aStarNodeVisits > 0
      ? Math.max(0, ((aStarNodeVisits - totalFlowWork) / aStarNodeVisits) * 100)
      : 0;
  const speedupRatio = totalFlowWork > 0 ? aStarNodeVisits / totalFlowWork : 1;

  return {
    width,
    height,
    mobCount: mobs.length,
    target,
    walls: safeWalls,
    mobs,
    dirX: field.dirX,
    dirY: field.dirY,
    dist: field.dist,
    samplePaths,
    aStarSearches: mobs.length,
    aStarNodeVisits,
    aStarMs: Number(aStarMs.toFixed(3)),
    flowBfsBuilds: 1,
    flowNodeVisits: field.visited,
    flowLookupOps,
    flowMs: Number(flowMs.toFixed(3)),
    savedVisitsPercent: Number(savedVisitsPercent.toFixed(1)),
    speedupRatio: Number(speedupRatio.toFixed(2)),
    reachableMobs,
  };
}

export function createDefaultFlowArena(width = 18, height = 10): { walls: boolean[]; target: GridPoint } {
  const walls = new Array<boolean>(width * height).fill(false);
  // Two staggered walls to demonstrate real obstacle avoidance around corners
  for (let y = 1; y <= 6; y++) {
    walls[y * width + 7] = true;
  }
  for (let y = 3; y <= 8; y++) {
    walls[y * width + 12] = true;
  }
  return { walls, target: { x: 15, y: 4 } };
}
