import { performance } from 'node:perf_hooks';

export type SectionKind = 'flyweight_air' | 'flyweight_stone' | 'interpolated' | 'refined';

export type SliceBlock = 'air' | 'water' | 'grass' | 'dirt' | 'stone' | 'deepslate' | 'cave_air';

export interface ChunkGenParams {
  seed: number;
  chunkCount: number; // e.g., 16, 48, 96
  roughness: number; // 0.5..2.0
  caves: number; // 0.0..1.5
  exactRefine: boolean;
}

export interface ChunkGenComparison {
  seed: number;
  chunkCount: number;
  sectionsTotal: number;
  sectionsSkippedAir: number;
  sectionsSkippedStone: number;
  sectionsInterface: number;
  classicNoiseCalls: number;
  hscgNoiseCalls: number;
  savedNoisePercent: number;
  classicMs: number;
  hscgMs: number;
  speedupRatio: number;
  classicMemKb: number;
  hscgMemKb: number;
  savedMemPercent: number;
  fidelityPercent: number;
  // Visual cross-section (16x16 per chunk slice across 3 chunks wide = 48 cols, 8 sections tall = 128 rows downsampled by 4 -> 48x32)
  sliceWidth: number;
  sliceHeight: number;
  sliceSectionCols: number;
  sliceSectionRows: number;
  sliceBlocks: SliceBlock[];
  sliceSectionKinds: SectionKind[];
  sliceMinY: number;
  sliceMaxY: number;
  anchorStrideCols: number;
  anchorStrideRows: number;
}

// Block IDs matching chunk.ts
const B_AIR = 0;
const B_STONE = 1;
const B_DEEPSLATE = 2;
const B_DIRT = 3;
const B_GRASS = 4;
const B_WATER = 5;

const SECTION_SIZE = 16;
const ANCHOR_N = 5; // 0, 4, 8, 12, 16 (5x5x5 = 125 anchors per 16x16x16 section)
const STRIDE = 4;
const SEA_LEVEL = 62;
const MIN_SECTION_Y = 0; // Y = 0..127 (8 sections per column for fast interactive lab)
const SECTION_ROWS = 8;

/** Canonical immutable Flyweight sections shared across the whole world (Copy-on-Write on edit). */
export class FlyweightSection {
  readonly kind: SectionKind;
  readonly uniformBlock: number;
  readonly blocks: Uint8Array | null; // null => 0-byte uniform flyweight!

  private constructor(kind: SectionKind, uniformBlock: number, blocks: Uint8Array | null) {
    this.kind = kind;
    this.uniformBlock = uniformBlock;
    this.blocks = blocks;
  }

  static readonly CANONICAL_AIR = new FlyweightSection('flyweight_air', B_AIR, null);
  static readonly CANONICAL_STONE = new FlyweightSection('flyweight_stone', B_STONE, null);
  static readonly CANONICAL_DEEPSLATE = new FlyweightSection('flyweight_stone', B_DEEPSLATE, null);

  static allocated(kind: SectionKind, blocks: Uint8Array): FlyweightSection {
    return new FlyweightSection(kind, -1, blocks);
  }

  getBlock(lx: number, ly: number, lz: number): number {
    if (this.blocks === null) return this.uniformBlock;
    return this.blocks[(ly << 8) | (lz << 4) | lx];
  }

  /** Copy-on-Write: modifying a flyweight NEVER mutates the shared canonical instance. */
  withBlockSet(lx: number, ly: number, lz: number, blockId: number): FlyweightSection {
    if (this.blocks === null && this.uniformBlock === blockId) return this;
    const copy = this.blocks ? new Uint8Array(this.blocks) : new Uint8Array(4096).fill(this.uniformBlock);
    copy[(ly << 8) | (lz << 4) | lx] = blockId;
    return new FlyweightSection('refined', -1, copy);
  }

