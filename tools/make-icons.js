// 生成 PNG 图标（不依赖任何图像库）：node tools/make-icons.js
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (buf) => { let c = -1; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); };
function png(size) {
  const bg = [0x34, 0x50, 0x8a], fg = [255, 255, 255], r = 0.18 * size;
  // 「N2」：和 assets/icons/icon.svg 一样的图形，缩小到 90% 以免被圆形遮罩切掉
  const sc = (v) => (50 + (v - 50) * 0.9) / 100 * size;
  const rects = [[16, 28, 10, 44], [42, 28, 10, 44], [60, 28, 24, 8], [76, 28, 8, 26], [60, 46, 24, 8], [60, 46, 8, 26], [60, 64, 24, 8]].map(([x, y, w, h]) => [sc(x), sc(y), sc(x + w) - sc(x), sc(y + h) - sc(y)]);
  const poly = [[16, 28], [26, 28], [52, 72], [42, 72]].map(([x, y]) => [sc(x), sc(y)]);
  const inPoly = (x, y) => { let s0 = 0; for (let i = 0; i < poly.length; i++) { const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length]; const c = (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1); if (c !== 0) { if (s0 && Math.sign(c) !== s0) return false; s0 = Math.sign(c); } } return true; };
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const o = y * (size * 4 + 1) + 1 + x * 4, cx = x + 0.5, cy = y + 0.5;
      const dx = Math.max(r - cx, 0, cx - (size - r)), dy = Math.max(r - cy, 0, cy - (size - r));
      const inside = dx * dx + dy * dy <= r * r;
      const on = rects.some(([rx, ry, rw, rh]) => cx >= rx && cx < rx + rw && cy >= ry && cy < ry + rh) || inPoly(cx, cy);
      const c = on ? fg : bg;
      raw[o] = c[0]; raw[o + 1] = c[1]; raw[o + 2] = c[2]; raw[o + 3] = inside ? 255 : 0;
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const dir = path.join(__dirname, '..', 'assets', 'icons');
for (const s of [192, 512]) { fs.writeFileSync(path.join(dir, `icon-${s}.png`), png(s)); console.log(`icon-${s}.png`); }
