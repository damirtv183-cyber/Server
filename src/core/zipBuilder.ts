import fs from 'node:fs';

/**
 * Zero-dependency PKZIP archive builder (STORE method, IEEE CRC32).
 * Produces valid .zip files readable by unzip, 7-Zip, Windows Explorer, and macOS Archive Utility.
 */

const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let j = 0; j < 8; j++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c >>> 0;
}

export function crc32Update(crc: number, data: Buffer, length = data.length): number {
  let c = crc >>> 0;
  for (let i = 0; i < length; i++) {
    c = CRC32_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return c >>> 0;
}

export function crc32(data: Buffer): number {
  return (crc32Update(0xffffffff, data) ^ 0xffffffff) >>> 0;
}

export interface ZipEntry {
  path: string;
  content: string | Buffer;
}

export type ZipFileEntry =
  | { path: string; content: string | Buffer }
  | { path: string; filePath: string };

function buildLocalHeader(nameBuf: Buffer, checksum: number, size: number): Buffer {
  const localHeader = Buffer.alloc(30);
  localHeader.writeUInt32LE(0x04034b50, 0); // signature
  localHeader.writeUInt16LE(20, 4); // version needed (2.0)
  localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
  localHeader.writeUInt16LE(0, 8); // compression method: STORE
  localHeader.writeUInt16LE(0, 10); // mod time
  localHeader.writeUInt16LE(0x5821, 12); // mod date
  localHeader.writeUInt32LE(checksum, 14);
  localHeader.writeUInt32LE(size, 18);
  localHeader.writeUInt32LE(size, 22);
  localHeader.writeUInt16LE(nameBuf.length, 26);
  localHeader.writeUInt16LE(0, 28); // extra len
  return localHeader;
}

function buildCentralHeader(nameBuf: Buffer, checksum: number, size: number, offset: number): Buffer {
  const centralHeader = Buffer.alloc(46);
  centralHeader.writeUInt32LE(0x02014b50, 0); // signature
  centralHeader.writeUInt16LE(20, 4); // version made by
  centralHeader.writeUInt16LE(20, 6); // version needed
  centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
  centralHeader.writeUInt16LE(0, 10); // STORE
  centralHeader.writeUInt16LE(0, 12);
  centralHeader.writeUInt16LE(0x5821, 14);
  centralHeader.writeUInt32LE(checksum, 16);
  centralHeader.writeUInt32LE(size, 20);
  centralHeader.writeUInt32LE(size, 24);
  centralHeader.writeUInt16LE(nameBuf.length, 28);
  centralHeader.writeUInt16LE(0, 30); // extra len
  centralHeader.writeUInt16LE(0, 32); // comment len
  centralHeader.writeUInt16LE(0, 34); // disk number
  centralHeader.writeUInt16LE(0, 36); // internal attrs
  centralHeader.writeUInt32LE(0, 38); // external attrs
  centralHeader.writeUInt32LE(offset, 42); // relative offset of local header
  return centralHeader;
}

function buildEocd(entryCount: number, centralDirSize: number, offset: number): Buffer {
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // EOCD signature
  eocd.writeUInt16LE(0, 4); // disk number
  eocd.writeUInt16LE(0, 6); // disk with central dir
  eocd.writeUInt16LE(entryCount, 8);
  eocd.writeUInt16LE(entryCount, 10);
  eocd.writeUInt32LE(centralDirSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20); // comment len
  return eocd;
}

export function buildZipArchive(entries: ZipEntry[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const cleanPath = entry.path.replace(/^\/+/, '').replace(/\\/g, '/');
    const nameBuf = Buffer.from(cleanPath, 'utf8');
    const dataBuf = Buffer.isBuffer(entry.content) ? entry.content : Buffer.from(entry.content, 'utf8');
    const checksum = crc32(dataBuf);

    const localHeader = buildLocalHeader(nameBuf, checksum, dataBuf.length);
    localParts.push(localHeader, nameBuf, dataBuf);

    const centralHeader = buildCentralHeader(nameBuf, checksum, dataBuf.length, offset);
    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralDirBuf = Buffer.concat(centralParts);
  const eocd = buildEocd(entries.length, centralDirBuf.length, offset);
  return Buffer.concat([...localParts, centralDirBuf, eocd]);
}

function computeFileCrcAndSize(filePath: string): { size: number; checksum: number } {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.allocUnsafe(256 * 1024);
    let crc = 0xffffffff;
    let size = 0;
    while (true) {
      const read = fs.readSync(fd, buf, 0, buf.length, null);
      if (read <= 0) break;
      crc = crc32Update(crc, buf, read);
      size += read;
    }
    return { size, checksum: (crc ^ 0xffffffff) >>> 0 };
  } finally {
    fs.closeSync(fd);
  }
}

export function buildZipArchiveToFile(outPath: string, entries: ZipFileEntry[]): number {
  const tmpPath = `${outPath}.tmp-${process.pid}-${Date.now()}`;
  const outFd = fs.openSync(tmpPath, 'w');
  const centralParts: Buffer[] = [];
  let offset = 0;
  const copyBuf = Buffer.allocUnsafe(256 * 1024);

  try {
    for (const entry of entries) {
      const cleanPath = entry.path.replace(/^\/+/, '').replace(/\\/g, '/');
      const nameBuf = Buffer.from(cleanPath, 'utf8');

      if ('filePath' in entry) {
        const { size, checksum } = computeFileCrcAndSize(entry.filePath);
        const localHeader = buildLocalHeader(nameBuf, checksum, size);
        fs.writeSync(outFd, localHeader);
        fs.writeSync(outFd, nameBuf);

        const inFd = fs.openSync(entry.filePath, 'r');
        try {
          while (true) {
            const read = fs.readSync(inFd, copyBuf, 0, copyBuf.length, null);
            if (read <= 0) break;
            fs.writeSync(outFd, copyBuf, 0, read);
          }
        } finally {
          fs.closeSync(inFd);
        }

        centralParts.push(buildCentralHeader(nameBuf, checksum, size, offset), nameBuf);
        offset += localHeader.length + nameBuf.length + size;
      } else {
        const dataBuf = Buffer.isBuffer(entry.content) ? entry.content : Buffer.from(entry.content, 'utf8');
        const checksum = crc32(dataBuf);
        const localHeader = buildLocalHeader(nameBuf, checksum, dataBuf.length);
        fs.writeSync(outFd, localHeader);
        fs.writeSync(outFd, nameBuf);
        if (dataBuf.length > 0) fs.writeSync(outFd, dataBuf);

        centralParts.push(buildCentralHeader(nameBuf, checksum, dataBuf.length, offset), nameBuf);
        offset += localHeader.length + nameBuf.length + dataBuf.length;
      }
    }

    const centralDirBuf = Buffer.concat(centralParts);
    const eocd = buildEocd(entries.length, centralDirBuf.length, offset);
    fs.writeSync(outFd, centralDirBuf);
    fs.writeSync(outFd, eocd);
    offset += centralDirBuf.length + eocd.length;
  } catch (err) {
    fs.closeSync(outFd);
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }

  fs.closeSync(outFd);
  fs.renameSync(tmpPath, outPath);
  return offset;
}
