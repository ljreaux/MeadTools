#!/usr/bin/env node
/**
 * Builds the app icon, Android adaptive icon layers, notification icon and
 * splash images from the website's honeycomb logo
 * (apps/web/public/icons/icon-512.png), so the app and the website's
 * home-screen icon stay the same mark.
 *
 * Run from the repository root after the logo changes:
 *   node apps/mobile/scripts/generate-app-icons.mjs
 *
 * The logo's black hexagon would vanish on dark backgrounds, so the dark
 * variants keep its colors and add an outline in the app's dark-mode text
 * color, which also fills the gaps between the shapes. The tinted iOS icon is
 * grayscale, where the system wants bright shapes, so its grey parts are
 * repainted instead and the gaps stay open.
 */
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const source = fileURLToPath(
  new URL("../../web/public/icons/icon-512.png", import.meta.url)
);
const out = (name) =>
  fileURLToPath(new URL(`../assets/images/${name}`, import.meta.url));

const SIZE = 1024;
/** Dark-mode foreground from packages/design-tokens (hsl 36 16% 82%). */
const DARK_FOREGROUND = [216, 211, 202];
/**
 * Radius, as a share of the canvas, that the whole mark fits inside for
 * images Android crops to a circle: the adaptive icon's 66dp safe zone of
 * 108dp, and the Android 12+ splash icon's circle of two thirds.
 */
const CIRCLE_SAFE_RADIUS = 0.3;
/** Outline width in logo pixels: just enough to close the gaps between the shapes. */
const OUTLINE = 7;

async function readLogo() {
  const { data, info } = await sharp(source)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let minX = info.width,
    minY = info.height,
    maxX = -1,
    maxY = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[(y * info.width + x) * 4 + 3] > 8) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
    }
  }
  const crop = {
    left: minX,
    top: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1
  };
  const cropped = await sharp(source)
    .extract(crop)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return withRadius({
    pixels: cropped.data,
    width: crop.width,
    height: crop.height
  });
}

/** Adds the farthest visible pixel's distance from the mark's center, for circle-safe sizing. */
function withRadius({ pixels, width, height }) {
  const cx = (width - 1) / 2,
    cy = (height - 1) / 2;
  let radius = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixels[(y * width + x) * 4 + 3] > 8)
        radius = Math.max(radius, Math.hypot(x - cx, y - cy));
    }
  }
  return { pixels, width, height, radius };
}

/** Returns a copy of the logo pixels with each opaque pixel passed through `paint`. */
function repaint(logo, paint) {
  const pixels = Buffer.from(logo.pixels);
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b] = paint(pixels[i], pixels[i + 1], pixels[i + 2]);
    pixels[i] = r;
    pixels[i + 1] = g;
    pixels[i + 2] = b;
  }
  return { ...logo, pixels };
}

/** The logo for dark backgrounds: its own colors over an outline in the dark-mode text color. */
function forDark(logo) {
  const width = logo.width + OUTLINE * 2,
    height = logo.height + OUTLINE * 2;
  const alphaAt = (x, y) =>
    x < 0 || y < 0 || x >= logo.width || y >= logo.height
      ? 0
      : logo.pixels[(y * logo.width + x) * 4 + 3];
  const brush = [];
  for (let dy = -OUTLINE; dy <= OUTLINE; dy++) {
    for (let dx = -OUTLINE; dx <= OUTLINE; dx++) {
      const cover = Math.min(1, OUTLINE + 0.5 - Math.hypot(dx, dy));
      if (cover > 0) brush.push([dx, dy, cover]);
    }
  }
  const pixels = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const lx = x - OUTLINE,
        ly = y - OUTLINE;
      let outline = 0;
      for (const [dx, dy, cover] of brush)
        outline = Math.max(outline, alphaAt(lx + dx, ly + dy) * cover);
      const top = alphaAt(lx, ly) / 255,
        i = (y * width + x) * 4,
        from = (ly * logo.width + lx) * 4;
      for (let c = 0; c < 3; c++) {
        pixels[i + c] = Math.round(
          DARK_FOREGROUND[c] * (1 - top) +
            (top ? logo.pixels[from + c] * top : 0)
        );
      }
      pixels[i + 3] = Math.round(outline);
    }
  }
  return withRadius({ pixels, width, height });
}

