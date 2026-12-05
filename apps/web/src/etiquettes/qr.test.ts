/**
 * INV-07 : le QR d'une étiquette contient le code seul (D-24 révisée). Il est écrit, tracé avec sa
 * zone de silence, puis relu par le lecteur du scanner : on relit exactement le code.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { prepareZXingModule as prepareReader, readBarcodes } from 'zxing-wasm/reader';
import { beforeAll, describe, expect, it } from 'vitest';
import { LABEL_FORMATS } from './gabarits';
import { prepareQrWriter, qrMatrix, qrPath, QUIET_ZONE, type QrMatrix } from './qr';

const require = createRequire(import.meta.url);
const wasm = (name: string) => readFileSync(require.resolve(`zxing-wasm/${name}`));

beforeAll(() => {
  // En Node, les modules viennent du disque plutôt que du site.
  prepareQrWriter({ wasmBinary: wasm('writer/zxing_writer.wasm') });
  prepareReader({ overrides: { wasmBinary: wasm('reader/zxing_reader.wasm') } });
});

/** L'image du QR, zone de silence comprise, à 4 pixels par module : ce que voit la caméra. */
function raster({ size, dark }: QrMatrix, scale = 4) {
  const side = (size + 2 * QUIET_ZONE) * scale;
  const data = new Uint8ClampedArray(side * side * 4).fill(255);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!dark[y * size + x]) continue;
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const i = (((y + QUIET_ZONE) * scale + dy) * side + (x + QUIET_ZONE) * scale + dx) * 4;
          data[i] = data[i + 1] = data[i + 2] = 0;
        }
      }
    }
  }
  return { data, width: side, height: side, colorSpace: 'srgb' as const };
}

describe('Le QR d’une étiquette', () => {
  it.each(['BAU-00011', 'BAU-00001', 'CAS-00023', 'DEG-00047'])(
    '%s : le lecteur du scan relit le code seul',
    async (code) => {
      const matrix = await qrMatrix(code);
      const read = await readBarcodes(raster(matrix), { formats: ['QRCode'] });
      expect(read.map((r) => r.text)).toEqual([code]);
    },
  );

  it('le tracé reprend chaque module sombre, décalé de la zone de silence', async () => {
    const matrix = await qrMatrix('BAU-00011');
    const path = qrPath(matrix);
    const modules = [...path.matchAll(/M(\d+) (\d+)h1v1h-1z/g)].map(([, x, y]) => [
      Number(x) - QUIET_ZONE,
      Number(y) - QUIET_ZONE,
    ]);
    expect(modules.length).toBe(matrix.dark.filter(Boolean).length);
    for (const [x = -1, y = -1] of modules) expect(matrix.dark[y * matrix.size + x]).toBe(true);
    // Le motif de repérage occupe le coin haut-gauche.
    expect(modules).toContainEqual([0, 0]);
  });
});

/**
 * Le QR imprimé à `sideMm` (zone de silence comprise), vu à `dpi` points par pouce : chaque pixel
 * prend le gris de la part sombre qu'il couvre (16 × 16 échantillons), puis un flou de `blur`
 * pixels, comme une imprimante ou une caméra qui ne tombent pas juste sur les modules.
 */
function printed({ size, dark }: QrMatrix, sideMm: number, dpi: number, blur = 0) {
  const units = size + 2 * QUIET_ZONE;
  const side = Math.round((sideMm / 25.4) * dpi);
  const grey = new Float64Array(side * side);
  const samples = 16;
  for (let py = 0; py < side; py++) {
    for (let px = 0; px < side; px++) {
      let covered = 0;
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const x = Math.floor(((px + (sx + 0.5) / samples) / side) * units) - QUIET_ZONE;
          const y = Math.floor(((py + (sy + 0.5) / samples) / side) * units) - QUIET_ZONE;
          if (x >= 0 && y >= 0 && x < size && y < size && dark[y * size + x]) covered++;
        }
      }
      grey[py * side + px] = 255 * (1 - covered / (samples * samples));
    }
  }
  const out = blur > 0 ? boxBlur(grey, side, blur) : grey;
  // Une marge blanche autour, comme l'étiquette autour du QR.
  const margin = side;
  const full = side + 2 * margin;
  const data = new Uint8ClampedArray(full * full * 4).fill(255);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const i = ((y + margin) * full + x + margin) * 4;
      data[i] = data[i + 1] = data[i + 2] = out[y * side + x] ?? 255;
    }
  }
  return { data, width: full, height: full, colorSpace: 'srgb' as const };
}

function boxBlur(grey: Float64Array, side: number, radius: number) {
  const out = new Float64Array(grey.length);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      let sum = 0;
      let n = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          sum += xx < 0 || yy < 0 || xx >= side || yy >= side ? 255 : (grey[yy * side + xx] ?? 255);
          n++;
        }
      }
      out[y * side + x] = sum / n;
    }
  }
  return out;
}

describe('Le QR de 10 mm se lit (demande du club du 05/12)', () => {
  it('tout code du format AAA-NNNNN tient dans un QR de 21 modules : 0,34 mm par module à 10 mm', async () => {
    for (const code of ['BAU-00011', 'ZZZ-99999', 'DEG-00147']) {
      expect((await qrMatrix(code)).size).toBe(21);
    }
    const moduleMm = LABEL_FORMATS[10].qrMm / (21 + 2 * QUIET_ZONE);
    expect(moduleMm).toBeCloseTo(0.345, 3);
  });

  // Limite constatée : net, il se lit jusqu'à 100 ppp (1,4 pixel par module) ; flou sur 3 × 3
  // pixels, il lui faut 180 ppp (2,5 pixels par module), et 150 ppp ne suffisent plus. Une
  // simulation : l'essai avec les téléphones du club reste à faire.
  it.each([
    // cas, ppp, flou en pixels
    ['imprimé à 300 ppp', 300, 0],
    ['imprimé à 300 ppp, un peu baveux', 300, 1],
    ['vu à 150 ppp, 2 pixels par module', 150, 0],
    ['vu à 100 ppp, 1,4 pixel par module', 100, 0],
    ['vu à 180 ppp, flou', 180, 1],
  ] as const)('BAU-00011, %s : le lecteur du scan relit le code', async (_label, dpi, blur) => {
    const matrix = await qrMatrix('BAU-00011');
    const read = await readBarcodes(printed(matrix, 10, dpi, blur), { formats: ['QRCode'] });
    expect(read.map((r) => r.text)).toEqual(['BAU-00011']);
  });
});
