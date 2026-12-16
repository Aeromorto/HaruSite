import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const publicDir = path.join(root, "public");

// Keep these widths in sync with the `widths` passed to <ResponsiveImage /> in
// the app. Variants live next to their source as `<name>-<width>.<format>`.
const sets = {
  "background/hero-bamboo.jpg": [640, 800, 960, 1280, 1920],
  "background/hero-2.jpg": [640, 800, 960, 1280, 1920],
  "background/contact-horses.jpg": [640, 800, 960, 1280, 1920],
  "background/marca-crina.jpg": [480, 640, 768, 1080],
  "logos/logo-light.png": [192, 288, 384, 480, 587],
  "logos/logo-olive.png": [64, 128, 256, 544],
};

// Large photographic backgrounds tolerate lower AVIF quality; product cards and
// logos keep a little more detail.
const avifQuality = {
  "background/hero-bamboo.jpg": 36,
  "background/hero-2.jpg": 36,
  "background/contact-horses.jpg": 36,
  "background/marca-crina.jpg": 40,
};

// Every product photo can be shown in a card (about 400px), the product page
// (about 600-700px) or a small thumbnail/cart line.
const productImages = [
  "product-escova.jpg",
  "product-escova-2.jpg",
  "product-escova-3.jpg",
  "product-escova-4.jpg",
  "product-kit.jpg",
  "product-casa-1.jpg",
  "product-casa-2.jpg",
  "product-casa-3.jpg",
  "product-casa-4.jpg",
  "product-suporte.jpg",
  "product-suporte-2.jpg",
  "product-suporte-3.jpg",
  "product-suporte-4.jpg",
];
for (const file of productImages) {
  sets[`background/${file}`] = [160, 480, 640, 800, 1024];
  avifQuality[`background/${file}`] = 42;
}

const essayImages = [
  "materia-01-1.jpg",
  "materia-01-2.jpg",
  "materia-01-3.jpg",
  "materia-01-4.jpg",
  "materia-02-1.jpg",
  "materia-02-2.jpg",
  "materia-02-3.jpg",
  "materia-02-4.jpg",
  "materia-03-1.jpg",
  "materia-03-2.jpg",
  "materia-03-3.jpg",
  "materia-03-4.jpg",
];
for (const file of essayImages) {
  sets[`background/${file}`] = [480, 800, 1200];
}

function variantPath(input, width, extension) {
  const dir = path.dirname(input);
  const name = path.basename(input, path.extname(input));
  return path.join(dir, `${name}-${width}.${extension}`);
}

const entries = Object.entries(sets);
let generated = 0;

for (const [relative, widths] of entries) {
  const input = path.join(publicDir, relative);
  const metadata = await sharp(input).metadata();
  if (!metadata.width) throw new Error(`Missing width for ${relative}`);

  for (const width of widths) {
    if (width > metadata.width) {
      throw new Error(
        `${relative} is ${metadata.width}px wide; cannot generate ${width}px variant`,
      );
    }
    const avif = variantPath(input, width, "avif");
    const webp = variantPath(input, width, "webp");
    const avifQ = avifQuality[relative] ?? 45;
    await Promise.all([
      sharp(input)
        .rotate()
        .resize({ width, withoutEnlargement: true })
        .avif({ quality: avifQ, effort: 4 })
        .toFile(avif),
      sharp(input)
        .rotate()
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: 80, effort: 4 })
        .toFile(webp),
    ]);
    generated += 2;
  }
}

console.log(`Generated ${generated} image variants.`);
