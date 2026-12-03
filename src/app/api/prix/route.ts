import { NextResponse } from 'next/server';
import { getSql } from '@/db/client';
import { createRepo } from '@/db/repo';
import { refreshFloors } from '@/ingest/market';
import { createSorareClient } from '@/sources/sorare';

export const dynamic = 'force-dynamic';
/** Relecture (≈ 40 s) puis recalcul : 60 s, le maximum de la formule gratuite de Vercel hors fluid compute. */
export const maxDuration = 60;

/** Prix plus vieux que cela : relus à la prochaine visite. */
const STALE_MINUTES = 15;

/** Relit les planchers de tous les joueurs chez Sorare et recalcule les prix, s'ils ont plus de 15 minutes (sinon rien). */
export async function POST() {
  const repo = createRepo(getSql());
  if (!(await repo.claimPriceRefresh(STALE_MINUTES))) return NextResponse.json({ refreshed: false });
  const r = await refreshFloors({ repo, sorare: createSorareClient(process.env.SORARE_API_KEY) });
  return NextResponse.json({ refreshed: true, updated: r.updated, priced: r.priced, errors: r.errors.slice(0, 5) });
}
