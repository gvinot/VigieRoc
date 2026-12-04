/**
 * jsdom ne lit pas les images et ne dessine pas : les tests installent un faux lecteur et un faux
 * canevas, qui suivent ce que fait le navigateur. Le nom du fichier donne ses dimensions
 * (« face-4000x3000.jpg »), 4000 × 3000 par défaut ; un nom qui contient « illisible » est une image
 * que le navigateur ne sait pas lire. Le JPEG produit contient ses dimensions (« jpeg 1600x1200 »).
 */
export function installImageStubs(): void {
  // La vignette reçoit une adresse locale fictive.
  URL.createObjectURL = () => 'blob:vignette';
  URL.revokeObjectURL = () => undefined;

  globalThis.createImageBitmap = ((file: File) => {
    if (file.name.includes('illisible')) return Promise.reject(new Error('InvalidStateError'));
    const [, w = '4000', h = '3000'] = /(\d+)x(\d+)/.exec(file.name) ?? [];
    return Promise.resolve({ width: Number(w), height: Number(h), close: () => undefined });
  }) as unknown as typeof createImageBitmap;

  HTMLCanvasElement.prototype.getContext = function getContext() {
    return { drawImage: () => undefined };
  } as unknown as typeof HTMLCanvasElement.prototype.getContext;

  HTMLCanvasElement.prototype.toBlob = function toBlob(
    this: HTMLCanvasElement,
    callback: BlobCallback,
    type?: string,
  ) {
    callback(
      new Blob(
        [`jpeg ${String(this.width)}x${String(this.height)}`],
        type === undefined ? {} : { type },
      ),
    );
  };
}
