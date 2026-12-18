import { useId } from 'react';

/**
 * Le logo de PeakMat (décision du club du 18/12, design system Logo) : le monogramme « PM » au
 * mousqueton, qui remplace la ligne de crêtes du 06/12. Le nom écrit en grand (« PEAKMAT ») est
 * `Marque`.
 */
export const APP_NAME = 'PeakMat';

/**
 * Le symbole seul, repris tel quel de docs/design-system/assets/peakmat-symbole.svg (64 × 64, à
 * ne pas redessiner). Deux tons : `--marque-accent` (le mousqueton, la corde et le premier
 * sommet ; sans valeur, la couleur du texte), `currentColor` (le second sommet) et
 * `--marque-fond`, qui doit valoir le fond réel sous le symbole. Les deux `clipPath` reçoivent
 * des identifiants propres à chaque symbole (`useId`) : deux symboles sur la même page ne se
 * mélangent pas. `label` le nomme ; sans lui, il est décoratif.
 */
export function Symbole({ label, className }: { label?: string; className?: string }) {
  const id = useId();
  const barre = `${id}pm-barre`;
  const croise = `${id}pm-croise`;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      className={className}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <path
        fill="var(--marque-accent, currentColor)"
        d="M14.0 34.6 L13.9 34.4 L13.8 34.3 L13.7 34.1 L13.6 33.9 L13.6 33.7 L13.5 33.5 L11.0 32.8 L11.1 33.3 L11.2 33.8 L11.3 34.3 L11.5 34.8 L11.7 35.3 L12.0 35.8 Z M13.4 33.1 L13.3 32.9 L13.3 32.6 L13.2 32.4 L13.2 32.2 L13.2 32.0 L13.1 31.7 L10.8 30.6 L10.8 30.9 L10.8 31.2 L10.8 31.4 L10.8 31.7 L10.9 32.0 L10.9 32.2 Z M13.1 31.3 L13.1 31.0 L13.1 30.8 L13.1 30.6 L13.0 30.3 L13.0 30.1 L13.0 29.9 L10.7 28.6 L10.7 28.8 L10.7 29.1 L10.7 29.3 L10.7 29.6 L10.7 29.9 L10.7 30.1 Z M13.0 29.4 L13.0 29.1 L13.0 28.9 L13.0 28.6 L13.0 28.4 L13.0 28.1 L13.0 27.9 L10.8 26.6 L10.7 26.8 L10.7 27.1 L10.7 27.3 L10.7 27.6 L10.7 27.8 L10.7 28.1 Z M13.0 27.4 L13.0 27.1 L13.0 26.9 L13.1 26.6 L13.1 26.4 L13.1 26.1 L13.1 25.9 L11.0 24.2 L10.9 24.5 L10.8 24.9 L10.8 25.2 L10.8 25.5 L10.8 25.8 L10.8 26.1 Z M13.1 25.5 L13.1 25.4 L13.1 25.2 L13.2 25.1 L13.2 24.9 L13.3 24.7 L13.4 24.6 L12.6 22.1 L12.3 22.3 L12.1 22.5 L11.9 22.8 L11.7 23.0 L11.5 23.3 L11.3 23.6 Z M13.6 24.3 L13.7 24.2 L13.8 24.1 L14.0 23.9 L14.1 23.9 L14.2 23.8 L14.4 23.7 L15.1 21.2 L14.7 21.2 L14.4 21.3 L14.1 21.3 L13.8 21.4 L13.4 21.6 L13.1 21.7 Z M14.7 23.6 L14.9 23.5 L15.1 23.5 L15.2 23.5 L15.4 23.4 L15.5 23.5 L15.7 23.5 L17.6 21.7 L17.3 21.6 L17.0 21.4 L16.7 21.3 L16.4 21.2 L16.0 21.2 L15.7 21.2 Z M16.0 23.5 L16.2 23.6 L16.3 23.6 L16.5 23.7 L16.6 23.8 L16.8 23.9 L16.9 24.0 L19.5 23.5 L19.3 23.2 L19.1 23.0 L18.9 22.7 L18.7 22.5 L18.4 22.3 L18.2 22.1 Z M17.1 24.2 L17.2 24.4 L17.4 24.5 L17.4 24.6 L17.5 24.8 L17.6 24.9 L17.6 25.1 L20.0 26.1 L20.1 25.8 L20.0 25.5 L20.0 25.1 L19.9 24.8 L19.9 24.5 L19.8 24.2 Z M17.7 25.4 L17.7 25.6 L17.8 25.8 L17.7 25.9 L17.7 26.2 L17.7 26.4 L17.7 26.6 L19.6 28.3 L19.7 28.1 L19.8 27.8 L19.9 27.6 L19.9 27.2 L20.0 27.0 L20.0 26.6 Z M17.6 27.0 L17.6 27.2 L17.5 27.4 L17.5 27.6 L17.4 27.8 L17.3 28.0 L17.2 28.2 L18.7 30.4 L18.8 30.2 L19.0 29.9 L19.1 29.7 L19.2 29.4 L19.3 29.2 L19.4 28.9 Z M17.1 28.6 L16.9 28.8 L16.9 29.0 L16.7 29.2 L16.6 29.4 L16.5 29.6 L16.4 29.8 L17.5 32.2 L17.6 31.9 L17.8 31.8 L18.0 31.5 L18.1 31.3 L18.3 31.1 L18.4 30.9 Z M16.1 30.1 L16.0 30.3 L15.8 30.5 L15.7 30.7 L15.6 30.9 L15.4 31.1 L15.2 31.3 L16.1 33.7 L16.3 33.5 L16.5 33.4 L16.7 33.2 L16.8 33.0 L17.0 32.8 L17.1 32.6 Z M14.9 31.6 L14.8 31.8 L14.6 32.0 L14.5 32.2 L14.3 32.4 L14.1 32.6 L14.0 32.8 L14.8 35.2 L15.0 35.0 L15.2 34.9 L15.3 34.7 L15.5 34.5 L15.7 34.3 L15.8 34.1 Z M13.6 33.1 L13.5 33.3 L13.3 33.5 L13.1 33.7 L13.0 33.9 L12.8 34.1 L12.6 34.3 L14.3 35.9 L14.3 35.9 L14.3 35.9 L14.3 35.9 L14.3 35.9 L14.4 35.8 L14.6 35.6 Z"
      />
      <path
        fill="none"
        stroke="var(--marque-accent, currentColor)"
        strokeWidth="3.3"
        strokeLinecap="round"
        d="M10.5 23.5 V13.5 Q10.5 7.5 16.5 7.5 H18.5 Q25.6 7.5 25.1 14.6"
      />
      <path
        fill="none"
        stroke="var(--marque-accent, currentColor)"
        strokeWidth="2.0"
        strokeLinecap="round"
        d="M23.9 20.6 L25.0 16.4"
      />
      <defs>
        <clipPath id={barre}>
          <rect x="15" y="25.2" width="8" height="4.6" />
        </clipPath>
        <clipPath id={croise}>
          <rect x="15.9" y="23.6" width="6" height="8.4" />
        </clipPath>
      </defs>
      <path
        fill="none"
        stroke="var(--marque-accent, currentColor)"
        strokeWidth="3.3"
        strokeLinecap="round"
        d="M10.5 23.5 Q10.5 27.5 14.5 27.5 H18 Q23.2 27.5 23.8 22.6"
      />
      <path
        clipPath={`url(#${barre})`}
        fill="none"
        stroke="var(--marque-fond, #FFF)"
        strokeWidth="3.7"
        strokeLinejoin="round"
        d="M13.0 35.2 L12.8 34.9 L12.7 34.6 L12.6 34.3 L12.4 34.0 L12.3 33.7 L12.3 33.3 L12.2 33.0 L12.1 32.7 L12.1 32.4 L12.0 32.0 L12.0 31.7 L11.9 31.4 L11.9 31.0 L11.9 30.7 L11.9 30.4 L11.9 30.0 L11.9 29.7 L11.9 29.4 L11.9 29.0 L11.9 28.7 L11.9 28.4 L11.9 28.0 L11.9 27.7 L11.9 27.4 L11.9 27.0 L11.9 26.7 L11.9 26.4 L11.9 26.0 L11.9 25.7 L11.9 25.4 L12.0 25.0 L12.1 24.7 L12.2 24.4 L12.3 24.1 L12.5 23.8 L12.7 23.6 L12.9 23.3 L13.2 23.1 L13.5 22.9 L13.8 22.7 L14.1 22.6 L14.4 22.5 L14.7 22.4 L15.0 22.3 L15.3 22.3 L15.7 22.3 L16.0 22.4 L16.3 22.4 L16.7 22.5 L17.0 22.7 L17.2 22.8 L17.5 23.0 L17.8 23.2 L18.0 23.5 L18.2 23.7 L18.4 24.0 L18.6 24.3 L18.7 24.6 L18.8 24.9 L18.9 25.3 L18.9 25.6 L18.9 25.9 L18.9 26.3 L18.9 26.6 L18.8 26.9 L18.7 27.2 L18.7 27.6 L18.6 27.9 L18.5 28.2 L18.4 28.5 L18.2 28.8 L18.1 29.1 L17.9 29.4 L17.8 29.7 L17.6 30.0 L17.4 30.3 L17.2 30.6 L17.0 30.8 L16.8 31.1 L16.6 31.4 L16.4 31.6 L16.2 31.9 L16.0 32.2 L15.8 32.4 L15.6 32.7 L15.3 32.9 L15.1 33.2 L14.9 33.4 L14.7 33.7 L14.5 33.9 L14.2 34.2 L14.0 34.4 L13.8 34.7 L13.6 34.9 L13.4 35.2 L13.4 35.2"
      />
      <path
        clipPath={`url(#${croise})`}
        fill="var(--marque-accent, currentColor)"
        d="M14.0 34.6 L13.9 34.4 L13.8 34.3 L13.7 34.1 L13.6 33.9 L13.6 33.7 L13.5 33.5 L11.0 32.8 L11.1 33.3 L11.2 33.8 L11.3 34.3 L11.5 34.8 L11.7 35.3 L12.0 35.8 Z M13.4 33.1 L13.3 32.9 L13.3 32.6 L13.2 32.4 L13.2 32.2 L13.2 32.0 L13.1 31.7 L10.8 30.6 L10.8 30.9 L10.8 31.2 L10.8 31.4 L10.8 31.7 L10.9 32.0 L10.9 32.2 Z M13.1 31.3 L13.1 31.0 L13.1 30.8 L13.1 30.6 L13.0 30.3 L13.0 30.1 L13.0 29.9 L10.7 28.6 L10.7 28.8 L10.7 29.1 L10.7 29.3 L10.7 29.6 L10.7 29.9 L10.7 30.1 Z M13.0 29.4 L13.0 29.1 L13.0 28.9 L13.0 28.6 L13.0 28.4 L13.0 28.1 L13.0 27.9 L10.8 26.6 L10.7 26.8 L10.7 27.1 L10.7 27.3 L10.7 27.6 L10.7 27.8 L10.7 28.1 Z M13.0 27.4 L13.0 27.1 L13.0 26.9 L13.1 26.6 L13.1 26.4 L13.1 26.1 L13.1 25.9 L11.0 24.2 L10.9 24.5 L10.8 24.9 L10.8 25.2 L10.8 25.5 L10.8 25.8 L10.8 26.1 Z M13.1 25.5 L13.1 25.4 L13.1 25.2 L13.2 25.1 L13.2 24.9 L13.3 24.7 L13.4 24.6 L12.6 22.1 L12.3 22.3 L12.1 22.5 L11.9 22.8 L11.7 23.0 L11.5 23.3 L11.3 23.6 Z M13.6 24.3 L13.7 24.2 L13.8 24.1 L14.0 23.9 L14.1 23.9 L14.2 23.8 L14.4 23.7 L15.1 21.2 L14.7 21.2 L14.4 21.3 L14.1 21.3 L13.8 21.4 L13.4 21.6 L13.1 21.7 Z M14.7 23.6 L14.9 23.5 L15.1 23.5 L15.2 23.5 L15.4 23.4 L15.5 23.5 L15.7 23.5 L17.6 21.7 L17.3 21.6 L17.0 21.4 L16.7 21.3 L16.4 21.2 L16.0 21.2 L15.7 21.2 Z M16.0 23.5 L16.2 23.6 L16.3 23.6 L16.5 23.7 L16.6 23.8 L16.8 23.9 L16.9 24.0 L19.5 23.5 L19.3 23.2 L19.1 23.0 L18.9 22.7 L18.7 22.5 L18.4 22.3 L18.2 22.1 Z M17.1 24.2 L17.2 24.4 L17.4 24.5 L17.4 24.6 L17.5 24.8 L17.6 24.9 L17.6 25.1 L20.0 26.1 L20.1 25.8 L20.0 25.5 L20.0 25.1 L19.9 24.8 L19.9 24.5 L19.8 24.2 Z M17.7 25.4 L17.7 25.6 L17.8 25.8 L17.7 25.9 L17.7 26.2 L17.7 26.4 L17.7 26.6 L19.6 28.3 L19.7 28.1 L19.8 27.8 L19.9 27.6 L19.9 27.2 L20.0 27.0 L20.0 26.6 Z M17.6 27.0 L17.6 27.2 L17.5 27.4 L17.5 27.6 L17.4 27.8 L17.3 28.0 L17.2 28.2 L18.7 30.4 L18.8 30.2 L19.0 29.9 L19.1 29.7 L19.2 29.4 L19.3 29.2 L19.4 28.9 Z M17.1 28.6 L16.9 28.8 L16.9 29.0 L16.7 29.2 L16.6 29.4 L16.5 29.6 L16.4 29.8 L17.5 32.2 L17.6 31.9 L17.8 31.8 L18.0 31.5 L18.1 31.3 L18.3 31.1 L18.4 30.9 Z M16.1 30.1 L16.0 30.3 L15.8 30.5 L15.7 30.7 L15.6 30.9 L15.4 31.1 L15.2 31.3 L16.1 33.7 L16.3 33.5 L16.5 33.4 L16.7 33.2 L16.8 33.0 L17.0 32.8 L17.1 32.6 Z M14.9 31.6 L14.8 31.8 L14.6 32.0 L14.5 32.2 L14.3 32.4 L14.1 32.6 L14.0 32.8 L14.8 35.2 L15.0 35.0 L15.2 34.9 L15.3 34.7 L15.5 34.5 L15.7 34.3 L15.8 34.1 Z M13.6 33.1 L13.5 33.3 L13.3 33.5 L13.1 33.7 L13.0 33.9 L12.8 34.1 L12.6 34.3 L14.3 35.9 L14.3 35.9 L14.3 35.9 L14.3 35.9 L14.3 35.9 L14.4 35.8 L14.6 35.6 Z"
      />
      <path fill="var(--marque-accent, currentColor)" d="M11.3 34.6 h3.8 v2.0 h-3.8 Z" />
      <path
        fill="var(--marque-accent, currentColor)"
        d="M11.8 36.5 L11.7 36.8 L11.7 37.2 L11.7 37.5 L11.7 37.8 L11.7 38.1 L11.7 38.4 L14.5 40.2 L14.5 39.6 L14.5 39.0 L14.6 38.5 L14.6 37.9 L14.6 37.3 L14.7 36.7 Z M11.6 39.0 L11.6 39.3 L11.6 39.6 L11.6 40.0 L11.6 40.3 L11.6 40.6 L11.5 40.9 L14.3 42.7 L14.4 42.4 L14.4 42.1 L14.4 41.8 L14.4 41.5 L14.4 41.2 L14.4 40.9 Z M11.5 41.5 L11.5 41.8 L11.5 42.1 L11.5 42.5 L11.4 42.8 L11.4 43.1 L11.4 43.4 L14.2 45.2 L14.2 44.9 L14.3 44.6 L14.3 44.3 L14.3 44.0 L14.3 43.7 L14.3 43.4 Z M11.4 44.0 L11.4 44.3 L11.4 44.6 L11.3 45.0 L11.3 45.3 L11.3 45.6 L11.3 45.9 L14.1 47.7 L14.1 47.4 L14.1 47.1 L14.2 46.8 L14.2 46.5 L14.2 46.2 L14.2 45.9 Z M11.3 46.5 L11.2 46.8 L11.2 47.1 L11.2 47.5 L11.2 47.8 L11.2 48.1 L11.2 48.4 L14.0 50.2 L14.0 49.9 L14.0 49.6 L14.0 49.3 L14.1 49.0 L14.1 48.7 L14.1 48.4 Z M11.1 49.0 L11.1 49.3 L11.1 49.6 L11.1 50.0 L11.1 50.3 L11.1 50.6 L11.1 50.9 L13.9 52.7 L13.9 52.4 L13.9 52.1 L13.9 51.8 L13.9 51.5 L13.9 51.2 L14.0 50.9 Z M11.0 51.5 L11.0 51.8 L11.0 52.0 L11.0 52.2 L11.0 52.5 L11.0 52.7 L10.9 52.9 L13.8 53.1 L13.8 53.1 L13.8 53.1 L13.8 53.1 L13.8 53.1 L13.8 53.1 L13.8 53.1 Z"
      />
      <path
        fill="var(--marque-accent, currentColor)"
        d="M10.7 53.0 h3.5 v1.5 h-3.5 Z M11.1 54.5 h2.6 v0.8 a1.3 1 0 0 1 -2.6 0 Z"
      />
      <path
        fill="var(--marque-accent, currentColor)"
        fillRule="evenodd"
        d="M24.0 47 L37.0 16 L50.0 47 Z M29.6 47 L37.0 29.4 L44.4 47 Z"
      />
      <path
        fill="var(--marque-fond, #FFF)"
        stroke="var(--marque-fond, #FFF)"
        strokeWidth="2.4"
        strokeLinejoin="miter"
        d="M41.0 47 L51.5 27 L62.0 47 Z"
      />
      <path
        fill="currentColor"
        fillRule="evenodd"
        stroke="var(--marque-fond, #FFF)"
        strokeWidth="2.4"
        paintOrder="stroke"
        strokeLinejoin="miter"
        d="M41.0 47 L51.5 27 L62.0 47 Z M46.2 47 L51.5 36.9 L56.8 47 Z"
      />
    </svg>
  );
}

/**
 * Le logo des en-têtes racines (design system, Logo, 18/12) : le symbole de 36 px, version brun
 * (blanc, sable, fond brun, fixés par app.css), dans la place de 44 px du Retour.
 */
export function Logo() {
  return (
    <span className="ep-logo">
      <Symbole label={APP_NAME} />
    </span>
  );
}

/**
 * Le nom écrit en grand (À propos) : Barlow Semi Condensed 700, espacement 0,06 em, en
 * capitales par le style ; le texte reste « PeakMat » pour les lecteurs d'écran.
 */
export function Marque({ className = '' }: { className?: string }) {
  return <p className={`ep-marque ${className}`.trim()}>{APP_NAME}</p>;
}
