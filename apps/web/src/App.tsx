import { Navigate, Route, Routes, useLocation } from 'react-router';
import { AVenir } from './AVenir';
import { AnomalieDepuisFiche, AnomalieScreen } from './anomalie/AnomalieScreen';
import { ComposantScreen } from './anomalie/ComposantScreen';
import { FileAnomalies, FileRebuts } from './anomalie/FileAnomalies';
import { ClotureScreen, MaintenanceScreen, RebutScreen } from './anomalie/MotifScreens';
import { RetourMaintenanceScreen } from './anomalie/RetourMaintenanceScreen';
import { SignalementScreen } from './anomalie/SignalementScreen';
import { RebutValidation } from './anomalie/RebutValidation';
import { RemiseScreen } from './anomalie/RemiseScreen';
import { AccueilScreen } from './accueil/AccueilScreen';
import { ControleScreen } from './controle/ControleScreen';
import { AProposScreen } from './demo/AProposScreen';
import { A_PROPOS_HREF, BandeauDemo } from './demo/BandeauDemo';
import { isSimulatedApi } from './demo/mode';
import { EtiquettesScreen, ETIQUETTES_HREF } from './etiquettes/EtiquettesScreen';
import { FileControles } from './controle/FileControles';
import { ScanControle } from './controle/ScanControle';
import { FicheRapideScreen } from './fiche/FicheRapideScreen';
import { ControleConsulte } from './historique/ControleConsulte';
import { HistoriqueScreen } from './historique/HistoriqueScreen';
import { CompleterScreen } from './fiche/CompleterScreen';
import { ModifierScreen } from './fiche/ModifierScreen';
import { RebutFinDeVie } from './anomalie/RebutFinDeVie';
import { EquipementNouveau } from './inventaire/EquipementNouveau';
import { InventaireScreen } from './inventaire/InventaireScreen';
import { DiagnosticCamera, DIAGNOSTIC_CAMERA_HREF } from './plus/DiagnosticCamera';
import { PlusScreen } from './plus/PlusScreen';
import { PretScreen } from './pret/PretScreen';
import { RetourScreen } from './retour/RetourScreen';
import { ScannerScreen } from './scanner/ScannerScreen';
import { FileSorties } from './sortie/FileSorties';
import { RemiseScreen as RemiseSortie } from './sortie/RemiseScreen';
import { SortieNouvelle } from './sortie/SortieNouvelle';
import { SortiePersoScreen } from './sortie/SortiePersoScreen';
import { FILE_A_ACCEPTER_HREF } from './sortie/texte';
import { SortieScreen } from './sortie/SortieScreen';
import { AdherentScreen, AdherentsScreen } from './adherents/AdherentsScreen';
import { InscriptionScreen } from './adherents/InscriptionScreen';
import { useMe } from './api/queries';
import { DecisionReservation } from './reservation/DecisionReservation';
import { MonCompteScreen } from './reservation/MonCompteScreen';
import { DeplacerEquipement, DeplacerScreen } from './panier/DeplacerScreen';
import { PanierScreen } from './panier/PanierScreen';
import { RemettrePanier } from './panier/RemettrePanier';
import {
  ANCIENNES_ADRESSES_PANIER,
  PANIER_DEPLACER_HREF,
  PANIER_HREF,
  PANIER_REMISE_HREF,
} from './panier/texte';
import { ReserverScreen } from './reservation/ReserverScreen';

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

/** Une réservation repart de zéro à chaque navigation. */
function Reserver() {
  return <ReserverScreen key={useLocation().key} />;
}

/**
 * L'adresse de départ : l'Accueil, ou l'Inventaire pour un adhérent sans autre rôle, dont la barre
 * du bas n'a pas d'Accueil (section 11, [HYPOTHÈSE H156]).
 */
function Depart() {
  const me = useMe();
  if (!me.data && !me.error) return null;
  return <Navigate to={me.data?.memberInterface ? '/inventaire' : '/accueil'} replace />;
}

