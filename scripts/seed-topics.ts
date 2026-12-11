// scripts/seed-topics.ts
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env.local') });

async function main() {
  const retireOld = process.argv.includes('--retire-old');

  const [{ query, warmup }, { SEEDS }] = await Promise.all([
    import('../lib/database'),
    import('./seed-data'),
  ]);

  console.log('Warming up database connection...');
  await warmup();
  console.log('Connected.\n');

  let inserted = 0;
  let retired = 0;

  for (const [niche, accountId, topics] of SEEDS) {
    console.log(`Seeding ${niche} (${accountId})...`);
    if (retireOld) {
      const titles = topics.map(t => t.title);
      const retRes = await query(
        `UPDATE slideshow_topics
         SET used = TRUE, used_at = NOW()
         WHERE account_id = $1 AND used = FALSE AND NOT (topic = ANY($2))`,
        [accountId, titles]
      );
      retired += retRes.rowCount ?? 0;
    }

    for (const data of topics) {
      try {
        const res = await query(
          `INSERT INTO slideshow_topics (topic, research_context, niche, account_id, used, used_at)
           VALUES ($1, $2, $3, $4, FALSE, NULL)
           ON CONFLICT (topic, account_id) DO UPDATE
           SET research_context = EXCLUDED.research_context,
               niche = EXCLUDED.niche`,
          [data.title, data.research_context, niche, accountId]
        );
        if ((res.rowCount ?? 0) > 0) inserted++;
      } catch (err: any) {
        console.error(`  Failed to insert: "${data.title.slice(0, 60)}..." — ${err.message}`);
      }
    }
  }

  console.log(`\nDone. Upserted ${inserted} topics${retireOld ? `, retired ${retired} stale unused topics` : ''}.`);
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