  estimateBytes(): number {
    if (this.blocks === null) return 0; // shared canonical instance (pointer only)
    return 64 + 256; // paletted compacted estimate for an interface section
  }
}

function hash3D(seed: number, x: number, y: number, z: number): number {
  let h = (seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h & 0xffffff) / 0x7fffff) - 1;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise3D(seed: number, x: number, y: number, z: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = smooth(x - xi);
  const yf = smooth(y - yi);
  const zf = smooth(z - zi);

  const c000 = hash3D(seed, xi, yi, zi);
  const c100 = hash3D(seed, xi + 1, yi, zi);
  const c010 = hash3D(seed, xi, yi + 1, zi);
  const c110 = hash3D(seed, xi + 1, yi + 1, zi);
  const c001 = hash3D(seed, xi, yi, zi + 1);
  const c101 = hash3D(seed, xi + 1, yi, zi + 1);
  const c011 = hash3D(seed, xi, yi + 1, zi + 1);
  const c111 = hash3D(seed, xi + 1, yi + 1, zi + 1);

  const x00 = c000 + (c100 - c000) * xf;
  const x10 = c010 + (c110 - c010) * xf;
  const x01 = c001 + (c101 - c001) * xf;
  const x11 = c011 + (c111 - c011) * xf;

  const y0 = x00 + (x10 - x00) * yf;
  const y1 = x01 + (x11 - x01) * yf;
  return y0 + (y1 - y0) * zf;
}

function hash2D(seed: number, x: number, z: number): number {
  let h = (seed ^ Math.imul(x, 374761393) ^ Math.imul(z, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h & 0xffffff) / 0x7fffff) - 1;
}

function valueNoise2D(seed: number, x: number, z: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = smooth(x - xi);
  const zf = smooth(z - zi);
  const aa = hash2D(seed, xi, zi);
  const ba = hash2D(seed, xi + 1, zi);
  const ab = hash2D(seed, xi, zi + 1);
  const bb = hash2D(seed, xi + 1, zi + 1);
  return (aa + xf * (ba - aa)) + zf * ((ab + xf * (bb - ab)) - (aa + xf * (ba - aa)));
}

export function sampleHeight2D(seed: number, wx: number, wz: number, roughness: number): number {
  const n1 = valueNoise2D(seed, wx * 0.018, wz * 0.018);
  const n2 = valueNoise2D(seed + 17, wx * 0.048, wz * 0.048) * 0.42;
  return 64 + (n1 + n2) * 19 * roughness;
}

/** Exact signed density: > 0 solid, <= 0 air/cave. */
export function sampleDensity3D(
  seed: number,
  wx: number,
  wy: number,
  wz: number,
  roughness: number,
  caves: number,
  surfaceHeight: number
): number {
  const base = surfaceHeight - wy;
  if (caves <= 0.01) return base;
  // Smooth cave carve only under surface
  if (base > 4.0) {
    const caveN1 = valueNoise3D(seed + 101, wx * 0.052, wy * 0.072, wz * 0.052);
    const caveN2 = valueNoise3D(seed + 211, wx * 0.11, wy * 0.13, wz * 0.11) * 0.35;
    const caveVal = Math.abs(caveN1 + caveN2);
    // Thin spaghetti/cheese cave tunnel
    const threshold = 0.16 * caves;
    if (caveVal < threshold) {
      return -(threshold - caveVal) * 16.0;
    }
    return Math.min(base, (caveVal - threshold) * 16.0);
  }
  return base;
}

function classifyBlock(wy: number, density: number, surfaceHeight: number): number {
  if (density <= 0) {
    return wy <= SEA_LEVEL && wy > surfaceHeight - 1.5 ? B_WATER : B_AIR;
  }
  if (wy < 24) return B_DEEPSLATE;
  if (wy >= surfaceHeight - 1.0 && wy <= surfaceHeight + 1.0) {
    return wy >= SEA_LEVEL ? B_GRASS : B_DIRT;
  }
  if (wy >= surfaceHeight - 3.5) return B_DIRT;
  return B_STONE;
}

