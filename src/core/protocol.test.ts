import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ByteReader,
  ByteWriter,
  MC_PROTOCOL_VERSION,
  buildHandshakePacket,
  offlinePlayerUuid,
  packBlockPos,
  parseHandshakePacket,
  runProtocolRoundTrip,
  unpackBlockPos,
} from './protocol';

test('VarInt round-trip matches Minecraft LEB128 specification', () => {
  const values = [0, 1, 2, 127, 128, 255, 25565, 2097151, 2147483647, -1, -2147483648];
  const w = new ByteWriter();
  for (const v of values) w.writeVarInt(v);
  const r = new ByteReader(w.toBuffer());
  for (const expected of values) {
    assert.equal(r.readVarInt(), expected);
  }
  assert.equal(r.remaining, 0);
});

test('VarLong round-trip handles large 64-bit signed values', () => {
  const values = [0n, 127n, 128n, -1n, 9223372036854775807n, -9223372036854775808n];
  const w = new ByteWriter();
  for (const v of values) w.writeVarLong(v);
  const r = new ByteReader(w.toBuffer());
  for (const expected of values) {
    assert.equal(r.readVarLong(), expected);
  }
});

test('BlockPos packs and unpacks negative and positive coordinates', () => {
  const cases = [
    { x: 0, y: 0, z: 0 },
    { x: 12345, y: 64, z: -54321 },
    { x: -1024, y: -64, z: 2048 },
  ];
  for (const c of cases) {
    const packed = packBlockPos(c.x, c.y, c.z);
    assert.deepEqual(unpackBlockPos(packed), c);
  }
});

test('offlinePlayerUuid generates deterministic RFC 4122 UUID v3', () => {
  const u1 = offlinePlayerUuid('Steve');
  const u2 = offlinePlayerUuid('Steve');
  assert.equal(u1, u2);
  assert.equal(u1.length, 36);
  assert.equal(u1[14], '3'); // UUID version 3
  assert.notEqual(offlinePlayerUuid('Alex'), u1);
});

test('Handshake and full protocol round-trip with zlib compression', () => {
  const hs = buildHandshakePacket({
    protocolVersion: MC_PROTOCOL_VERSION,
    serverAddress: 'mc.kvant.local',
    serverPort: 25565,
    nextState: 1,
  });
  const parsed = parseHandshakePacket(hs);
  assert.deepEqual(parsed, {
    protocolVersion: MC_PROTOCOL_VERSION,
    serverAddress: 'mc.kvant.local',
    serverPort: 25565,
    nextState: 1,
  });

  const rt = runProtocolRoundTrip({
    host: 'mc.kvant.local',
    port: 25565,
    username: 'KvantPlayer',
    protocolVersion: MC_PROTOCOL_VERSION,
    motd: 'Тестовый сервер KvantCore',
    maxPlayers: 100,
    onlinePlayers: 12,
    compressionThreshold: 64,
  });
  assert.equal(rt.packets.length, 4);
  assert.ok(rt.totalWireBytes > 0);
  assert.ok(rt.offlineUuid.length === 36);
});
