/**
 * Le logo de PeakMat (décision du club du 06/12, Q32) : le symbole, une ligne de crêtes au-dessus
 * d'une barre de rangement, sur 64 × 64, en couleur héritée (currentColor). Design system, Logo.
 * Le nom écrit en grand (« PEAKMAT ») est `Marque`.
 */
export const APP_NAME = 'PeakMat';

/** Le symbole seul. `label` le nomme ; sans lui, il est décoratif. */
export function Symbole({ label, className }: { label?: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <path strokeWidth="5" d="M6 38 L20 16 L30 30 L40 12 L58 38" />
      <path strokeWidth="4" d="M8 52 H56" />
      <circle cx="14" cy="52" r="3.5" fill="currentColor" stroke="none" />
      <circle cx="30" cy="52" r="3.5" fill="currentColor" stroke="none" />
      <circle cx="50" cy="52" r="6" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Le logo des en-têtes racines : le symbole en 24 px, dans la place de 44 px du Retour. */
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
