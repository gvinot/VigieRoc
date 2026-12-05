/**
 * INV-07 : le QR d'une étiquette contient le code seul (D-24 révisée). Il est écrit, tracé avec sa
 * zone de silence, puis relu par le lecteur du scanner : on relit exactement le code.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { prepareZXingModule as prepareReader, readBarcodes } from 'zxing-wasm/reader';
import { beforeAll, describe, expect, it } from 'vitest';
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
