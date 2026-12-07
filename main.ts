// Lantern League hand-in: copy the game and screenshots to the output
// directory and write the make.fun dossier beside them. Deterministic:
// the same repo always produces byte-identical output.
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoDir = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoDir, 'game'), join(outputDir, 'game'), { recursive: true });
cpSync(join(repoDir, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(repoDir, {
  text_max_bytes: 1048576,
  screenshots: { max: 8, max_bytes: 262144 },
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(`Lantern League: game/ + screenshots/ copied to ${outputDir}`);
console.log(`Lantern League dossier written to ${join(outputDir, 'dossier.json')} (${dossier.length} bytes)`);
