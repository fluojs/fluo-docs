import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (file) => readFile(path.join(root, file));
const framework = JSON.parse(await read('apps/docs/framework-source.json'));
const disposition = JSON.parse(await read('tooling/docs/migration-disposition.json'));
assert.equal(framework.repository, 'https://github.com/fluojs/fluo');
assert.equal(Object.keys(framework.inventory).length, 150, 'Pinned migration inventory count');
for (const [file, blob] of Object.entries(framework.inventory)) {
  const content = await read(file);
  const hash = createHash('sha1').update(`blob ${content.length}\0`).update(content).digest('hex');
  if (hash !== blob) assert.ok(disposition[file], `Modified without disposition: ${file}`);
  else assert.ok(!disposition[file], `Obsolete disposition: ${file}`);
}
for (const file of Object.keys(disposition)) assert.ok(framework.inventory[file], `Non-source disposition: ${file}`);

const index = (await read('apps/docs/content/docs/packages/index.mdx')).toString();
const sidebar = JSON.parse(await read('apps/docs/content/docs/packages/meta.json'));
const fundamentals = JSON.parse(await read('apps/docs/content/docs/fundamentals/meta.json'));
const guideRoot = 'apps/docs/content';
for (const [name, manifest] of Object.entries(framework.packages)) {
  const slug = name === '@fluojs/socket.io' ? 'socket-io' : path.posix.basename(path.posix.dirname(manifest.path));
  const route = slug === 'di' ? '/docs/fundamentals/dependency-injection' : `/docs/packages/${slug}`;
  assert.ok(index.includes(`](${route})`), `Missing index route: ${name}`);
  assert.ok((slug === 'di' ? fundamentals.pages.includes('dependency-injection') : sidebar.pages.includes(slug)), `Missing sidebar guide: ${name}`);
  const guide = (await read(`${guideRoot}${route}.mdx`)).toString();
  assert.match(guide, new RegExp(`^package:\\s*["']?${name}["']?\\s*$`, 'm'));
}
assert.ok(sidebar.pages.includes('platform-deno'));
assert.ok(index.includes('Deno (removed)'));
assert.ok(!Object.hasOwn(framework.packages, '@fluojs/platform-deno'));
console.log(`INVENTORY_PASS ${Object.keys(framework.inventory).length} original paths, ${Object.keys(framework.packages).length} active packages, index and sidebar`);
