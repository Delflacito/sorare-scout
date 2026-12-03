'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Fait relire les prix chez Sorare à l'ouverture du site puis toutes les 10 minutes (onglet visible), et réaffiche la page s'ils ont changé. */
export function PriceRefresh() {
  const router = useRouter();
  useEffect(() => {
    const run = () => {
      if (document.visibilityState !== 'visible') return;
      fetch('/api/prix', { method: 'POST' })
        .then((r) => r.json())
        .then((d: { refreshed?: boolean }) => { if (d.refreshed) router.refresh(); })
        .catch(() => {});
    };
    run();
    const id = setInterval(run, 10 * 60_000);
    return () => clearInterval(id);
  }, [router]);
  return null;
}
