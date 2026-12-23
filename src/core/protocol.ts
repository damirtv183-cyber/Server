import crypto from 'node:crypto';
import zlib from 'node:zlib';

export const MC_VERSION = '1.21.4';
export const MC_PROTOCOL_VERSION = 769;

const SEGMENT_BITS = 0x7f;
const CONTINUE_BIT = 0x80;

export class ByteWriter {
  private buf: Buffer;
  private offset = 0;

  constructor(initialCapacity = 256) {
    this.buf = Buffer.allocUnsafe(initialCapacity);
  }

  private ensure(extra: number): void {
    if (this.offset + extra <= this.buf.length) return;
    const nextSize = Math.max(this.buf.length * 2, this.offset + extra);
    const grown = Buffer.allocUnsafe(nextSize);
    this.buf.copy(grown, 0, 0, this.offset);
    this.buf = grown;
  }

  writeByte(value: number): this {
    this.ensure(1);
    this.buf.writeUInt8(value & 0xff, this.offset++);
    return this;
  }

  writeBytes(bytes: Uint8Array): this {
    this.ensure(bytes.length);
    this.buf.set(bytes, this.offset);
    this.offset += bytes.length;
    return this;
  }

  writeUnsignedShort(value: number): this {
    this.ensure(2);
    this.buf.writeUInt16BE(value & 0xffff, this.offset);
    this.offset += 2;
    return this;
  }

  writeInt(value: number): this {
    this.ensure(4);
    this.buf.writeInt32BE(value | 0, this.offset);
    this.offset += 4;
    return this;
  }

  writeLong(value: bigint): this {
    this.ensure(8);
    this.buf.writeBigInt64BE(value, this.offset);
    this.offset += 8;
    return this;
  }

  writeVarInt(value: number): this {
    let v = value >>> 0;
    this.ensure(5);
    while (true) {
      if ((v & ~SEGMENT_BITS) === 0) {
        this.buf[this.offset++] = v;
        return this;
      }
      this.buf[this.offset++] = (v & SEGMENT_BITS) | CONTINUE_BIT;
      v >>>= 7;
    }
  }

  writeVarLong(value: bigint): this {
    let v = BigInt.asUintN(64, value);
    this.ensure(10);
    while (true) {
      if ((v & ~0x7fn) === 0n) {
        this.buf[this.offset++] = Number(v);
        return this;
      }
      this.buf[this.offset++] = Number((v & 0x7fn) | 0x80n);
      v >>= 7n;
    }
  }

  writeString(str: string): this {
    const encoded = Buffer.from(str, 'utf8');
    this.writeVarInt(encoded.length);
    this.writeBytes(encoded);
    return this;
  }

  writeUuid(uuid: string): this {
    const hex = uuid.replace(/-/g, '');
    if (hex.length !== 32) {
      throw new Error(`Некорректный UUID: ${uuid}`);
    }
    this.writeBytes(Buffer.from(hex, 'hex'));
    return this;
  }

  writeBoolean(val: boolean): this {
    return this.writeByte(val ? 1 : 0);
  }

  toBuffer(): Buffer {
    return Buffer.from(this.buf.subarray(0, this.offset));
  }
}

export class ByteReader {
  private readonly buf: Buffer;
  private offset = 0;

  constructor(buf: Buffer) {
    this.buf = buf;
  }

  get remaining(): number {
    return this.buf.length - this.offset;
  }

  readByte(): number {
    if (this.offset >= this.buf.length) throw new Error('Недостаточно байт');
    return this.buf.readUInt8(this.offset++);
  }

  readBytes(len: number): Buffer {
    if (this.offset + len > this.buf.length) throw new Error('Недостаточно байт для массива');
    const slice = this.buf.subarray(this.offset, this.offset + len);
    this.offset += len;
    return Buffer.from(slice);
  }

