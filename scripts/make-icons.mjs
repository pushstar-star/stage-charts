/**
 * Generates the PWA icon set from a vector source.
 *
 * The mark is a guitar chord diagram: readable at 40px on a home screen, and
 * built from plain shapes so it rasterises identically everywhere without
 * depending on a font being installed.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const publicDir = join(dirname(fileURLToPath(import.meta.url)), "..", "public");

const INK = "#f4f0e7";
const ORANGE = "#ff5b22";
const BACKGROUND = "#0d0d0d";

/**
 * @param {number} size    canvas size in px
 * @param {number} inset   fraction of the canvas kept clear around the mark;
 *                         maskable icons need room for the platform's crop
 * @param {boolean} rounded
 */
function chordDiagram(size, inset, rounded) {
  const pad = size * inset;
  const box = size - pad * 2;

  // Diagram grid: 4 strings across, 4 fret spaces down.
  const strings = 4;
  // Three fret spaces, so a fingering dot clears the nut instead of sitting on it.
  const frets = 3;
  const stringGap = box / (strings - 1);
  const fretGap = box / frets;
  const stroke = Math.max(2, size * 0.028);
  const nut = stroke * 1.6;
  const dot = size * 0.058;

  const lines = [];

  // Nut across the top.
  lines.push(
    `<rect x="${pad - stroke / 2}" y="${pad}" width="${box + stroke}" height="${nut}" rx="${nut / 2}" fill="${INK}"/>`,
  );

  for (let i = 0; i < strings; i += 1) {
    const x = pad + i * stringGap;
    lines.push(
      `<rect x="${x - stroke / 2}" y="${pad}" width="${stroke}" height="${box}" rx="${stroke / 2}" fill="${INK}" opacity="0.92"/>`,
    );
  }

  for (let i = 1; i <= frets; i += 1) {
    const y = pad + i * fretGap;
    lines.push(
      `<rect x="${pad - stroke / 2}" y="${y - stroke / 2}" width="${box + stroke}" height="${stroke}" rx="${stroke / 2}" fill="${INK}" opacity="0.55"/>`,
    );
  }

  // Fingering: a shape that reads as a real chord rather than random dots.
  const dots = [
    [1, 1],
    [2, 2],
    [3, 2],
  ];
  for (const [stringIndex, fretIndex] of dots) {
    const cx = pad + stringIndex * stringGap;
    const cy = pad + fretIndex * fretGap - fretGap / 2;
    lines.push(`<circle cx="${cx}" cy="${cy}" r="${dot}" fill="${ORANGE}"/>`);
  }

  const radius = rounded ? size * 0.22 : 0;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${radius}" fill="${BACKGROUND}"/>
  ${lines.join("\n  ")}
</svg>`;
}

const targets = [
  { file: "icon-192.png", size: 192, inset: 0.19, rounded: false },
  { file: "icon-512.png", size: 512, inset: 0.19, rounded: false },
  // iOS applies its own rounding, and never a mask, so it gets the tighter art.
  { file: "apple-touch-icon.png", size: 180, inset: 0.17, rounded: false },
  // Maskable art must survive an aggressive circular crop.
  { file: "icon-maskable-512.png", size: 512, inset: 0.28, rounded: false },
];

await mkdir(publicDir, { recursive: true });

for (const target of targets) {
  const svg = chordDiagram(target.size, target.inset, target.rounded);
  await sharp(Buffer.from(svg)).png().toFile(join(publicDir, target.file));
  console.log(`wrote ${target.file} (${target.size}px)`);
}

await writeFile(join(publicDir, "favicon.svg"), chordDiagram(64, 0.14, true), "utf8");
console.log("wrote favicon.svg");
