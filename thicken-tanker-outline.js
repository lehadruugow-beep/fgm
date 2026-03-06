/**
 * Утолщает только круговую обводку (метку) у значка «Перехват танкеров»,
 * чтобы она соответствовала толщине обводки у «Инфраструктуры».
 * Запуск: npm install sharp && node thicken-tanker-outline.js
 */
const path = require('path');
const sharp = require('sharp');

const iconsDir = path.join(__dirname, 'icons');
const tankerPath = path.join(iconsDir, 'event-icon-tanker.png');

// Количество проходов расширения обводки (больше = толще)
const DILATE_PASSES = 2;

function getIdx(x, y, width, channels) {
  return (y * width + x) * channels;
}

function isOpaque(data, idx, channels) {
  return data[idx + 3] > 128;
}

function isTransparent(data, idx, channels) {
  return data[idx + 3] < 128;
}

async function main() {
  const { data, info } = await sharp(tankerPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;

  let current = Buffer.from(data);
  let next = Buffer.alloc(data.length);
  current.copy(next);

  // Dilation: расширяем только обводку (пиксели на границе с прозрачностью)
  for (let pass = 0; pass < DILATE_PASSES; pass++) {
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = getIdx(x, y, width, channels);
        if (!isOpaque(current, idx, channels)) continue;

        // Проверяем, есть ли прозрачный сосед — это пиксель обводки
        let hasTransparentNeighbor = false;
        const neighbors = [
          [-1, -1], [-1, 0], [-1, 1],
          [0, -1], [0, 1],
          [1, -1], [1, 0], [1, 1]
        ];
        for (const [dx, dy] of neighbors) {
          const ni = getIdx(x + dx, y + dy, width, channels);
          if (isTransparent(current, ni, channels)) {
            hasTransparentNeighbor = true;
            break;
          }
        }

        if (!hasTransparentNeighbor) continue;

        // Копируем цвет этого пикселя во все прозрачные соседи
        const r = current[idx];
        const g = current[idx + 1];
        const b = current[idx + 2];
        const a = current[idx + 3];

        for (const [dx, dy] of neighbors) {
          const ni = getIdx(x + dx, y + dy, width, channels);
          if (isTransparent(current, ni, channels)) {
            next[ni] = r;
            next[ni + 1] = g;
            next[ni + 2] = b;
            next[ni + 3] = a;
          }
        }
      }
    }
    const tmp = current;
    current = next;
    next = tmp;
    current.copy(next);
  }

  await sharp(current, { raw: { width, height, channels } })
    .png()
    .toFile(tankerPath);

  console.log('OK: event-icon-tanker.png — обводка утолщена');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
