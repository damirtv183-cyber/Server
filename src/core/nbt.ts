import { hexDump } from './protocol';

export const TAG_END = 0;
export const TAG_BYTE = 1;
export const TAG_SHORT = 2;
export const TAG_INT = 3;
export const TAG_LONG = 4;
export const TAG_FLOAT = 5;
export const TAG_DOUBLE = 6;
export const TAG_BYTE_ARRAY = 7;
export const TAG_STRING = 8;
export const TAG_COMPOUND = 10;
export const TAG_INT_ARRAY = 11;

export type NbtNode =
  | { type: 'byte'; value: number }
  | { type: 'short'; value: number }
  | { type: 'int'; value: number }
  | { type: 'long'; value: string }
  | { type: 'float'; value: number }
  | { type: 'double'; value: number }
  | { type: 'string'; value: string }
  | { type: 'byteArray'; value: number[] }
  | { type: 'intArray'; value: number[] }
  | { type: 'compound'; value: Record<string, NbtNode> };

function typeIdOf(node: NbtNode): number {
  switch (node.type) {
    case 'byte': return TAG_BYTE;
    case 'short': return TAG_SHORT;
    case 'int': return TAG_INT;
    case 'long': return TAG_LONG;
    case 'float': return TAG_FLOAT;
    case 'double': return TAG_DOUBLE;
    case 'byteArray': return TAG_BYTE_ARRAY;
    case 'string': return TAG_STRING;
    case 'compound': return TAG_COMPOUND;
    case 'intArray': return TAG_INT_ARRAY;
  }
}

class NbtWriter {
  private chunks: Buffer[] = [];

  writeByte(v: number) {
    const b = Buffer.allocUnsafe(1);
    b.writeInt8(v, 0);
    this.chunks.push(b);
  }
  writeShort(v: number) {
    const b = Buffer.allocUnsafe(2);
    b.writeInt16BE(v, 0);
    this.chunks.push(b);
  }
  writeInt(v: number) {
    const b = Buffer.allocUnsafe(4);
    b.writeInt32BE(v, 0);
    this.chunks.push(b);
  }
  writeLong(v: bigint) {
    const b = Buffer.allocUnsafe(8);
    b.writeBigInt64BE(v, 0);
    this.chunks.push(b);
  }
  writeFloat(v: number) {
    const b = Buffer.allocUnsafe(4);
    b.writeFloatBE(v, 0);
    this.chunks.push(b);
  }
  writeDouble(v: number) {
    const b = Buffer.allocUnsafe(8);
    b.writeDoubleBE(v, 0);
    this.chunks.push(b);
  }
  writeUtf(str: string) {
    const raw = Buffer.from(str, 'utf8');
    const len = Buffer.allocUnsafe(2);
    len.writeUInt16BE(raw.length, 0);
    this.chunks.push(len, raw);
  }
  writePayload(node: NbtNode) {
    switch (node.type) {
      case 'byte': this.writeByte(node.value); break;
      case 'short': this.writeShort(node.value); break;
      case 'int': this.writeInt(node.value); break;
      case 'long': this.writeLong(BigInt(node.value)); break;
      case 'float': this.writeFloat(node.value); break;
      case 'double': this.writeDouble(node.value); break;
      case 'string': this.writeUtf(node.value); break;
      case 'byteArray':
        this.writeInt(node.value.length);
        this.chunks.push(Buffer.from(node.value.map((n) => n & 0xff)));
        break;
      case 'intArray':
        this.writeInt(node.value.length);
        for (const n of node.value) this.writeInt(n);
        break;
      case 'compound':
        for (const [k, child] of Object.entries(node.value)) {
          this.writeByte(typeIdOf(child));
          this.writeUtf(k);
          this.writePayload(child);
        }
        this.writeByte(TAG_END);
        break;
    }
  }
  toBuffer(): Buffer {
    return Buffer.concat(this.chunks);
  }
}

class NbtReader {
  private offset = 0;
  constructor(private readonly buf: Buffer) {}

