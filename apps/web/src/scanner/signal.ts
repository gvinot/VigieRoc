/**
 * Le retour d'un scan en rafale, en plus de la réponse écrite (décision du 12/12 : « le retour
 * habituel du scan »). [HYPOTHÈSE H207] Un bip court et une vibration brève pour un équipement
 * ajouté ; un bip grave et deux vibrations pour un refus. Rien ne se passe si le téléphone ne le
 * permet pas (pas de son sans geste de l'utilisateur, pas de vibration sur iPhone) : la réponse
 * écrite reste la seule qui compte.
 */
export type ScanSignal = 'accepted' | 'refused';

const VIBRATION: Readonly<Record<ScanSignal, number | number[]>> = {
  accepted: 60,
  refused: [80, 60, 80],
};
const TONE_HZ: Readonly<Record<ScanSignal, number>> = { accepted: 1320, refused: 330 };
const TONE_S = 0.09;

let audio: AudioContext | undefined;

export function signalScan(kind: ScanSignal): void {
  try {
    // Absente sur certains navigateurs (iPhone), malgré son type.
    if ('vibrate' in navigator) navigator.vibrate(VIBRATION[kind]);
  } catch {
    // Vibration refusée : la réponse écrite suffit.
  }
  try {
    if (typeof AudioContext === 'undefined') return;
    audio ??= new AudioContext();
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.frequency.value = TONE_HZ[kind];
    gain.gain.value = 0.15;
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start();
    oscillator.stop(audio.currentTime + TONE_S);
  } catch {
    // Son refusé : la réponse écrite suffit.
  }
}
