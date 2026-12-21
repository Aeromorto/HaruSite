import path from "node:path";
import sharp from "sharp";

// Gera o conjunto de ícones (favicon, apple-touch-icon e .ico) a partir da
// logo atual (cavalo + bambu) em olive sobre um quadrado arredondado marfim.
// Uso: node scripts/generate-icons.mjs
const root = process.cwd();
const logosDir = path.join(root, "public", "logos");
const source = path.join(logosDir, "logo-olive.png");

const IVORY = "#f6f1e8";
const ROUNDED_RADIUS = 0.22; // proporção do lado usada nos cantos arredondados
const CONTENT_RATIO = 0.84; // área ocupada pela logo dentro do ícone
const APPLE_SIZE = 180;

function roundedBackground(size) {
  const radius = Math.round(size * ROUNDED_RADIUS);
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">` +
      `<rect width="${size}" height="${size}" rx="${radius}" ry="${radius}" fill="${IVORY}"/>` +
      `</svg>`,
  );
}

function squareBackground(size) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">` +
      `<rect width="${size}" height="${size}" fill="${IVORY}"/>` +
      `</svg>`,
  );
}

async function iconPng(size, { rounded }) {
  const box = Math.round(size * CONTENT_RATIO);
  const logo = await sharp(source)
    .trim()
    .resize({ width: box, height: box, fit: "inside", withoutEnlargement: true })
    .png()
    .toBuffer();

  return sharp(rounded ? roundedBackground(size) : squareBackground(size))
    .composite([{ input: logo, gravity: "center" }])
    .png()
    .toBuffer();
}

function buildIco(entries) {
  const headerSize = 6;
  const dirEntrySize = 16;
  const header = Buffer.alloc(headerSize + dirEntrySize * entries.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);

  let offset = header.length;
  entries.forEach(({ size, data }, index) => {
    const base = headerSize + dirEntrySize * index;
    header.writeUInt8(size >= 256 ? 0 : size, base);
    header.writeUInt8(size >= 256 ? 0 : size, base + 1);
    header.writeUInt8(0, base + 2);
    header.writeUInt8(0, base + 3);
    header.writeUInt16LE(1, base + 4);
    header.writeUInt16LE(32, base + 6);
    header.writeUInt32LE(data.length, base + 8);
    header.writeUInt32LE(offset, base + 12);
    offset += data.length;
  });

  return Buffer.concat([header, ...entries.map(({ data }) => data)]);
}

const roundedSizes = [16, 32, 48, 64, 256, 512];
const rounded = {};
for (const size of roundedSizes) {
  rounded[size] = await iconPng(size, { rounded: true });
}

await Promise.all([
  sharp(rounded[512]).toFile(path.join(logosDir, "favicon.png")),
  sharp(rounded[48]).toFile(path.join(logosDir, "favicon-48.png")),
  sharp(rounded[32]).toFile(path.join(logosDir, "favicon-32.png")),
  sharp(rounded[16]).toFile(path.join(logosDir, "favicon-16.png")),
  sharp(await iconPng(APPLE_SIZE, { rounded: false })).toFile(
    path.join(logosDir, "apple-touch.png"),
  ),
]);

const ico = buildIco(
  [16, 32, 48, 256].map((size) => ({ size, data: rounded[size] })),
);
const { writeFile } = await import("node:fs/promises");
await writeFile(path.join(root, "app", "favicon.ico"), ico);

console.log("Generated favicons, apple-touch.png and app/favicon.ico.");