/**
 * Les écrans du prototype. Ceux qui ne sont pas encore construits tombent sur « À venir ». Avec
 * l'API simulée, le bandeau « Démonstration » les surmonte tous (phase B, section 9).
 */
export function App() {
  return (
    <>
      {isSimulatedApi() && <BandeauDemo />}
      <Routes>
        <Route path="/" element={<Depart />} />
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
        <Route path="/operations/anomalies" element={<FileAnomalies />} />
        <Route path="/operations/rebuts" element={<FileRebuts />} />
        <Route path="/anomalies/:id" element={<AnomalieScreen />} />
        <Route path="/anomalies/:id/remise" element={<RemiseScreen />} />
        <Route path="/anomalies/:id/composant" element={<ComposantScreen />} />
        <Route path="/anomalies/:id/maintenance" element={<MaintenanceScreen />} />
        <Route path="/anomalies/:id/cloture" element={<ClotureScreen />} />
        <Route path="/anomalies/:id/rebut" element={<RebutScreen />} />
        <Route path="/equipement/:code/anomalie" element={<AnomalieDepuisFiche />} />
        <Route path="/equipement/:code/retour-maintenance" element={<RetourMaintenanceScreen />} />
        <Route path="/equipement/:code/signalement" element={<SignalementScreen />} />
        <Route path="/equipement/:code/historique" element={<HistoriqueScreen />} />
        <Route path="/equipement/:code/completer" element={<CompleterScreen />} />
        {/* Décision du 16/12 : modifier l'équipement, le déplacer depuis sa fiche (OPS-10). */}
        <Route path="/equipement/:code/modifier" element={<ModifierScreen />} />
        <Route path="/equipement/:code/deplacer" element={<DeplacerEquipement />} />
        <Route path="/equipement/:code/rebut" element={<RebutFinDeVie />} />
        <Route path="/equipement/:code/controles/:id" element={<ControleConsulte />} />
        <Route path="/rebuts/:id" element={<RebutValidation />} />
        <Route path="/operations/sorties" element={<FileSorties />} />
        {/* Correction du 08/12 : l'ancien onglet Réservations mène au filtre « À accepter ». */}
        <Route
          path="/operations/reservations"
          element={<Navigate to={FILE_A_ACCEPTER_HREF} replace />}
        />
        <Route path="/sorties/nouvelle" element={<SortieNouvelle />} />
        <Route path="/sorties/:id" element={<SortieScreen />} />
        <Route path="/sorties/:id/remise" element={<RemiseSortie />} />
        <Route path="/sorties-perso/:id" element={<SortiePersoScreen />} />
        <Route path="/reserver" element={<Reserver />} />
        <Route path="/compte" element={<MonCompteScreen />} />
        <Route path="/reservations/:id" element={<DecisionReservation />} />
        <Route path="/adherents" element={<AdherentsScreen />} />
        <Route path="/adherents/:id" element={<AdherentScreen />} />
        <Route path="/inscription/:token" element={<InscriptionScreen />} />
        {/* Décision du 12/12 : le panier et ses actions groupées. */}
        <Route path={PANIER_HREF} element={<PanierScreen />} />
        <Route path={PANIER_DEPLACER_HREF} element={<DeplacerScreen />} />
        <Route path={PANIER_REMISE_HREF} element={<RemettrePanier />} />
        {/* Q95 (décision du 16/12) : l'écran du sac est à /sac ; /panier y mène. */}
        {ANCIENNES_ADRESSES_PANIER.map(([from, to]) => (
          <Route key={from} path={from} element={<Navigate to={to} replace />} />
        ))}
        <Route path="/plus" element={<PlusScreen />} />
        <Route path={DIAGNOSTIC_CAMERA_HREF} element={<DiagnosticCamera />} />
        <Route path={A_PROPOS_HREF} element={<AProposScreen />} />
        <Route path={ETIQUETTES_HREF} element={<EtiquettesScreen />} />
        <Route path="*" element={<AVenir />} />
      </Routes>
    </>
  );
}
