import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

const svg = await readFile(new URL("../public/logo.svg", import.meta.url));

async function render(size, padding, background) {
  const inner = Math.round(size * (1 - padding * 2));
  const logo = await sharp(svg, { density: 600 })
    .resize({ width: inner, height: inner, fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();

  const top = Math.round((size - inner) / 2);

  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background,
    },
  })
    .composite([{ input: logo, top, left: top }])
    .png()
    .toBuffer();
}

const white = { r: 255, g: 255, b: 255, alpha: 1 };
const blue = { r: 5, g: 76, b: 120, alpha: 1 };

const outputs = [
  ["icon-192.png", await render(192, 0.12, white)],
  ["icon-512.png", await render(512, 0.12, white)],
  ["maskable-512.png", await render(512, 0.22, white)],
  ["apple-touch-icon.png", await render(180, 0.1, white)],
];

for (const [name, buffer] of outputs) {
  await writeFile(new URL(`../public/icons/${name}`, import.meta.url), buffer);
  console.log(`gerado public/icons/${name}`);
}

// versão com fundo azul, usada como imagem de compartilhamento
const og = await sharp({
  create: { width: 1200, height: 630, channels: 4, background: blue },
})
  .composite([
    {
      input: await sharp(svg, { density: 600 })
        .resize({ width: 520 })
        .png()
        .toBuffer(),
      top: 200,
      left: 340,
    },
  ])
  .png()
  .toBuffer();

await writeFile(new URL("../public/icons/og.png", import.meta.url), og);
console.log("gerado public/icons/og.png");
