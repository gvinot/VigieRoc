/**
 * Le décodeur des QR (décision du 07/12, [HYPOTHÈSE H141]). Le BarcodeDetector du navigateur
 * quand il existe et lit le format QR (Chrome sur Android) : il s'appuie sur le téléphone, plus
 * rapide. Sinon (Safari, iPhone, Firefox), zxing-wasm, servi par l'application elle-même plutôt
 * que par le CDN que la bibliothèque appelle par défaut : rien ne part vers un tiers.
 */
import { BarcodeDetector as ZxingDetector, prepareZXingModule } from 'barcode-detector/ponyfill';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

export type DecoderKind = 'native' | 'zxing';

export const DECODER_LABELS: Readonly<Record<DecoderKind, string>> = {
  native: 'BarcodeDetector du navigateur',
  zxing: 'zxing-wasm',
};

export interface QrDecoder {
  readonly kind: DecoderKind;
  /** Le texte du premier QR lu, ou rien. */
  detect(source: ImageBitmapSource): Promise<string | undefined>;
}

/** Ce que le navigateur expose, quand il a la Barcode Detection API. */
interface NativeDetectorClass {
  new (options: { formats: string[] }): {
    detect(source: ImageBitmapSource): Promise<{ rawValue: string }[]>;
  };
  getSupportedFormats?: () => Promise<string[]>;
}

function nativeDetectorClass(): NativeDetectorClass | undefined {
  const candidate = (globalThis as { BarcodeDetector?: unknown }).BarcodeDetector;
  return typeof candidate === 'function' ? (candidate as NativeDetectorClass) : undefined;
}

async function createDecoder(): Promise<QrDecoder> {
  const Native = nativeDetectorClass();
  if (Native?.getSupportedFormats) {
    try {
      if ((await Native.getSupportedFormats()).includes('qr_code')) {
        const native = new Native({ formats: ['qr_code'] });
        return {
          kind: 'native',
          detect: async (source) => (await native.detect(source))[0]?.rawValue,
        };
      }
    } catch {
      // Un détecteur qui refuse de démarrer : zxing prend le relais.
    }
  }
  prepareZXingModule({
    overrides: {
      locateFile: (path: string, prefix: string) =>
        path.endsWith('.wasm') ? wasmUrl : prefix + path,
    },
  });
  const zxing = new ZxingDetector({ formats: ['qr_code'] });
  return {
    kind: 'zxing',
    detect: async (source) => (await zxing.detect(source))[0]?.rawValue,
  };
}

let decoder: Promise<QrDecoder> | undefined;

/** Le décodeur, choisi une fois par session. */
export function qrDecoder(): Promise<QrDecoder> {
  decoder ??= createDecoder();
  return decoder;
}

/** Pour les tests : le prochain appel choisit de nouveau. */
export function forgetQrDecoder(): void {
  decoder = undefined;
}
