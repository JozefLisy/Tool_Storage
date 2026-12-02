import { mkdir, writeFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';

const directory = new URL('../public/', import.meta.url);
await mkdir(directory, { recursive: true });
const shapes = [
  { x: 0, y: 0, width: 512, height: 512, radius: 0, color: [23, 45, 50] },
  { x: 128, y: 128, width: 256, height: 256, radius: 48, color: [158, 230, 203] },
  { x: 176, y: 192, width: 160, height: 32, radius: 16, color: [23, 45, 50] },
  { x: 176, y: 272, width: 160, height: 32, radius: 16, color: [23, 45, 50] },
];

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const name = Buffer.from(type);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([size, name, data, checksum]);
}

function contains(shape, x, y) {
  if (x < shape.x || y < shape.y || x > shape.x + shape.width || y > shape.y + shape.height) return false;
  const cx = Math.max(shape.x + shape.radius, Math.min(x, shape.x + shape.width - shape.radius));
  const cy = Math.max(shape.y + shape.radius, Math.min(y, shape.y + shape.height - shape.radius));
  return (x - cx) ** 2 + (y - cy) ** 2 <= shape.radius ** 2;
}

function png(size) {
  const rows = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const rgb = [0, 0, 0];
      // Supersampling keeps rounded edges smooth at the smaller icon sizes.
      for (let sy = 0; sy < 2; sy += 1) {
        for (let sx = 0; sx < 2; sx += 1) {
          const px = (x + (sx + 0.5) / 2) * 512 / size;
          const py = (y + (sy + 0.5) / 2) * 512 / size;
          let color = shapes[0].color;
          for (const shape of shapes) if (contains(shape, px, py)) color = shape.color;
          for (let channel = 0; channel < 3; channel += 1) rgb[channel] += color[channel] / 4;
        }
      }
      for (let channel = 0; channel < 3; channel += 1) rows[y * (size * 3 + 1) + 1 + x * 3 + channel] = Math.round(rgb[channel]);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${shapes.map(shape => `<rect x="${shape.x}" y="${shape.y}" width="${shape.width}" height="${shape.height}" rx="${shape.radius}" fill="rgb(${shape.color.join(',')})"/>`).join('')}</svg>\n`;
await writeFile(new URL('favicon.svg', directory), svg);
for (const [file, size] of [['pwa-192x192.png', 192], ['pwa-512x512.png', 512], ['pwa-maskable-512x512.png', 512], ['apple-touch-icon.png', 180]]) {
  await writeFile(new URL(file, directory), png(size));
}
console.log('Generated SVG and PNG icons (180, 192, 512, maskable 512).');
