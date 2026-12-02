// Explicit maintainer operation: read a pinned framework Git tree, never its working copy.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [checkout, revision] = process.argv.slice(2);
if (!checkout || !/^[a-f0-9]{40}$/.test(revision ?? '')) {
  throw new Error('Usage: node tooling/docs/import-framework-source.mjs <framework checkout> <full revision>');
}
const root = fileURLToPath(new URL('../../', import.meta.url));
const git = (...args) => execFileSync('git', ['-C', checkout, ...args], {
  encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
});
if (git('rev-parse', `${revision}^{commit}`).trim() !== revision) throw new Error('Revision mismatch');
const tree = Object.fromEntries(git('ls-tree', '-r', '-z', revision).split('\0').filter(Boolean).map((line) => {
  const [, , hash, file] = /^(\d+)\s+blob\s+([a-f0-9]+)\t(.+)$/.exec(line) ?? [];
  // Capture only blob paths; the root has no site dependency on Git submodules.
  return [file, hash];
}).filter(([file]) => file));
const packages = {};
for (const file of Object.keys(tree).filter((file) => /^packages\/[^/]+\/package\.json$/.test(file))) {
  const manifest = JSON.parse(git('show', `${revision}:${file}`));
  if (manifest.name?.startsWith('@fluojs/') && manifest.private !== true) {
    if (packages[manifest.name]) throw new Error(`Duplicate manifest ${manifest.name}`);
    packages[manifest.name] = { path: file, version: manifest.version, blob: tree[file] };
  }
}
const inventory = Object.fromEntries(Object.entries(tree).filter(([file]) => file.startsWith('apps/docs/')));
const evidencePaths = {};
for (const file of Object.keys(tree).filter((file) => /^tooling\/docs\/fixtures\/package-guides\/.+\/evidence\.json$/.test(file))) {
  for (const item of Object.values(JSON.parse(git('show', `${revision}:${file}`)))) {
    for (const source of [...item.sources, ...item.tests]) {
      if (!tree[source]) throw new Error(`Missing pinned evidence path: ${source}`);
      evidencePaths[source] = tree[source];
    }
  }
}
const snapshot = { repository: 'https://github.com/fluojs/fluo', revision, packages, inventory,
  evidencePaths: Object.fromEntries(Object.entries(evidencePaths).sort(([a], [b]) => a.localeCompare(b))) };
writeFileSync(path.join(root, 'apps/docs/framework-source.json'), `${JSON.stringify(snapshot, null, 2)}\n`);
