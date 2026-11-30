import { RoiTracker } from '@/components/RoiTracker';

export const dynamic = 'force-dynamic';

export default function RoiPage() {
  return (
    <main>
      <h1>ROI par championnat</h1>
      <p className="subtitle">Cartes lues dans ta galerie Sorare, prix d’achat de Sorare ou saisis dans Mon effectif ; streaks par palier, gains de leaderboard et cartes revendues à saisir ici</p>
      <RoiTracker />
    </main>
  );
}
