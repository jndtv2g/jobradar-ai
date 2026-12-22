import { existsSync, readFileSync } from 'node:fs';
import { z } from 'zod';
import { loadProfile } from '../src/lib/profile';
import { prisma } from '../src/lib/prisma';
import { fetchBoard } from '../src/lib/providers';
import { scoreDeterministically } from '../src/lib/scoring';
import { SourceSchema, toRow } from '../src/lib/sources';

// Next.js loads .env by itself; a plain script must ask. Hosts set variables directly and have no file.
if (existsSync('.env')) process.loadEnvFile('.env');

const HELP = `Manage job sources.

  npm run sources -- list
  npm run sources -- seed                              add the starter list
  npm run sources -- check <provider> <board>          fetch and summarize, without saving
  npm run sources -- add <provider> <board> [tag ...]  check, then save
  npm run sources -- enable|disable <provider> <board>

Providers: greenhouse, lever and ashby take an employer's board identifier.
himalayas takes a search term, limited to jobs open to the Philippines.`;

const [command, provider, board, ...tags] = process.argv.slice(2);
const target = () => {
  const parsed = SourceSchema.safeParse({ provider, board, tags });
  if (!parsed.success) throw new Error(`Give a valid provider and board.\n\n${HELP}`);
  return parsed.data;
};

/** Proves the board exists, and shows whether it is worth following. */
async function check() {
  const { jobs } = await fetchBoard(target());
  const matches = jobs.map(job => ({ job, match: scoreDeterministically(job, loadProfile()) }));
  const open = matches.filter(m => m.match.eligibility.status === 'ELIGIBLE' && m.match.breakdown.workplace === 10);
  console.log(`${provider}/${board}: ${jobs.length} listings, ${open.length} confirmed remote and open to the Philippines, ${matches.filter(m => m.match.breakdown.title > 0).length} QA roles`);
  for (const { job, match } of matches.filter(m => m.match.breakdown.title > 0).sort((a, b) => b.match.score - a.match.score).slice(0, 5)) console.log(`  ${match.score}  ${job.title} (${job.location ?? 'no location'})`);
}

async function main() {
  switch (command) {
    case 'list':
      for (const s of await prisma.jobSource.findMany({ orderBy: [{ provider: 'asc' }, { board: 'asc' }] })) console.log(`${s.enabled ? 'on ' : 'off'} ${s.provider}/${s.board}  every ${s.pollIntervalMinutes}m  [${s.tags.join(', ')}]${s.lastError ? `  FAILING: ${s.lastError}` : ''}`);
      return;
    case 'seed': {
      const sources = z.array(SourceSchema).parse(JSON.parse(readFileSync(new URL('../prisma/sources.json', import.meta.url), 'utf8')));
      const { count } = await prisma.jobSource.createMany({ data: sources.map(toRow), skipDuplicates: true });
      console.log(`Added ${count} sources; ${sources.length - count} already existed.`);
      return;
    }
    case 'check': return check();
    case 'add': {
      await check();
      const { count } = await prisma.jobSource.createMany({ data: [toRow(target())], skipDuplicates: true });
      console.log(count ? 'Added.' : 'Already in the list.');
      return;
    }
    case 'enable': case 'disable': {
      const { provider, board } = target();
      const { count } = await prisma.jobSource.updateMany({ where: { provider, board }, data: { enabled: command === 'enable' } });
      if (!count) throw new Error(`${provider}/${board} is not in the list.`);
      console.log(`${provider}/${board} is now ${command}d.`);
      return;
    }
    default: console.log(HELP);
  }
}

main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