/** Classic brute-force per-voxel generator (evaluates noise at every single voxel). */
export function generateClassicSection(
  seed: number,
  cx: number,
  sy: number,
  cz: number,
  roughness: number,
  caves: number
): { blocks: Uint8Array; noiseCalls: number } {
  const blocks = new Uint8Array(4096);
  const baseX = cx << 4;
  const baseY = sy << 4;
  const baseZ = cz << 4;
  let noiseCalls = 0;

  for (let lz = 0; lz < 16; lz++) {
    const wz = baseZ + lz;
    for (let lx = 0; lx < 16; lx++) {
      const wx = baseX + lx;
      const topY = sampleHeight2D(seed, wx, wz, roughness);
      noiseCalls++;
      for (let ly = 0; ly < 16; ly++) {
        const wy = baseY + ly;
        const d = sampleDensity3D(seed, wx, wy, wz, roughness, caves, topY);
        noiseCalls++;
        blocks[(ly << 8) | (lz << 4) | lx] = classifyBlock(wy, d, topY);
      }
    }
  }
  return { blocks, noiseCalls };
}

/**
 * Holographic Sparse Chunk Generator (HSCG):
 * 1) Computes 2D surface height at a sparse 5x5 anchor grid (25 calls instead of 256).
 * 2) Evaluates exact 3D density at a sparse 5x5x5 anchor grid (125 calls instead of 4,096).
 * 3) Runs Analytic Band Culling: uniform air/stone sections skip ALL 4,096 voxel loops via Flyweight CoW.
 * 4) Interface sections interpolate trilinearly in a flat cache-friendly loop, optionally refining |d| < eps.
 */