  readByte(): number {
    const v = this.buf.readInt8(this.offset);
    this.offset += 1;
    return v;
  }
  readShort(): number {
    const v = this.buf.readInt16BE(this.offset);
    this.offset += 2;
    return v;
  }
  readInt(): number {
    const v = this.buf.readInt32BE(this.offset);
    this.offset += 4;
    return v;
  }
  readLong(): bigint {
    const v = this.buf.readBigInt64BE(this.offset);
    this.offset += 8;
    return v;
  }
  readFloat(): number {
    const v = this.buf.readFloatBE(this.offset);
    this.offset += 4;
    return v;
  }
  readDouble(): number {
    const v = this.buf.readDoubleBE(this.offset);
    this.offset += 8;
    return v;
  }
  readUtf(): string {
    const len = this.buf.readUInt16BE(this.offset);
    this.offset += 2;
    const str = this.buf.subarray(this.offset, this.offset + len).toString('utf8');
    this.offset += len;
    return str;
  }
  readPayload(typeId: number): NbtNode {
    switch (typeId) {
      case TAG_BYTE: return { type: 'byte', value: this.readByte() };
      case TAG_SHORT: return { type: 'short', value: this.readShort() };
      case TAG_INT: return { type: 'int', value: this.readInt() };
      case TAG_LONG: return { type: 'long', value: this.readLong().toString() };
      case TAG_FLOAT: return { type: 'float', value: this.readFloat() };
      case TAG_DOUBLE: return { type: 'double', value: this.readDouble() };
      case TAG_STRING: return { type: 'string', value: this.readUtf() };
      case TAG_BYTE_ARRAY: {
        const len = this.readInt();
        const arr: number[] = [];
        for (let i = 0; i < len; i++) arr.push(this.readByte());
        return { type: 'byteArray', value: arr };
      }
      case TAG_INT_ARRAY: {
        const len = this.readInt();
        const arr: number[] = [];
        for (let i = 0; i < len; i++) arr.push(this.readInt());
        return { type: 'intArray', value: arr };
      }
      case TAG_COMPOUND: {
        const map: Record<string, NbtNode> = {};
        while (true) {
          const childType = this.readByte();
          if (childType === TAG_END) return { type: 'compound', value: map };
          const name = this.readUtf();
          map[name] = this.readPayload(childType);
        }
      }
      default:
        throw new Error(`Неизвестный NBT тип: ${typeId}`);
    }
  }
}

export function encodeNbtCompound(rootName: string, compound: Record<string, NbtNode>): Buffer {
  const writer = new NbtWriter();
  writer.writeByte(TAG_COMPOUND);
  writer.writeUtf(rootName);
  writer.writePayload({ type: 'compound', value: compound });
  return writer.toBuffer();
}

export function decodeNbtCompound(buf: Buffer): { rootName: string; root: Record<string, NbtNode> } {
  const reader = new NbtReader(buf);
  const typeId = reader.readByte();
  if (typeId !== TAG_COMPOUND) {
    throw new Error(`Корневой тег должен быть TAG_Compound (10), получен ${typeId}`);
  }
  const rootName = reader.readUtf();
  const payload = reader.readPayload(TAG_COMPOUND);
  if (payload.type !== 'compound') throw new Error('Некорректный корень NBT');
  return { rootName, root: payload.value };
}

export function runNbtRoundTrip(username: string, health: number, x: number, y: number, z: number) {
  const playerCompound: Record<string, NbtNode> = {
    Username: { type: 'string', value: username || 'Steve' },
    DataVersion: { type: 'int', value: 4189 },
    Health: { type: 'short', value: Math.max(0, Math.min(20, Math.round(health))) },
    XpTotal: { type: 'int', value: 342 },
    OnGround: { type: 'byte', value: 1 },
    SpawnX: { type: 'double', value: x },
    SpawnY: { type: 'double', value: y },
    SpawnZ: { type: 'double', value: z },
    LastLogin: { type: 'long', value: String(Date.now()) },
    ChunkSection: { type: 'intArray', value: [Math.floor(x / 16), Math.floor(y / 16), Math.floor(z / 16)] },
  };
  const encoded = encodeNbtCompound('PlayerData', playerCompound);
  const decoded = decodeNbtCompound(encoded);
  const lossless = JSON.stringify(playerCompound) === JSON.stringify(decoded.root);

  return {
    rootName: decoded.rootName,
    bytes: encoded.length,
    lossless,
    hex: hexDump(encoded, 256),
    decoded: decoded.root,
  };
}
