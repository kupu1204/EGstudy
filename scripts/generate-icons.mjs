// 외부 이미지 도구 없이 PNG 앱 아이콘을 생성하는 스크립트 (node scripts/generate-icons.mjs)
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const PURPLE = [124, 58, 237];
const LIGHT = [237, 233, 254];
const WHITE = [255, 255, 255];

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
function encodePNG(size, rgba) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// 좌표는 0~1 정규화. 반환: [r,g,b,a] 또는 null
function roundedRect(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}
function shade(x, y, maskable) {
  const inBg = maskable ? true : roundedRect(x, y, 0.02, 0.02, 0.98, 0.98, 0.22);
  if (!inBg) return null;
  // 아이콘 내용은 maskable일 때 안전 영역(가운데 80%) 안에 들어가도록 축소
  const s = maskable ? 0.78 : 1;
  const u = (x - 0.5) / s + 0.5;
  const v = (y - 0.5) / s + 0.5;
  // 펼친 책: 좌/우 페이지
  const left = roundedRect(u, v, 0.2, 0.3, 0.485, 0.72, 0.04);
  const right = roundedRect(u, v, 0.515, 0.3, 0.8, 0.72, 0.04);
  if (left || right) {
    // 페이지 위 글줄 (연보라)
    const lines = [0.4, 0.49, 0.58];
    for (const ly of lines) {
      if (Math.abs(v - ly) < 0.017) {
        if ((u > 0.26 && u < 0.44) || (u > 0.56 && u < 0.74 - (ly === 0.58 ? 0.06 : 0))) return LIGHT;
      }
    }
    return WHITE;
  }
  // 책 아래 받침선
  if (roundedRect(u, v, 0.2, 0.745, 0.8, 0.785, 0.02)) return LIGHT;
  return PURPLE;
}
function render(size, maskable) {
  const SS = 4;
  const buf = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const c = shade((px + (sx + 0.5) / SS) / size, (py + (sy + 0.5) / SS) / size, maskable);
          if (c) { r += c[0]; g += c[1]; b += c[2]; a += 255; }
        }
      }
      const n = SS * SS;
      const i = (py * size + px) * 4;
      const cov = a / 255;
      buf[i] = cov ? Math.round(r / cov) : 0;
      buf[i + 1] = cov ? Math.round(g / cov) : 0;
      buf[i + 2] = cov ? Math.round(b / cov) : 0;
      buf[i + 3] = Math.round(a / n);
    }
  }
  return encodePNG(size, buf);
}

mkdirSync('public/icons', { recursive: true });
const out = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['maskable-192.png', 192, true],
  ['maskable-512.png', 512, true],
  ['apple-touch-icon.png', 180, true],
];
for (const [name, size, mask] of out) {
  writeFileSync(`public/icons/${name}`, render(size, mask));
  console.log('generated', name);
}