  readUnsignedShort(): number {
    if (this.offset + 2 > this.buf.length) throw new Error('Недостаточно байт для uint16');
    const val = this.buf.readUInt16BE(this.offset);
    this.offset += 2;
    return val;
  }

  readLong(): bigint {
    if (this.offset + 8 > this.buf.length) throw new Error('Недостаточно байт для int64');
    const val = this.buf.readBigInt64BE(this.offset);
    this.offset += 8;
    return val;
  }

  readVarInt(): number {
    let value = 0;
    let position = 0;
    while (true) {
      const current = this.readByte();
      value |= (current & SEGMENT_BITS) << position;
      if ((current & CONTINUE_BIT) === 0) {
        return value | 0; // signed 32-bit
      }
      position += 7;
      if (position >= 32) {
        throw new Error('VarInt превышает 5 байт');
      }
    }
  }

  readVarLong(): bigint {
    let value = 0n;
    let position = 0n;
    while (true) {
      const current = BigInt(this.readByte());
      value |= (current & 0x7fn) << position;
      if ((current & 0x80n) === 0n) {
        return BigInt.asIntN(64, value);
      }
      position += 7n;
      if (position >= 64n) {
        throw new Error('VarLong превышает 10 байт');
      }
    }
  }

  readString(maxChars = 32767): string {
    const byteLen = this.readVarInt();
    if (byteLen < 0 || byteLen > maxChars * 3) {
      throw new Error(`Недопустимая длина строки: ${byteLen}`);
    }
    const str = this.readBytes(byteLen).toString('utf8');
    if (str.length > maxChars) {
      throw new Error('Строка превышает максимальное число символов');
    }
    return str;
  }

  readUuid(): string {
    const hex = this.readBytes(16).toString('hex');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
  }
}

export function varIntSize(value: number): number {
  const v = value >>> 0;
  if ((v & ~0x7f) === 0) return 1;
  if ((v & ~0x3fff) === 0) return 2;
  if ((v & ~0x1fffff) === 0) return 3;
  if ((v & ~0x0fffffff) === 0) return 4;
  return 5;
}

export function packBlockPos(x: number, y: number, z: number): bigint {
  const bx = BigInt.asUintN(26, BigInt(x));
  const bz = BigInt.asUintN(26, BigInt(z));
  const by = BigInt.asUintN(12, BigInt(y));
  return (bx << 38n) | (bz << 12n) | by;
}

export function unpackBlockPos(packed: bigint): { x: number; y: number; z: number } {
  const x = Number(BigInt.asIntN(26, packed >> 38n));
  const z = Number(BigInt.asIntN(26, (packed >> 12n) & 0x3ffffffn));
  const y = Number(BigInt.asIntN(12, packed & 0xfffn));
  return { x, y, z };
}

/**
 * Точное совпадение с Java UUID.nameUUIDFromBytes(("OfflinePlayer:" + username).getBytes(UTF_8))
 */
