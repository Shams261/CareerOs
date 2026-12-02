import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { validateBundle, type Bundle } from './lib/roadmap-bundle';
import { PSE_ROADMAP } from './lib/pse-curriculum';

/**
 * pnpm pse:bundle [out.json]
 *
 * WI-148. Writes a bundle that holds only the Practical Software Engineering roadmap, for
 * `pnpm roadmap:import`: a workspace that already has the default curriculum gets the new
 * roadmap without the owner's source files. The roadmap is defined in code
 * (scripts/lib/pse-curriculum.ts) and holds no personal text. Default: output/pse-bundle.json.
 */
const out = process.argv[2] ?? 'output/pse-bundle.json';
const bundle: Bundle = {
  format: 'silsila-roadmap-bundle',
  version: 1,
  builtAt: new Date().toISOString(),
  roadmaps: [PSE_ROADMAP],
  dsa: { topics: [], problems: [] },
};
const problems = validateBundle(bundle);
if (problems.length) {
  console.error(
    'Bundle problems:\n' + problems.map((p) => ` - ${p}`).join('\n'),
  );
  process.exit(1);
}
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(bundle, null, 1));
const items = PSE_ROADMAP.sections.reduce((n, s) => n + s.items.length, 0);
console.log(
  `${PSE_ROADMAP.title}: ${PSE_ROADMAP.sections.length} sections, ${items} items → ${out}`,
);
