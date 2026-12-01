#!/usr/bin/env node
/**
 * Generate public/favicon.ico from the same ladder geometry as public/logo.svg.
 *
 * Modern browsers take app/icon.svg; this exists for the ones that still ask
 * for /favicon.ico. Pure Node — zlib is the only dependency, so there is no
 * image toolchain to install.
 *
 *   node scripts/make-favicon-ico.cjs
 */
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const BG = [0x07, 0x09, 0x0d, 0xff]; // --ink
const FG = [0x4c, 0xc9, 0xf0, 0xff]; // --freza

/** Rungs as fractions of the canvas, matching logo.svg's proportions. */
const RUNGS = [
  { y: 0.14, w: 0.68 },
  { y: 0.345, w: 0.55 },
  { y: 0.55, w: 0.42 },
  { y: 0.755, w: 0.29 },
];
const BAR_H = 0.11;
const X0 = 0.16;

function render(size) {
  const px = Buffer.alloc(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    px[i * 4] = BG[0];
    px[i * 4 + 1] = BG[1];
    px[i * 4 + 2] = BG[2];
    px[i * 4 + 3] = BG[3];
  }

  const put = (x, y) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = (y * size + x) * 4;
    px[i] = FG[0];
    px[i + 1] = FG[1];
    px[i + 2] = FG[2];
    px[i + 3] = FG[3];
  };

  for (const r of RUNGS) {
    const y0 = Math.round(r.y * size);
    const y1 = Math.max(y0 + 1, Math.round((r.y + BAR_H) * size));
    const x0 = Math.round(X0 * size);
    const x1 = Math.max(x0 + 1, Math.round((X0 + r.w) * size));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) put(x, y);
  }
  return px;
}

function crc32(buf) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function png(size, pixels) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  // 10..12: deflate, no filter, no interlace — all zero.

  // Each scanline is prefixed with its filter byte (0 = none).
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** ICO directory wrapping one PNG per size (allowed since Vista). */
function ico(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(entries.length, 4);

  let offset = 6 + entries.length * 16;
  const dir = [];
  for (const e of entries) {
    const d = Buffer.alloc(16);
    d[0] = e.size >= 256 ? 0 : e.size;
    d[1] = e.size >= 256 ? 0 : e.size;
    d[2] = 0; // palette
    d[3] = 0;
    d.writeUInt16LE(1, 4); // color planes
    d.writeUInt16LE(32, 6); // bits per pixel
    d.writeUInt32BE(0, 8);
    d.writeUInt32LE(e.data.length, 8);
    d.writeUInt32LE(offset, 12);
    dir.push(d);
    offset += e.data.length;
  }
  return Buffer.concat([header, ...dir, ...entries.map((e) => e.data)]);
}

const sizes = [16, 32, 48];
const entries = sizes.map((size) => ({ size, data: png(size, render(size)) }));
const out = path.join(__dirname, "..", "public", "favicon.ico");
fs.writeFileSync(out, ico(entries));
console.log(`wrote ${path.relative(process.cwd(), out)} (${sizes.join(", ")}px, ${fs.statSync(out).size} bytes)`);
