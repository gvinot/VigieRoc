import { useLocation, useNavigate } from 'react-router';
import { BarreNavigation } from './ui/BarreNavigation';
import { EnTete } from './ui/EnTete';

/**
 * Les écrans pas encore construits (prêt, contrôle, inventaire…) : ils arrivent parcours par
 * parcours. Les liens existent déjà pour que la navigation des écrans faits reste complète.
 */
export function AVenir() {
  const navigate = useNavigate();
  const location = useLocation();
  return (
    <div className="ecran">
      <EnTete
        title="Écran à venir"
        onBack={() => {
          if (location.key === 'default') void navigate('/scanner');
          else void navigate(-1);
        }}
      />
      <main className="ecran__contenu">
        <div className="ep-message ep-message--neutre" role="status">
          <p className="ep-message__titre corps-fort sans-marge">Pas encore dans le prototype</p>
          <p className="corps sans-marge">
            Cet écran sera construit avec son parcours. L&apos;accueil, l&apos;inventaire, le
            scanner, la fiche rapide, le prêt pour une sortie perso, le retour et le contrôle sont
            déjà utilisables.
          </p>
        </div>
      </main>
      <BarreNavigation />
    </div>
  );
}
