/**
 * Le QR d'une étiquette du club : il contient le code seul, par exemple BAU-00011 (D-24 révisée
 * le 25/11 ; phase D, « Conséquence pour les QR »). Il est écrit par zxing-wasm, la bibliothèque
 * qui le lit au scan, et son module est servi par l'application, comme celui du lecteur.
 */
import { prepareZXingModule, writeBarcode } from 'zxing-wasm/writer';
import wasmUrl from 'zxing-wasm/writer/zxing_writer.wasm?url';

/** La matrice d'un QR, sans zone de silence : `dark[y * size + x]` pour un module sombre. */
export interface QrMatrix {
  readonly size: number;
  readonly dark: readonly boolean[];
}

/** Ce que l'application règle du module : d'où vient son binaire. */
interface WriterModuleOverrides {
  readonly locateFile?: (path: string, prefix: string) => string;
  readonly wasmBinary?: Uint8Array;
}

let prepared = false;

/** Le navigateur charge le module depuis le site ; un test en Node lui donne le binaire. */
export function prepareQrWriter(
  overrides: WriterModuleOverrides = {
    locateFile: (path: string, prefix: string) =>
      path.endsWith('.wasm') ? wasmUrl : prefix + path,
  },
): void {
  prepareZXingModule({ overrides });
  prepared = true;
}

export async function qrMatrix(code: string): Promise<QrMatrix> {
  if (!prepared) prepareQrWriter();
  // Correction M : 15 % de l'étiquette peut s'abîmer sans perdre la lecture.
  const { error, symbol } = await writeBarcode(code, { format: 'QRCode', options: 'ecLevel=M' });
  if (error) throw new Error(`QR impossible pour ${code} : ${error}`);
  if (symbol.width !== symbol.height) throw new Error(`QR non carré pour ${code}`);
  return { size: symbol.width, dark: Array.from(symbol.data, (value) => value === 0) };
}

/** La zone de silence de la norme : quatre modules clairs autour du QR. */
export const QUIET_ZONE = 4;

/** Le tracé des modules sombres, dans un carré de `size + 2 × QUIET_ZONE` unités. */
export function qrPath({ size, dark }: QrMatrix): string {
  let path = '';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (dark[y * size + x])
        path += `M${String(x + QUIET_ZONE)} ${String(y + QUIET_ZONE)}h1v1h-1z`;
    }
  }
  return path;
}
