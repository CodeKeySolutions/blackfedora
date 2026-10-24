import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

// ICO directory followed by one PNG payload for each browser/desktop icon size.
const source = new URL('../client/assets/favicon.svg', import.meta.url);
const target = new URL('../client/favicon.ico', import.meta.url);
const svg = await readFile(source);
const sizes = [16, 32, 48, 64, 128, 256];
const images = await Promise.all(sizes.map(size => sharp(svg).resize(size, size).png().toBuffer()));
const directory = Buffer.alloc(6 + sizes.length * 16);
directory.writeUInt16LE(1, 2);
directory.writeUInt16LE(sizes.length, 4);
let offset = directory.length;
for (let index = 0; index < sizes.length; index++) {
  const entry = 6 + index * 16;
  directory[entry] = sizes[index] === 256 ? 0 : sizes[index];
  directory[entry + 1] = directory[entry];
  directory.writeUInt16LE(1, entry + 4);
  directory.writeUInt16LE(32, entry + 6);
  directory.writeUInt32LE(images[index].length, entry + 8);
  directory.writeUInt32LE(offset, entry + 12);
  offset += images[index].length;
}
await writeFile(target, Buffer.concat([directory, ...images]));
console.log(`Created client/favicon.ico (${sizes.join(', ')} px).`);
