import Link from 'next/link';
import { getQueries } from '@/db/queries';

const fmt = (iso: string) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Paris' });

/** Pied de page : fraîcheur des données et des prix. Ne fait jamais échouer la page si la base est indisponible. */
export async function DataFooter() {
  let date: string | null = null;
  let prices: string | null = null;
  try {
    [date, prices] = await Promise.all([getQueries().getLastSuccessfulImport(), getQueries().getPricesUpdatedAt()]);
  } catch {
    date = null;
  }
  return (
    <footer className="site">
      <span>{date ? `Données au ${fmt(date)}` : 'Données : date inconnue'}</span>
      {prices && <>{' · '}<span>Prix au {fmt(prices)}</span></>}
      {' · '}<Link href="/admin/imports">Suivi des imports</Link>
    </footer>
  );
}