export function offlinePlayerUuid(username: string): string {
  const hash = crypto.createHash('md5').update(`OfflinePlayer:${username}`, 'utf8').digest();
  hash[6] = (hash[6] & 0x0f) | 0x30; // version 3
  hash[8] = (hash[8] & 0x3f) | 0x80; // variant IETF
  const hex = hash.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function framePacket(packetId: number, body: Buffer, compressionThreshold = -1): Buffer {
  const payloadWriter = new ByteWriter(body.length + 5);
  payloadWriter.writeVarInt(packetId);
  payloadWriter.writeBytes(body);
  const payload = payloadWriter.toBuffer();

  const out = new ByteWriter(payload.length + 10);
  if (compressionThreshold >= 0) {
    if (payload.length >= compressionThreshold) {
      const compressed = zlib.deflateSync(payload);
      out.writeVarInt(varIntSize(payload.length) + compressed.length);
      out.writeVarInt(payload.length);
      out.writeBytes(compressed);
    } else {
      out.writeVarInt(1 + payload.length);
      out.writeVarInt(0);
      out.writeBytes(payload);
    }
  } else {
    out.writeVarInt(payload.length);
    out.writeBytes(payload);
  }
  return out.toBuffer();
}

export function unframePacket(raw: Buffer, compressionThreshold = -1): { packetId: number; body: Buffer; compressed: boolean } {
  const outer = new ByteReader(raw);
  const packetLength = outer.readVarInt();
  const frameBytes = outer.readBytes(packetLength);

  let payload = frameBytes;
  let compressed = false;

  if (compressionThreshold >= 0) {
    const inner = new ByteReader(frameBytes);
    const dataLength = inner.readVarInt();
    const rest = inner.readBytes(inner.remaining);
    if (dataLength > 0) {
      payload = zlib.inflateSync(rest);
      compressed = true;
      if (payload.length !== dataLength) {
        throw new Error(`Несовпадение размера после zlib: ${payload.length} != ${dataLength}`);
      }
    } else {
      payload = rest;
    }
  }

  const reader = new ByteReader(payload);
  const packetId = reader.readVarInt();
  const body = reader.readBytes(reader.remaining);
  return { packetId, body, compressed };
}

export interface HandshakeData {
  protocolVersion: number;
  serverAddress: string;
  serverPort: number;
  nextState: 1 | 2 | 3;
}

export function buildHandshakePacket(data: HandshakeData): Buffer {
  const body = new ByteWriter()
    .writeVarInt(data.protocolVersion)
    .writeString(data.serverAddress)
    .writeUnsignedShort(data.serverPort)
    .writeVarInt(data.nextState)
    .toBuffer();
  return framePacket(0x00, body);
}

export function parseHandshakePacket(framed: Buffer): HandshakeData {
  const { packetId, body } = unframePacket(framed);
  if (packetId !== 0x00) throw new Error(`Ожидался packetId 0x00, получен 0x${packetId.toString(16)}`);
  const r = new ByteReader(body);
  const protocolVersion = r.readVarInt();
  const serverAddress = r.readString(255);
  const serverPort = r.readUnsignedShort();
  const nextState = r.readVarInt() as 1 | 2 | 3;
  return { protocolVersion, serverAddress, serverPort, nextState };
}

export interface StatusPayload {
  version: { name: string; protocol: number };
  players: { max: number; online: number };
  description: { text: string };
  enforcesSecureChat: boolean;
}

export function buildStatusResponsePacket(status: StatusPayload, compressionThreshold = -1): Buffer {
  const body = new ByteWriter().writeString(JSON.stringify(status)).toBuffer();
  return framePacket(0x00, body, compressionThreshold);
}

export function parseStatusResponsePacket(framed: Buffer, compressionThreshold = -1): StatusPayload {
  const { packetId, body } = unframePacket(framed, compressionThreshold);
  if (packetId !== 0x00) throw new Error(`Ожидался Status Response 0x00, получен 0x${packetId.toString(16)}`);
  const r = new ByteReader(body);
  return JSON.parse(r.readString(32767)) as StatusPayload;
}

export function buildLoginStartPacket(username: string, uuid: string): Buffer {
  const body = new ByteWriter().writeString(username).writeUuid(uuid).toBuffer();
  return framePacket(0x00, body);
}

export function buildLoginSuccessPacket(uuid: string, username: string, compressionThreshold = -1): Buffer {
  const body = new ByteWriter().writeUuid(uuid).writeString(username).writeVarInt(0).toBuffer();
  return framePacket(0x02, body, compressionThreshold);
}

export function hexDump(buf: Buffer, maxBytes = 128): string {
  const slice = buf.subarray(0, maxBytes);
  const parts: string[] = [];
  for (let i = 0; i < slice.length; i += 16) {
    const chunk = slice.subarray(i, Math.min(i + 16, slice.length));
    const offset = i.toString(16).padStart(4, '0');
    const hex = Array.from(chunk)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join(' ')
      .padEnd(47, ' ');
    const ascii = Array.from(chunk)
      .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'))
      .join('');
    parts.push(`${offset}  ${hex}  |${ascii}|`);
  }
  if (buf.length > maxBytes) {
    parts.push(`... (+${buf.length - maxBytes} байт)`);
  }
  return parts.join('\n');
}

export interface ProtocolRoundTripResult {
  protocolVersion: number;
  mcVersion: string;
  offlineUuid: string;
  compressionThreshold: number;
  packets: {
    name: string;
    packetId: string;
    bytesRaw: number;
    bytesCompressed: number;
    savedPercent: number;
    hex: string;
    decoded: unknown;
  }[];
  totalRawBytes: number;
  totalWireBytes: number;
}

export function runProtocolRoundTrip(params: {
  host: string;
  port: number;
  username: string;
  protocolVersion: number;
  motd: string;
  maxPlayers: number;
  onlinePlayers: number;
  compressionThreshold: number;
}): ProtocolRoundTripResult {
  const cleanHost = params.host.trim() || 'localhost';
  const cleanUser = params.username.trim().slice(0, 16) || 'Steve';
  const uuid = offlinePlayerUuid(cleanUser);

  const hsBuf = buildHandshakePacket({
    protocolVersion: params.protocolVersion,
    serverAddress: cleanHost,
    serverPort: params.port,
    nextState: 1,
  });
  const hsDecoded = parseHandshakePacket(hsBuf);

  const statusObj: StatusPayload = {
    version: { name: MC_VERSION, protocol: MC_PROTOCOL_VERSION },
    players: { max: params.maxPlayers, online: params.onlinePlayers },
    description: { text: params.motd },
    enforcesSecureChat: false,
  };
  const statusRaw = buildStatusResponsePacket(statusObj, -1);
  const statusWire = buildStatusResponsePacket(statusObj, params.compressionThreshold);
  const statusDecoded = parseStatusResponsePacket(statusWire, params.compressionThreshold);

  const loginStart = buildLoginStartPacket(cleanUser, uuid);
  const loginSuccess = buildLoginSuccessPacket(uuid, cleanUser, params.compressionThreshold);
  const lsUnframed = unframePacket(loginSuccess, params.compressionThreshold);
  const lsReader = new ByteReader(lsUnframed.body);
  const lsDecoded = {
    uuid: lsReader.readUuid(),
    username: lsReader.readString(16),
    propertiesCount: lsReader.readVarInt(),
  };

  const makeEntry = (name: string, packetId: string, raw: Buffer, wire: Buffer, decoded: unknown) => {
    const saved = raw.length > 0 ? Math.round(((raw.length - wire.length) / raw.length) * 1000) / 10 : 0;
    return {
      name,
      packetId,
      bytesRaw: raw.length,
      bytesCompressed: wire.length,
      savedPercent: saved,
      hex: hexDump(wire, 112),
      decoded,
    };
  };

  const packets = [
    makeEntry('Handshake (C → S)', '0x00', hsBuf, hsBuf, hsDecoded),
    makeEntry('Status Response / SLP (S → C)', '0x00', statusRaw, statusWire, statusDecoded),
    makeEntry('Login Start (C → S)', '0x00', loginStart, loginStart, { username: cleanUser, uuid }),
    makeEntry('Login Success (S → C)', '0x02', buildLoginSuccessPacket(uuid, cleanUser, -1), loginSuccess, lsDecoded),
  ];

  const totalRawBytes = packets.reduce((sum, p) => sum + p.bytesRaw, 0);
  const totalWireBytes = packets.reduce((sum, p) => sum + p.bytesCompressed, 0);

  return {
    protocolVersion: params.protocolVersion,
    mcVersion: MC_VERSION,
    offlineUuid: uuid,
    compressionThreshold: params.compressionThreshold,
    packets,
    totalRawBytes,
    totalWireBytes,
  };
}
