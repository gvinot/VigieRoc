import { ChevronLeft } from 'lucide-react';
import type { ReactNode } from 'react';

/** La barre brune en haut de chaque écran mobile (design system, EnTete). */
export function EnTete({
  title,
  isCode = false,
  onBack,
  action,
}: {
  title: string;
  /** Un code d'équipement s'écrit en style code, un titre d'écran en titre-section. */
  isCode?: boolean;
  /** Absent sur les écrans racines. */
  onBack?: () => void;
  /** Au plus une action secondaire, à droite. */
  action?: ReactNode;
}) {
  return (
    <header className="ep-entete">
      {onBack && (
        <button type="button" className="ep-entete__bouton" aria-label="Retour" onClick={onBack}>
          <ChevronLeft className="ep-icone" />
        </button>
      )}
      <h1 className={`ep-entete__titre ${isCode ? 'code' : 'titre-section'}`}>{title}</h1>
      {action}
    </header>
  );
}
