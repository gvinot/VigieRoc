import { useLocation, useNavigate } from 'react-router';
import { EnTete } from '../ui/EnTete';

/**
 * INV-03 · Nouvel équipement : l'écran que le + de l'inventaire ouvre. Vide pour l'instant ; la
 * saisie arrive avec son parcours (EquipementNouveauMobile).
 */
export function EquipementNouveau() {
  const navigate = useNavigate();
  const location = useLocation();
  return (
    <div className="ecran">
      <EnTete
        title="Nouvel équipement"
        onBack={() => {
          if (location.key === 'default') void navigate('/inventaire');
          else void navigate(-1);
        }}
      />
      <main className="ecran__contenu" />
    </div>
  );
}
