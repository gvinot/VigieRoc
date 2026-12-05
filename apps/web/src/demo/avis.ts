/**
 * Les avis de la démonstration, dits une fois (Q57) : l'état gardé remplacé par le jeu fictif, ou
 * le stockage du navigateur refusé. L'API simulée les lève au démarrage ou après une écriture ;
 * le bandeau les affiche jusqu'à ce qu'on les ferme.
 */
import { useSyncExternalStore } from 'react';
import type { DemoNotice } from '../mock/persistence';

let notices: readonly DemoNotice[] = [];
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function showNotice(notice: DemoNotice): void {
  if (notices.includes(notice)) return;
  notices = [...notices, notice];
  emit();
}

export function dismissNotice(notice: DemoNotice): void {
  notices = notices.filter((n) => n !== notice);
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useNotices(): readonly DemoNotice[] {
  return useSyncExternalStore(subscribe, () => notices);
}
