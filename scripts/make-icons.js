// Draws the app icons (no image library needed): node scripts/make-icons.js
// A yellow ticket-like circle with a play triangle on the plum background.
const fs = require("fs"), path = require("path"), zlib = require("zlib");
const out = path.join(__dirname, "..", "icons");
fs.mkdirSync(out, { recursive: true });

const BG = [0x1a, 0x0c, 0x14], BG2 = [0x4a, 0x16, 0x30], YEL = [0xff, 0xd2, 0x3f], DARK = [0x2a, 0x10, 0x1e];

function draw(size, pad) {           // pad: fraction of size kept empty around the circle (maskable needs more)
  const px = Buffer.alloc(size * size * 4), ss = 4;
  const cx = size / 2, cy = size / 2, R = size * (0.5 - pad);
  // play triangle, centred slightly right
  const t = R * 0.52, ax = cx - t * 0.42, bx = cx + t * 0.78;
  const inTri = (x, y) => x >= ax && y >= cy - t * (1 - (x - ax) / (bx - ax)) * 0.9 && y <= cy + t * (1 - (x - ax) / (bx - ax)) * 0.9;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let acc = [0, 0, 0];
    for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
      const X = x + (sx + .5) / ss, Y = y + (sy + .5) / ss;
      const g = Math.min(1, Math.hypot(X - cx, Y) / size);          // background glow from the top
      let c = BG.map((v, i) => v + (BG2[i] - v) * (1 - g) * 0.9);
      const d = Math.hypot(X - cx, Y - cy);
      if (d <= R) c = YEL;
      if (d <= R && inTri(X, Y)) c = DARK;
      acc = acc.map((v, i) => v + c[i]);
    }
    const o = (y * size + x) * 4;
    px[o] = acc[0] / ss / ss; px[o + 1] = acc[1] / ss / ss; px[o + 2] = acc[2] / ss / ss; px[o + 3] = 255;
  }
  return png(size, px);
}

function png(size, px) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4); }
  const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
  const crc = b => { let c = -1; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

fs.writeFileSync(path.join(out, "icon-192.png"), draw(192, 0.12));
fs.writeFileSync(path.join(out, "icon-512.png"), draw(512, 0.12));
fs.writeFileSync(path.join(out, "maskable-512.png"), draw(512, 0.24));
fs.writeFileSync(path.join(out, "apple-touch-icon.png"), draw(180, 0.14));
console.log("icons written");
