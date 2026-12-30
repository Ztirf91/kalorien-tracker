import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
const svg = await readFile('public/icon.svg', 'utf8');
const full = svg.replace('rx="112"', 'rx="0"');
await sharp(Buffer.from(svg)).resize(192).png().toFile('public/icon-192.png');
await sharp(Buffer.from(svg)).resize(512).png().toFile('public/icon-512.png');
await sharp(Buffer.from(full)).resize(180).flatten({ background: '#27500A' }).png().toFile('public/apple-touch-icon.png');
const inner = await sharp(Buffer.from(full)).resize(420).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background: '#27500A' } }).composite([{ input: inner }]).png().toFile('public/icon-maskable.png');