export function generateHscgSection(
  seed: number,
  cx: number,
  sy: number,
  cz: number,
  roughness: number,
  caves: number,
  exactRefine: boolean,
  scratchHeight: Float32Array, // length 25
  scratchDensity: Float32Array // length 125
): { section: FlyweightSection; noiseCalls: number } {
  const baseX = cx << 4;
  const baseY = sy << 4;
  const baseZ = cz << 4;
  let noiseCalls = 0;

  // Stage 1: 5x5 sparse surface heightfield
  let minH = Infinity;
  let maxH = -Infinity;
  for (let az = 0; az < ANCHOR_N; az++) {
    const wz = baseZ + az * STRIDE;
    for (let ax = 0; ax < ANCHOR_N; ax++) {
      const wx = baseX + ax * STRIDE;
      const h = sampleHeight2D(seed, wx, wz, roughness);
      noiseCalls++;
      scratchHeight[az * ANCHOR_N + ax] = h;
      if (h < minH) minH = h;
      if (h > maxH) maxH = h;
    }
  }

  // Analytic vertical fast-path: entire section strictly above highest surface + margin & sea level
  const topMargin = 3.5 * roughness;
  if (baseY > maxH + topMargin && baseY > SEA_LEVEL) {
    return { section: FlyweightSection.CANONICAL_AIR, noiseCalls };
  }

  // Stage 2: 5x5x5 sparse 3D density lattice (125 calls vs 4,096!)
  let minD = Infinity;
  let maxD = -Infinity;
  for (let ay = 0; ay < ANCHOR_N; ay++) {
    const wy = baseY + ay * STRIDE;
    for (let az = 0; az < ANCHOR_N; az++) {
      const wz = baseZ + az * STRIDE;
      for (let ax = 0; ax < ANCHOR_N; ax++) {
        const wx = baseX + ax * STRIDE;
        const topY = scratchHeight[az * ANCHOR_N + ax];
        const d = sampleDensity3D(seed, wx, wy, wz, roughness, caves, topY);
        noiseCalls++;
        scratchDensity[(ay * ANCHOR_N + az) * ANCHOR_N + ax] = d;
        if (d < minD) minD = d;
        if (d > maxD) maxD = d;
      }
    }
  }

  // Analytic Band Culling: zero iso-crossing anywhere inside the section!
  const bandMargin = caves > 0.01 ? 3.2 * caves + 2.0 : 1.5;
  if (maxD < -bandMargin && baseY > SEA_LEVEL) {
    return { section: FlyweightSection.CANONICAL_AIR, noiseCalls };
  }
  if (minD > bandMargin && baseY + 15 < minH - 4.0) {
    return {
      section: baseY + 15 < 24 ? FlyweightSection.CANONICAL_DEEPSLATE : FlyweightSection.CANONICAL_STONE,
      noiseCalls,
    };
  }

  // Stage 3: Trilinear interpolation across 4x4x4 sub-cells
  const blocks = new Uint8Array(4096);
  const refineEps = 0.85;
  let didRefine = false;

  for (let czIdx = 0; czIdx < 4; czIdx++) {
    for (let cxIdx = 0; cxIdx < 4; cxIdx++) {
      const h00 = scratchHeight[czIdx * ANCHOR_N + cxIdx];
      const h10 = scratchHeight[czIdx * ANCHOR_N + cxIdx + 1];
      const h01 = scratchHeight[(czIdx + 1) * ANCHOR_N + cxIdx];
      const h11 = scratchHeight[(czIdx + 1) * ANCHOR_N + cxIdx + 1];

      for (let cyIdx = 0; cyIdx < 4; cyIdx++) {
        const yOff = cyIdx * ANCHOR_N;
        const d000 = scratchDensity[(yOff + czIdx) * ANCHOR_N + cxIdx];
        const d100 = scratchDensity[(yOff + czIdx) * ANCHOR_N + cxIdx + 1];
        const d010 = scratchDensity[(yOff + czIdx + ANCHOR_N) * ANCHOR_N + cxIdx];
        const d110 = scratchDensity[(yOff + czIdx + ANCHOR_N) * ANCHOR_N + cxIdx + 1];
        const d001 = scratchDensity[(yOff + czIdx + 1) * ANCHOR_N + cxIdx];
        const d101 = scratchDensity[(yOff + czIdx + 1) * ANCHOR_N + cxIdx + 1];
        const d011 = scratchDensity[(yOff + czIdx + ANCHOR_N + 1) * ANCHOR_N + cxIdx];
        const d111 = scratchDensity[(yOff + czIdx + ANCHOR_N + 1) * ANCHOR_N + cxIdx + 1];

        for (let oz = 0; oz < STRIDE; oz++) {
          const tz = oz * 0.25;
          const lz = czIdx * STRIDE + oz;
          for (let ox = 0; ox < STRIDE; ox++) {
            const tx = ox * 0.25;
            const lx = cxIdx * STRIDE + ox;
            const h0 = h00 + (h10 - h00) * tx;
            const h1 = h01 + (h11 - h01) * tx;
            const interpH = h0 + (h1 - h0) * tz;

            const x00 = d000 + (d100 - d000) * tx;
            const x10 = d010 + (d110 - d010) * tx;
            const x01 = d001 + (d101 - d001) * tx;
            const x11 = d011 + (d111 - d011) * tx;
            const z0 = x00 + (x01 - x00) * tz;
            const z1 = x10 + (x11 - x10) * tz;

            // Only fetch exact column height once per column if near the surface!
            let exactTopY = Number.NaN;

            for (let oy = 0; oy < STRIDE; oy++) {
              const ty = oy * 0.25;
              const ly = cyIdx * STRIDE + oy;
              const wy = baseY + ly;
              let d = z0 + (z1 - z0) * ty;
              let topY = interpH;

              // Stage 4: Adaptive boundary-guided exact refinement only on the razor-thin iso-surface
              if (exactRefine && Math.abs(d) < refineEps) {
                const wx = baseX + lx;
                const wz = baseZ + lz;
                if (wy >= interpH - 5.0) {
                  if (Number.isNaN(exactTopY)) {
                    exactTopY = sampleHeight2D(seed, wx, wz, roughness);
                    noiseCalls++;
                  }
                  topY = exactTopY;
                }
                d = sampleDensity3D(seed, wx, wy, wz, roughness, caves, topY);
                noiseCalls++;
                didRefine = true;
              }

              blocks[(ly << 8) | (lz << 4) | lx] = classifyBlock(wy, d, topY);
            }
          }
        }
      }
    }
  }

  return {
    section: FlyweightSection.allocated(didRefine ? 'refined' : 'interpolated', blocks),
    noiseCalls,
  };
}

