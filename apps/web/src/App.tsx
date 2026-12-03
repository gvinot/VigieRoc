import { Navigate, Route, Routes, useLocation } from 'react-router';
import { AVenir } from './AVenir';
import { AccueilScreen } from './accueil/AccueilScreen';
import { ControleScreen } from './controle/ControleScreen';
import { FileControles } from './controle/FileControles';
import { ScanControle } from './controle/ScanControle';
import { FicheRapideScreen } from './fiche/FicheRapideScreen';
import { EquipementNouveau } from './inventaire/EquipementNouveau';
import { InventaireScreen } from './inventaire/InventaireScreen';
import { PretScreen } from './pret/PretScreen';
import { RetourScreen } from './retour/RetourScreen';
import { ScannerScreen } from './scanner/ScannerScreen';

/** Un prêt repart de zéro à chaque navigation, « Nouvel emprunt » compris. */
function Pret() {
  return <PretScreen key={useLocation().key} />;
}

/** Un retour aussi, « Nouveau retour » compris. */
function Retour() {
  return <RetourScreen key={useLocation().key} />;
}

/** Un contrôle aussi, « Contrôle suivant » compris. */
function Controle() {
  return <ControleScreen key={useLocation().key} />;
}

/** Les écrans du prototype. Ceux qui ne sont pas encore construits tombent sur « À venir ». */
export function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/scanner" replace />} />
      <Route path="/scanner" element={<ScannerScreen />} />
      <Route path="/accueil" element={<AccueilScreen />} />
      <Route path="/inventaire" element={<InventaireScreen />} />
      <Route path="/inventaire/nouveau" element={<EquipementNouveau />} />
      <Route path="/fiche/:code" element={<FicheRapideScreen />} />
      <Route path="/equipement/:code/pret" element={<Pret />} />
      <Route path="/pret" element={<Pret />} />
      <Route path="/equipement/:code/retour" element={<Retour />} />
      <Route path="/retour" element={<Retour />} />
      <Route path="/operations" element={<FileControles />} />
      <Route path="/controle" element={<ScanControle />} />
      <Route path="/equipement/:code/controle" element={<Controle />} />
      <Route path="*" element={<AVenir />} />
    </Routes>
  );
}
