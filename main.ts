// main.ts — the grader entrypoint for Starlight Drift.
// Node 22, standard library only. It copies game/ and screenshots/
// plus the repo docs into the output directory, then writes
// dossier.json with buildDossier from the vendored kit library.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// The caps this bounty hands the game: at most 993 files and 48 MiB
// under game/, 3 to 4 screenshots of at most 256 KiB each, and a
// dossier text of at most 163,840 bytes.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000
};

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// Copy one tree, entries in code-unit order so the output is
// deterministic. Symlinks are refused: game/ holds plain files only.
function copyTree(src, dest) {
  mkdirSync(dest, { recursive: true });
  const entries = readdirSync(src, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0
  );
  for (const entry of entries) {
    const from = join(src, entry.name);
    const to = join(dest, entry.name);
    const stat = lstatSync(from);
    if (stat.isSymbolicLink()) {
      throw new Error(`refusing to copy symlink: ${from}`);
    }
    if (entry.isDirectory()) {
      copyTree(from, to);
    } else if (entry.isFile()) {
      cpSync(from, to);
    }
  }
}

function main() {
  mkdirSync(outDir, { recursive: true });
  // Drop any stale copy of the two trees, then lay down fresh ones.
  for (const tree of ['game', 'screenshots']) {
    const target = join(outDir, tree);
    if (existsSync(target)) rmSync(target, { recursive: true, force: true });
  }
  copyTree(join(repoRoot, 'game'), join(outDir, 'game'));
  copyTree(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'));
  // The docs ride along for the judges; they are not part of the game.
  for (const doc of ['README.md', 'DOSSIER.md', 'LICENSE']) {
    const from = join(repoRoot, doc);
    if (existsSync(from)) cpSync(from, join(outDir, doc));
  }
  const dossier = buildDossier(outDir, CAPS);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log(`wrote ${outDir} (dossier.json ${dossier.length} bytes)`);
}

main();