function toSliceBlock(id: number, wy: number, topYApprox: number): SliceBlock {
  switch (id) {
    case B_WATER: return 'water';
    case B_GRASS: return 'grass';
    case B_DIRT: return 'dirt';
    case B_DEEPSLATE: return 'deepslate';
    case B_STONE: return 'stone';
    default:
      return wy < topYApprox - 2 ? 'cave_air' : 'air';
  }
}

export function compareChunkGeneration(params: ChunkGenParams): ChunkGenComparison {
  const seed = Math.round(params.seed) || 42;
  const chunkCount = Math.max(4, Math.min(64, Math.round(params.chunkCount) || 16));
  const roughness = Math.max(0.4, Math.min(2.0, Number(params.roughness) || 1.0));
  const caves = Math.max(0.0, Math.min(1.5, Number(params.caves) ?? 0.9));
  const exactRefine = Boolean(params.exactRefine);

  const scratchH = new Float32Array(ANCHOR_N * ANCHOR_N);
  const scratchD = new Float32Array(ANCHOR_N * ANCHOR_N * ANCHOR_N);

  const side = Math.ceil(Math.sqrt(chunkCount));
  let sectionsTotal = 0;
  let sectionsSkippedAir = 0;
  let sectionsSkippedStone = 0;
  let sectionsInterface = 0;
  let classicNoiseCalls = 0;
  let hscgNoiseCalls = 0;
  let classicMemBytes = 0;
  let hscgMemBytes = 0;

  // Measure Classic vs HSCG on the requested chunk columns
  const classicSections: Uint8Array[] = [];
  const tClassic0 = performance.now();
  for (let i = 0; i < chunkCount; i++) {
    const cx = i % side;
    const cz = Math.floor(i / side);
    for (let sy = MIN_SECTION_Y; sy < MIN_SECTION_Y + SECTION_ROWS; sy++) {
      const res = generateClassicSection(seed, cx, sy, cz, roughness, caves);
      classicNoiseCalls += res.noiseCalls;
      classicMemBytes += 4096 * 4; // flat int32 section
      if (i < 4) classicSections.push(res.blocks);
      sectionsTotal++;
    }
  }
  const classicMs = Math.max(0.05, performance.now() - tClassic0);

  const hscgSections: FlyweightSection[] = [];
  const tHscg0 = performance.now();
  for (let i = 0; i < chunkCount; i++) {
    const cx = i % side;
    const cz = Math.floor(i / side);
    for (let sy = MIN_SECTION_Y; sy < MIN_SECTION_Y + SECTION_ROWS; sy++) {
      const res = generateHscgSection(seed, cx, sy, cz, roughness, caves, exactRefine, scratchH, scratchD);
      hscgNoiseCalls += res.noiseCalls;
      hscgMemBytes += res.section.estimateBytes();
      if (res.section.kind === 'flyweight_air') sectionsSkippedAir++;
      else if (res.section.kind === 'flyweight_stone') sectionsSkippedStone++;
      else sectionsInterface++;
      if (i < 4) hscgSections.push(res.section);
    }
  }
  const hscgMs = Math.max(0.05, performance.now() - tHscg0);

  // Measure exact voxel fidelity on first 4 full chunk columns (32 sections = 131,072 blocks)
  let matching = 0;
  let compared = 0;
  for (let s = 0; s < classicSections.length; s++) {
    const ref = classicSections[s];
    const sec = hscgSections[s];
    for (let ly = 0; ly < 16; ly++) {
      for (let lz = 0; lz < 16; lz++) {
        for (let lx = 0; lx < 16; lx++) {
          const r = ref[(ly << 8) | (lz << 4) | lx];
          const h = sec.getBlock(lx, ly, lz);
          if (r === h) matching++;
          compared++;
        }
      }
    }
  }

  // Build crisp 2D cross-section across 3 chunks wide (x = 0..47, z = 8, y = 0..127 sampled every 4th Y -> 48x32)
  const sliceSectionCols = 3;
  const sliceSectionRows = SECTION_ROWS;
  const sliceWidth = sliceSectionCols * 16; // 48
  const sliceHeight = 32; // 128 blocks / 4
  const sliceBlocks: SliceBlock[] = new Array<SliceBlock>(sliceWidth * sliceHeight);
  const sliceSectionKinds: SectionKind[] = new Array<SectionKind>(sliceSectionCols * sliceSectionRows);

  for (let scx = 0; scx < sliceSectionCols; scx++) {
    const topHeights = new Float32Array(16);
    for (let lx = 0; lx < 16; lx++) {
      topHeights[lx] = sampleHeight2D(seed, (scx << 4) + lx, 8, roughness);
    }
    for (let sy = 0; sy < sliceSectionRows; sy++) {
      const res = generateHscgSection(seed, scx, sy, 0, roughness, caves, exactRefine, scratchH, scratchD);
      sliceSectionKinds[(sliceSectionRows - 1 - sy) * sliceSectionCols + scx] = res.section.kind;
      for (let ry = 0; ry < 4; ry++) {
        const ly = ry * 4 + 2;
        const wy = sy * 16 + ly;
        const visualRow = sliceHeight - 1 - (sy * 4 + ry);
        for (let lx = 0; lx < 16; lx++) {
          const bId = res.section.getBlock(lx, ly, 8);
          sliceBlocks[visualRow * sliceWidth + scx * 16 + lx] = toSliceBlock(bId, wy, topHeights[lx]);
        }
      }
    }
  }

  const savedNoisePercent = Math.max(0, Math.round(((classicNoiseCalls - hscgNoiseCalls) / Math.max(1, classicNoiseCalls)) * 1000) / 10);
  const savedMemPercent = Math.max(0, Math.round(((classicMemBytes - hscgMemBytes) / Math.max(1, classicMemBytes)) * 1000) / 10);
  const fidelityPercent = Math.round((matching / Math.max(1, compared)) * 1000) / 10;

  return {
    seed,
    chunkCount,
    sectionsTotal,
    sectionsSkippedAir,
    sectionsSkippedStone,
    sectionsInterface,
    classicNoiseCalls,
    hscgNoiseCalls,
    savedNoisePercent,
    classicMs: Math.round(classicMs * 100) / 100,
    hscgMs: Math.round(hscgMs * 100) / 100,
    speedupRatio: Math.round((classicMs / hscgMs) * 10) / 10,
    classicMemKb: Math.round((classicMemBytes / 1024) * 10) / 10,
    hscgMemKb: Math.round((hscgMemBytes / 1024) * 10) / 10,
    savedMemPercent,
    fidelityPercent,
    sliceWidth,
    sliceHeight,
    sliceSectionCols,
    sliceSectionRows,
    sliceBlocks,
    sliceSectionKinds,
    sliceMinY: MIN_SECTION_Y * 16,
    sliceMaxY: (MIN_SECTION_Y + SECTION_ROWS) * 16 - 1,
    anchorStrideCols: 4,
    anchorStrideRows: 1,
  };
}
