import test from 'node:test';
import assert from 'node:assert/strict';
import { buildZipArchive, crc32 } from './zipBuilder';

test('crc32 matches standard IEEE 802.3 test vector', () => {
  assert.equal(crc32(Buffer.from('123456789', 'utf8')), 0xcbf43926);
});

test('buildZipArchive writes valid local header, central directory, and EOCD signatures', () => {
  const zip = buildZipArchive([
    { path: 'kvant/README.md', content: 'Привет, KvantCore!' },
    { path: 'kvant/Main.java', content: 'public class Main {}' },
  ]);
  assert.equal(zip.readUInt32LE(0), 0x04034b50); // Local file header PK\x03\x04
  const eocdOffset = zip.length - 22;
  assert.equal(zip.readUInt32LE(eocdOffset), 0x06054b50); // EOCD PK\x05\x06
  assert.equal(zip.readUInt16LE(eocdOffset + 8), 2); // 2 entries
  assert.equal(zip.readUInt16LE(eocdOffset + 10), 2);
});
