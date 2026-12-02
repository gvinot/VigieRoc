import { Navigate, Route, Routes } from 'react-router';
import { AVenir } from './AVenir';
import { FicheRapideScreen } from './fiche/FicheRapideScreen';
import { ScannerScreen } from './scanner/ScannerScreen';

/** Les écrans du prototype. Ceux qui ne sont pas encore construits tombent sur « À venir ». */
export function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/scanner" replace />} />
      <Route path="/scanner" element={<ScannerScreen />} />
      <Route path="/fiche/:code" element={<FicheRapideScreen />} />
      <Route path="*" element={<AVenir />} />
    </Routes>
  );
}
