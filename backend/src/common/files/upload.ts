import { BadRequestException } from "@nestjs/common";
import { inflateRawSync } from "node:zlib";
import { basename } from "node:path";

export function cleanFileName(name: string) {
  return (
    basename(name.replaceAll("\\", "/"))
      .replace(/[\x00-\x1f\x7f]/g, "")
      .slice(0, 180) || "archivo"
  );
}

// Validate the expanded archive before ExcelJS parses it. Limits apply to actual
// inflated bytes as well as the central directory, avoiding small ZIP bombs.
export function validateWorkbookArchive(buffer: Buffer) {
  const maxEntry = 12 * 1024 * 1024;
  const maxTotal = 48 * 1024 * 1024;
  if (buffer.length < 22 || buffer.length > 8 * 1024 * 1024)
    throw new BadRequestException("El Excel debe pesar como máximo 8 MB.");
  let end = -1;
  for (
    let i = buffer.length - 22;
    i >= Math.max(0, buffer.length - 65557);
    i--
  ) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0)
    throw new BadRequestException("El archivo no es un XLSX válido.");
  const entries = buffer.readUInt16LE(end + 10);
  let offset = buffer.readUInt32LE(end + 16);
  if (
    !entries ||
    entries > 2000 ||
    offset >= end ||
    buffer.readUInt16LE(end + 4) !== 0
  )
    throw new BadRequestException("El Excel tiene una estructura no admitida.");
  let total = 0;
  let workbook = false;
  try {
    for (let n = 0; n < entries; n++) {
      if (offset + 46 > end || buffer.readUInt32LE(offset) !== 0x02014b50)
        throw new Error();
      const flags = buffer.readUInt16LE(offset + 8),
        method = buffer.readUInt16LE(offset + 10);
      const compressed = buffer.readUInt32LE(offset + 20),
        expanded = buffer.readUInt32LE(offset + 24);
      const nameLength = buffer.readUInt16LE(offset + 28),
        extraLength = buffer.readUInt16LE(offset + 30),
        commentLength = buffer.readUInt16LE(offset + 32);
      const local = buffer.readUInt32LE(offset + 42);
      const name = buffer
        .subarray(offset + 46, offset + 46 + nameLength)
        .toString("utf8");
      if (name === "xl/workbook.xml") workbook = true;
      if (
        name.toLowerCase().includes("vbaproject") ||
        name.includes("..") ||
        flags & 1 ||
        expanded > maxEntry ||
        compressed > buffer.length ||
        local + 30 > buffer.length ||
        buffer.readUInt32LE(local) !== 0x04034b50
      )
        throw new Error();
      const start =
        local +
        30 +
        buffer.readUInt16LE(local + 26) +
        buffer.readUInt16LE(local + 28);
      if (start + compressed > offset || ![0, 8].includes(method))
        throw new Error();
      const bytes = buffer.subarray(start, start + compressed);
      const actual =
        method === 8
          ? inflateRawSync(bytes, { maxOutputLength: maxEntry })
          : bytes;
      total += actual.length;
      if (actual.length !== expanded || total > maxTotal) throw new Error();
      offset += 46 + nameLength + extraLength + commentLength;
    }
    if (!workbook) throw new Error();
  } catch {
    throw new BadRequestException(
      "El XLSX está dañado, contiene macros o excede los límites de procesamiento.",
    );
  }
}
