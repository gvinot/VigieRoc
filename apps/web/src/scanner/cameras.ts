/**
 * Le choix de la caméra arrière (décision du 07/12, [HYPOTHÈSE H139]). Un téléphone récent a
 * plusieurs caméras à l'arrière : la principale, un grand-angle, parfois un macro ou un
 * téléobjectif. Le navigateur donne souvent la première venue, qui ne fait pas toujours la mise au
 * point de près. On choisit la principale : les noms des caméras (lisibles une fois la caméra
 * autorisée) écartent le grand-angle, le macro et le reste ; parmi les autres, la première qui
 * propose la mise au point continue l'emporte.
 */

/** Une caméra vue par `enumerateDevices`, après l'autorisation : avant, son nom est vide. */
export interface CameraDevice {
  readonly deviceId: string;
  readonly label: string;
}

const REAR = /back|rear|environment|arrière|arriere/i;
/** Les caméras secondaires, par leur nom (Android, iPhone, en anglais ou en français). */
const SECONDARY =
  /wide|ultra|macro|tele|depth|profondeur|grand[- ]?angle|infrared|infrarouge|\bir\b|\btof\b/i;
/** Les caméras virtuelles de l'iPhone, qui en combinent plusieurs. */
const COMBINED = /dual|triple|double/i;

/** Une caméra arrière, d'après son nom. */
export function isRearCamera(device: CameraDevice): boolean {
  return REAR.test(device.label);
}

/** 0 : la principale probable ; 1 : une caméra combinée ; 2 : une caméra secondaire. */
export function cameraRank(label: string): number {
  if (SECONDARY.test(label)) return 2;
  if (COMBINED.test(label)) return 1;
  return 0;
}

/** Le numéro d'une caméra Android (« camera2 0, facing back ») : la 0 est la principale. */
function androidIndex(label: string): number {
  const match = /camera2?\s*(\d+)/i.exec(label);
  return match?.[1] === undefined ? Number.MAX_SAFE_INTEGER : Number(match[1]);
}

/**
 * Les caméras arrière, la principale probable d'abord : par rang, puis par numéro Android, puis
 * dans l'ordre du navigateur. Sans nom (caméra pas encore autorisée), aucune ne se reconnaît.
 */
export function orderRearCameras(devices: readonly CameraDevice[]): CameraDevice[] {
  return devices
    .map((device, order) => ({ device, order }))
    .filter(({ device }) => isRearCamera(device))
    .sort(
      (a, b) =>
        cameraRank(a.device.label) - cameraRank(b.device.label) ||
        androidIndex(a.device.label) - androidIndex(b.device.label) ||
        a.order - b.order,
    )
    .map(({ device }) => device);
}

/** La caméra suivante, pour « Changer de caméra » : on fait le tour, puis on revient. */
export function nextCamera(
  cameras: readonly CameraDevice[],
  currentId: string | undefined,
): CameraDevice | undefined {
  if (cameras.length < 2) return undefined;
  const at = cameras.findIndex((c) => c.deviceId === currentId);
  return cameras[(at + 1) % cameras.length];
}

const STORAGE_KEY = 'vigieroc.camera';

/** La caméra choisie par « Changer de caméra », gardée sur l'appareil. */
export function readStoredCamera(): CameraDevice | undefined {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return undefined;
    const value: unknown = JSON.parse(raw);
    if (
      typeof value === 'object' &&
      value !== null &&
      'deviceId' in value &&
      typeof value.deviceId === 'string' &&
      'label' in value &&
      typeof value.label === 'string'
    ) {
      return { deviceId: value.deviceId, label: value.label };
    }
  } catch {
    // Stockage indisponible (navigation privée) ou valeur abîmée : pas de choix gardé.
  }
  return undefined;
}

export function storeCamera(camera: CameraDevice): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ deviceId: camera.deviceId, label: camera.label }),
    );
  } catch {
    // Le choix vaut alors pour la session seulement.
  }
}

/** Retrouve la caméra gardée parmi celles du téléphone : par identifiant, sinon par nom. */
export function findStoredCamera(
  cameras: readonly CameraDevice[],
  stored: CameraDevice | undefined,
): CameraDevice | undefined {
  if (!stored) return undefined;
  return (
    cameras.find((c) => c.deviceId === stored.deviceId) ??
    (stored.label ? cameras.find((c) => c.label === stored.label) : undefined)
  );
}
