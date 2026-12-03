// Point d'entrée de l'import quotidien : npm run ingest
import { config } from 'dotenv';
import { getSql } from '@/db/client';
import { createRepo } from '@/db/repo';
import { createSorareClient } from '@/sources/sorare';
import { importClubs } from './clubs';
import { importFixtures } from './fixtures';
import { importPlayerStatuses } from './playerStatuses';
import { importProfiles } from './profiles';
import { importMarket, refreshFloors } from './market';
import { recomputeAggregates } from './aggregates';
import { importPositionScores } from './positionScores';
import { seasonStart } from './leagues';
import { importAverages } from './averages';
import { createQueries } from '@/db/queries';
import { sendAlert } from './alert';

config({ path: '.env.local', quiet: true });

/** Durée maximale consacrée aux matchs à compléter ; le reste est repris à l'import suivant. */
const BUDGET_MINUTES = Number(process.env.INGEST_BUDGET_MINUTES) || 80;

async function main() {
  const sql = getSql();
  const repo = createRepo(sql);
  const deps = { repo, sorare: createSorareClient(process.env.SORARE_API_KEY) };
  const deadline = Date.now() + BUDGET_MINUTES * 60_000;
  // shortcut: seule migration appliquée par l'import (idempotente) ; les autres restent à appliquer à la main.
  await sql.file('supabase/migrations/0024_player_averages.sql');
  const runId = await repo.startRun();
  try {
    // Chaque jour : suit les promotions / relégations.
    const { clubs } = await importClubs(deps);
    // Avant les matchs : la sélection de chaque joueur détermine les matchs internationaux à importer.
    // (Un joueur apparu aujourd'hui aura son statut au prochain import.)
    const statuses = await importPlayerStatuses(deps);
    console.log(`Statuts mis à jour : ${statuses.updated}`);
    // Identité et historique par saison (rapide, avant les matchs) : 15 minutes au plus, le reste est repris le lendemain.
    const profiles = await importProfiles(deps, { deadline: Date.now() + 15 * 60_000, concurrency: 3 });
    console.log(`Profils mis à jour : ${profiles.updated}`);
    const result = await importFixtures(deps, undefined, { deadline, since: seasonStart(), concurrency: 8 });
    // Joueurs à plusieurs postes : scores au barème de chaque poste, apparitions alignées sur la carte de la saison.
    const byPosition = await importPositionScores(deps, { deadline: Date.now() + 10 * 60_000 });
    console.log(`Scores par poste : ${byPosition.saved}`);
    const agg = await recomputeAggregates(repo);
    // L5…L50 de Sorare (matchs joués, en remontant au-delà de la saison) : 15 minutes au plus, repris le lendemain.
    const averages = await importAverages(deps, { deadline: Date.now() + 15 * 60_000 });
    console.log(`Moyennes L5…L50 : ${averages.saved}`);
    // Marché après les agrégats : la valeur estimée et le potentiel s'appuient sur les résumés et le prochain match.
    // Ventes par rotation (une requête par joueur), puis planchers de tous les joueurs (100 par requête) et prix recalculés.
    const market = await importMarket(deps, { deadline: Date.now() + 20 * 60_000, concurrency: 3 });
    const floors = await refreshFloors(deps, 5 * 60);
    console.log(`Marché : ventes de ${market.updated} joueurs, planchers de ${floors.updated}, ${floors.priced} cotés`);
    // Une alerte ratée ne doit pas faire échouer l'import.
    await sendAlert(createQueries(sql)).then((sent) => console.log(sent ? 'Alerte envoyée' : 'Pas d’alerte'), (e) => console.error(`Alerte non envoyée : ${(e as Error).message}`));
    await repo.finishRun(runId, 'ok', result.fixturesImported, [...result.errors, ...statuses.errors, ...profiles.errors, ...byPosition.errors, ...averages.errors, ...market.errors, ...floors.errors]);
    console.log(`Clubs : ${clubs}, matchs importés : ${result.fixturesImported}, joueurs : ${agg.players}, lignes concédées : ${agg.conceded}`);
    for (const e of result.errors) console.log(`  erreur : ${e}`);
  } catch (e) {
    await repo.finishRun(runId, 'error', 0, [(e as Error).message]);
    throw e;
  } finally {
    await sql.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
