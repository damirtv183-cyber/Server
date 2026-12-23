export const SECTION_VOLUME = 4096;
export const FLAT_INT32_BYTES = SECTION_VOLUME * 4; // 16,384 bytes

export const BLOCK_AIR = 0;
export const BLOCK_STONE = 1;
export const BLOCK_GRASS = 9;
export const BLOCK_DIRT = 10;
export const BLOCK_BEDROCK = 79;
export const BLOCK_WATER = 86;
export const SEA_LEVEL = 62;

/**
 * Точная TypeScript-реализация секции PalettedChunk (16x16x16) из KvantCore Java.
 */
export class PalettedChunk {
  private singleValue: number;
  private isSingle = true;
  private palette: number[] = [];
  private paletteSize = 0;
  private bitsPerEntry = 0;
  private data: BigUint64Array = new BigUint64Array(0);
  private nonAirCount: number;

  constructor(initialBlockState = BLOCK_AIR) {
    this.singleValue = initialBlockState;
    this.nonAirCount = initialBlockState === BLOCK_AIR ? 0 : SECTION_VOLUME;
  }

  get(x: number, y: number, z: number): number {
    if (this.isSingle) return this.singleValue;
    const index = ((y & 15) << 8) | ((z & 15) << 4) | (x & 15);
    const entriesPerLong = Math.floor(64 / this.bitsPerEntry);
    const longIndex = Math.floor(index / entriesPerLong);
    const bitOffset = BigInt((index % entriesPerLong) * this.bitsPerEntry);
    const mask = (1n << BigInt(this.bitsPerEntry)) - 1n;
    const paletteIdx = Number((this.data[longIndex] >> bitOffset) & mask);
    return this.palette[paletteIdx];
  }

  set(x: number, y: number, z: number, blockState: number): void {
    const prev = this.get(x, y, z);
    if (prev === blockState) return;
    if (this.isSingle) {
      this.promoteToIndirect(blockState);
    }
    const paletteIdx = this.findOrAddPalette(blockState);
    const index = ((y & 15) << 8) | ((z & 15) << 4) | (x & 15);
    const entriesPerLong = Math.floor(64 / this.bitsPerEntry);
    const longIndex = Math.floor(index / entriesPerLong);
    const bitOffset = BigInt((index % entriesPerLong) * this.bitsPerEntry);
    const mask = (1n << BigInt(this.bitsPerEntry)) - 1n;
    this.data[longIndex] = (this.data[longIndex] & ~(mask << bitOffset)) | (BigInt(paletteIdx) << bitOffset);

    if (prev === BLOCK_AIR && blockState !== BLOCK_AIR) this.nonAirCount++;
    else if (prev !== BLOCK_AIR && blockState === BLOCK_AIR) this.nonAirCount--;
  }

  private promoteToIndirect(newValue: number): void {
    this.isSingle = false;
    this.bitsPerEntry = 4;
    this.palette = new Array<number>(16).fill(0);
    this.palette[0] = this.singleValue;
    this.palette[1] = newValue;
    this.paletteSize = 2;
    const entriesPerLong = Math.floor(64 / this.bitsPerEntry);
    this.data = new BigUint64Array(Math.ceil(SECTION_VOLUME / entriesPerLong));
  }

  private findOrAddPalette(blockState: number): number {
    for (let i = 0; i < this.paletteSize; i++) {
      if (this.palette[i] === blockState) return i;
    }
    if (this.paletteSize === this.palette.length) {
      this.resize(this.bitsPerEntry + 1);
    }
    const idx = this.paletteSize++;
    this.palette[idx] = blockState;
    return idx;
  }

  private resize(newBits: number): void {
    const oldBits = this.bitsPerEntry;
    const oldData = this.data;
    const oldPerLong = Math.floor(64 / oldBits);
    const oldMask = (1n << BigInt(oldBits)) - 1n;

    const newPerLong = Math.floor(64 / newBits);
    const newData = new BigUint64Array(Math.ceil(SECTION_VOLUME / newPerLong));

    for (let i = 0; i < SECTION_VOLUME; i++) {
      const oldIdx = Math.floor(i / oldPerLong);
      const oldShift = BigInt((i % oldPerLong) * oldBits);
      const val = (oldData[oldIdx] >> oldShift) & oldMask;
      const newIdx = Math.floor(i / newPerLong);
      const newShift = BigInt((i % newPerLong) * newBits);
      newData[newIdx] |= val << newShift;
    }

    this.bitsPerEntry = newBits;
    const grownPalette = new Array<number>(1 << newBits).fill(0);
    for (let i = 0; i < this.paletteSize; i++) grownPalette[i] = this.palette[i];
    this.palette = grownPalette;
    this.data = newData;
  }

  estimateBytes(): number {
    if (this.isSingle) return 24;
    return 32 + this.palette.length * 4 + this.data.byteLength;
  }

  getNonAirCount(): number {
    return this.nonAirCount;
  }

  isSingleValue(): boolean {
    return this.isSingle;
  }
}

function hash2D(seed: number, x: number, z: number): number {
  let h = (seed ^ Math.imul(x, 374761393) ^ Math.imul(z, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return ((h & 0xffffff) / 0x7fffff) - 1;
}

function valueNoise(seed: number, x: number, z: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  const aa = hash2D(seed, xi, zi);
  const ba = hash2D(seed, xi + 1, zi);
  const ab = hash2D(seed, xi, zi + 1);
  const bb = hash2D(seed, xi + 1, zi + 1);
  return (aa + u * (ba - aa)) + v * ((ab + u * (bb - ab)) - (aa + u * (ba - aa)));
}

export function sampleHeight(seed: number, worldX: number, worldZ: number): number {
  const n1 = valueNoise(seed, worldX * 0.015, worldZ * 0.015);
  const n2 = valueNoise(seed, worldX * 0.045, worldZ * 0.045) * 0.45;
  const n3 = valueNoise(seed, worldX * 0.11, worldZ * 0.11) * 0.15;
  return Math.round(64 + (n1 + n2 + n3) * 18);
}

export function generateChunkSection(seed: number, chunkX: number, sectionY: number, chunkZ: number): PalettedChunk {
  const baseY = sectionY * 16;
  if (baseY > 110) return new PalettedChunk(BLOCK_AIR);
  if (baseY < 32 && baseY >= 0) return new PalettedChunk(BLOCK_STONE);

  const section = new PalettedChunk(BLOCK_AIR);
  for (let lx = 0; lx < 16; lx++) {
    for (let lz = 0; lz < 16; lz++) {
      const wx = (chunkX << 4) + lx;
      const wz = (chunkZ << 4) + lz;
      const topY = sampleHeight(seed, wx, wz);
      for (let ly = 0; ly < 16; ly++) {
        const wy = baseY + ly;
        if (wy === -64) section.set(lx, ly, lz, BLOCK_BEDROCK);
        else if (wy < topY - 3) section.set(lx, ly, lz, BLOCK_STONE);
        else if (wy < topY) section.set(lx, ly, lz, BLOCK_DIRT);
        else if (wy === topY) section.set(lx, ly, lz, topY >= SEA_LEVEL ? BLOCK_GRASS : BLOCK_DIRT);
        else if (wy <= SEA_LEVEL) section.set(lx, ly, lz, BLOCK_WATER);
      }
    }
  }
  return section;
}