/** The logo for the grayscale tinted icon: grey parts take the dark-mode text color, gold and amber stay. */
const forTint = (logo) =>
  repaint(logo, (r, g, b) =>
    Math.max(r, g, b) - Math.min(r, g, b) < 40 ? DARK_FOREGROUND : [r, g, b]
  );

/** A one-color silhouette that keeps the logo's transparent gaps. */
const silhouette = (logo) => repaint(logo, () => [255, 255, 255]);

/** Places the logo centered on a square canvas, scaled by `scale` (logo pixels → canvas pixels). */
async function place(
  logo,
  { size = SIZE, scale, background = { r: 0, g: 0, b: 0, alpha: 0 } }
) {
  const width = Math.round(logo.width * scale);
  const height = Math.round(logo.height * scale);
  const mark = await sharp(logo.pixels, {
    raw: { width: logo.width, height: logo.height, channels: 4 }
  })
    .resize(width, height, { kernel: "lanczos3" })
    .png()
    .toBuffer();
  return sharp({
    create: { width: size, height: size, channels: 4, background }
  }).composite([
    {
      input: mark,
      left: Math.round((size - width) / 2),
      top: Math.round((size - height) / 2)
    }
  ]);
}

const widthScale = (logo, share, size = SIZE) => (share * size) / logo.width;
const circleScale = (logo, size = SIZE) =>
  (CIRCLE_SAFE_RADIUS * size) / logo.radius;

async function write(name, image, { flatten } = {}) {
  // App Store icons must not have an alpha channel at all, not just be opaque.
  const pipeline = flatten
    ? sharp(await image.png().toBuffer())
        .flatten({ background: flatten })
        .removeAlpha()
    : image;
  await pipeline.png({ compressionLevel: 9 }).toFile(out(name));
  console.log(`wrote assets/images/${name}`);
}

const logo = await readLogo();
const dark = forDark(logo);
const tint = forTint(logo);
const white = { r: 255, g: 255, b: 255, alpha: 1 };
const black = { r: 0, g: 0, b: 0, alpha: 1 };

// iOS and the default icon: opaque, the mark on white like the website's home-screen icon.
await write(
  "icon.png",
  await place(logo, { scale: widthScale(logo, 0.72), background: white }),
  { flatten: white }
);
// iOS dark: transparent, so the system draws its dark backdrop behind the outlined mark.
await write(
  "ios-icon-dark.png",
  await place(dark, { scale: widthScale(dark, 0.72) })
);
// iOS tinted: an opaque grayscale image; brighter parts take more of the user's tint.
const tinted = await (
  await place(tint, { scale: widthScale(logo, 0.72), background: black })
)
  .png()
  .toBuffer();
await write("ios-icon-tinted.png", sharp(tinted).grayscale(), {
  flatten: black
});

// Android adaptive icon layers; the background is a plain color in app.json.
await write(
  "android-icon-foreground.png",
  await place(logo, { scale: circleScale(logo) })
);
await write(
  "android-icon-monochrome.png",
  await place(silhouette(logo), { scale: circleScale(logo) })
);
// Android notification icon: 96×96, white on transparent.
await write(
  "notification-icon.png",
  await place(silhouette(logo), { size: 96, scale: widthScale(logo, 0.9, 96) })
);

// Splash: the whole mark inside the circle Android 12+ shows, on the light and dark backgrounds.
await write("splash-icon.png", await place(logo, { scale: circleScale(logo) }));
await write(
  "splash-icon-dark.png",
  await place(dark, { scale: circleScale(dark) })
);

await write(
  "favicon.png",
  await place(logo, { size: 48, scale: widthScale(logo, 0.9, 48) })
);
