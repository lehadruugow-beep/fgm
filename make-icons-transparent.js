/**
 * Делает белый и светло-серый фон у PNG-иконок прозрачным.
 * Запуск: npm install sharp && node make-icons-transparent.js
 */
const path = require('path');
const fs = require('fs');

const iconsDir = process.env.ICONS_DIR || path.join(__dirname, 'icons');
const files = [
  'event-icon-military.png',
  'event-icon-tanker.png',
  'event-icon-drone.png',
  'event-icon-jets.png',
  'event-icon-wall-shovel.png',
  'event-icon-infrastructure.png',
  'event-icon-base.png' // военная база (НАТО/Россия)
];

// Убираем фон и «шашечку»: светлые и серые пиксели делаем полностью прозрачными
const LUMINANCE_THRESHOLD = 200;   // (r+g+b)/3 >= это → прозрачно (белый, голубой)
const GRAY_THRESHOLD = 245;        // серые пиксели (r≈g≈b, lum 160..245) — типичная шашечка
const ALPHA_THRESHOLD = 240;       // полупрозрачные → полностью прозрачные

function isGray(r, g, b) {
  const lum = (r + g + b) / 3;
  const diff = Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(b - r));
  return diff <= 25 && lum >= 160 && lum <= GRAY_THRESHOLD;
}

async function main() {
  let sharp;
  try {
    sharp = require('sharp');
  } catch (e) {
    console.error('Установите sharp: npm install sharp');
    process.exit(1);
  }

  for (const file of files) {
    const filePath = path.join(iconsDir, file);
    if (!fs.existsSync(filePath)) {
      console.log('Пропуск (нет файла):', file);
      continue;
    }
    try {
      const { data, info } = await sharp(filePath)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const { width, height, channels } = info;
      for (let i = 0; i < data.length; i += channels) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const a = data[i + 3];
        const lum = (r + g + b) / 3;
        const isLight = lum >= LUMINANCE_THRESHOLD;
        const isGrayPixel = isGray(r, g, b);
        const isSemiTransparent = a < ALPHA_THRESHOLD && a > 0;
        if (isLight || isGrayPixel || isSemiTransparent) {
          data[i + 3] = 0;
        }
      }
      await sharp(data, { raw: { width, height, channels } })
        .png()
        .toFile(filePath);
      console.log('OK:', file);
    } catch (err) {
      console.error('Ошибка', file, err.message);
    }
  }
  console.log('Готово.');
}

main()
  .then(() => process.exit(0))
  .catch(err => { console.error(err); process.exit(1); });
