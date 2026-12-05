import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow/700.css';
import '@fontsource/barlow-semi-condensed/700.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-mono/600.css';
import './styles/easypi.css';
import './styles/app.css';

import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider, createBrowserRouter } from 'react-router';
import { createQueryClient } from './api/queries';
import { BandeauDemo } from './BandeauDemo';
import { startMockApi } from './mock/browser';
import { appRoutes } from './routes';
import { followSystemTheme } from './theme';

followSystemTheme();

const root = document.getElementById('racine');
if (!root) throw new Error('Élément #racine absent de index.html');

// L'API est choisie au build (VITE_API, voir vite.config.ts) ; seule l'API simulée existe (D-01).
const simulatedApi = import.meta.env.VITE_API === 'simulee';

async function start(container: HTMLElement): Promise<void> {
  // L'API simulée démarre avant le premier écran.
  if (simulatedApi) await startMockApi();
  const router = createBrowserRouter(appRoutes);
  createRoot(container).render(
    <StrictMode>
      <QueryClientProvider client={createQueryClient()}>
        {simulatedApi && <BandeauDemo />}
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>,
  );
}

void start(root);
