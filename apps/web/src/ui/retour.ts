/**
 * Le bouton Retour de l'en-tête (design system, EnTete ; demande du 06/12, [VALIDÉ le 06/12],
 * [HYPOTHÈSE H99]). Il revient à l'écran précédent. Sur un écran ouvert directement (QR, lien,
 * page rechargée sans écran avant elle), il mène à l'écran parent : une fiche mène à
 * l'Inventaire, la première étape d'une saisie à l'écran d'où elle part. Les étapes suivantes
 * reviennent à l'étape d'avant : chaque écran de saisie s'en charge.
 */
import { useLocation, useNavigate } from 'react-router';

/** Les écrans racines de la barre du bas : pas de Retour, la place reste au futur logo. */
export const ROOT_PATHS = [
  '/accueil',
  '/inventaire',
  '/operations',
  '/operations/anomalies',
  '/operations/rebuts',
  '/operations/sorties',
  '/plus',
  // Section 11 : Mon compte, racine de la barre de l'adhérent.
  '/compte',
] as const;

/** Le parent de chaque écran, dans l'ordre : la première adresse qui correspond l'emporte. */
const PARENTS: readonly (readonly [RegExp, (match: RegExpMatchArray) => string])[] = [
  // Le scanner est l'entrée du centre de la barre, pas une racine : il revient à l'Accueil.
  [/^\/scanner$/, () => '/accueil'],
  [/^\/fiche\/[^/]+$/, () => '/inventaire'],
  // Un contrôle ouvert depuis l'historique y revient (H107).
  [/^\/equipement\/([^/]+)\/controles\/[^/]+$/, (m) => `/equipement/${m[1] ?? ''}/historique`],
  // Ce qui part d'une fiche (prêt, retour, contrôle, signalement…) revient à la fiche.
  [/^\/equipement\/([^/]+)\/[^/]+$/, (m) => `/fiche/${m[1] ?? ''}`],
  [/^\/inventaire\/nouveau$/, () => '/inventaire'],
  [/^\/etiquettes$/, () => '/inventaire'],
  // Le prêt sans équipement part du scanner (« Nouvel emprunt ») ; le retour, de l'onglet
  // Sorties d'Opérations depuis le 12/12 ([HYPOTHÈSE H210]).
  [/^\/pret$/, () => '/scanner'],
  [/^\/retour$/, () => '/operations/sorties'],
  [/^\/controle$/, () => '/operations'],
  [/^\/anomalies\/([^/]+)\/[^/]+$/, (m) => `/anomalies/${m[1] ?? ''}`],
  [/^\/anomalies\/[^/]+$/, () => '/operations/anomalies'],
  [/^\/rebuts\/[^/]+$/, () => '/operations/rebuts'],
  [/^\/sorties\/([^/]+)\/remise$/, (m) => `/sorties/${m[1] ?? ''}`],
  [/^\/sorties\/[^/]+$/, () => '/operations/sorties'],
  // Q78 : la fiche d'une sortie perso s'ouvre depuis l'onglet Sorties.
  [/^\/sorties-perso\/[^/]+$/, () => '/operations/sorties'],
  // Décision du 12/12 : les actions groupées partent du panier.
  [/^\/panier\/[^/]+$/, () => '/panier'],
  [/^\/demonstration$/, () => '/plus'],
  // Section 11 : une demande s'ouvre depuis le filtre « À accepter » de l'onglet Sorties (08/12) ;
  // une fiche d'adhérent depuis la liste, la liste depuis « Plus ».
  [/^\/reservations\/[^/]+$/, () => '/operations/sorties?a-accepter'],
  [/^\/adherents\/[^/]+$/, () => '/adherents'],
  [/^\/adherents$/, () => '/plus'],
  [/^\/plus\/diagnostic-camera$/, () => '/plus'],
];

/** L'écran parent d'une adresse ; une adresse inconnue (« Écran à venir ») mène à l'Accueil. */
export function parentOf(pathname: string): string {
  for (const [pattern, parent] of PARENTS) {
    const match = pathname.match(pattern);
    if (match) return parent(match);
  }
  return '/accueil';
}

/**
 * Pas d'écran de l'application avant celui-ci : ouvert par un QR, un lien ou rechargé tel quel.
 * Le routeur marque « default » la première entrée qu'il lit ; dans le navigateur, il numérote
 * aussi les entrées de l'onglet, et une redirection au démarrage garde le numéro 0.
 */
export function isFirstEntry(locationKey: string): boolean {
  if (locationKey === 'default') return true;
  const state: unknown = window.history.state;
  return typeof state === 'object' && state !== null && 'idx' in state && state.idx === 0;
}

/**
 * Revenir : à l'écran précédent, ou au parent s'il n'y en a pas. `parent` remplace celui de la
 * table quand l'écran en sait plus (un contrôle ouvert depuis une anomalie y revient).
 */
export function useRetour(parent?: string): () => void {
  const location = useLocation();
  const navigate = useNavigate();
  return () => {
    if (isFirstEntry(location.key)) void navigate(parent ?? parentOf(location.pathname));
    else void navigate(-1);
  };
}
