import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

async function filesUnder(directory) {
  if (!existsSync(directory)) return [];
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await filesUnder(target));
    else files.push(target);
  }
  return files;
}

export async function verifyPackageGuides(repoRoot, { changedFiles = [] } = {}) {
  const root = path.resolve(repoRoot);
  const issues = [];
  const packages = new Map();
  const framework = JSON.parse(await readFile(path.join(root, 'apps/docs/framework-source.json'), 'utf8'));
  if (!/^[a-f0-9]{40}$/.test(framework.revision)) throw new Error('Invalid framework revision');
  for (const [name, manifest] of Object.entries(framework.packages)) {
    if (!name.startsWith('@fluojs/') || !manifest.version || !/^[a-f0-9]{40}$/.test(manifest.blob)) {
      throw new Error(`Invalid framework package: ${name}`);
    }
    packages.set(name, `${path.posix.dirname(manifest.path)}/`);
  }

  const pages = new Map();
  for (const file of await filesUnder(path.join(root, 'apps/docs/content/docs'))) {
    if (!file.endsWith('.mdx')) continue;
    const text = await readFile(file, 'utf8');
    const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '';
    const name = /^package:\s*["']?(@fluojs\/[^"'\s]+)["']?\s*$/m.exec(frontmatter)?.[1];
    if (!name) continue;
    const relative = path.relative(root, file).split(path.sep).join('/');
    if (!packages.has(name)) issues.push({ code: 'unknown-package', package: name, path: relative });
    if (pages.has(name)) issues.push({ code: 'duplicate-guide', package: name, path: relative });
    pages.set(name, relative);
  }

  const evidence = new Map();
  const fixtureRoot = path.join(root, 'tooling/docs/fixtures/package-guides');
  for (const file of await filesUnder(fixtureRoot)) {
    if (path.basename(file) !== 'evidence.json') continue;
    const entries = JSON.parse(await readFile(file, 'utf8'));
    for (const [name, item] of Object.entries(entries)) {
      if (evidence.has(name)) issues.push({ code: 'duplicate-evidence', package: name });
      if (!packages.has(name)) issues.push({ code: 'unknown-package', package: name, path: file });
      evidence.set(name, item);
    }
  }

  const affected = [];
  for (const [name, prefix] of packages) {
    const page = pages.get(name);
    if (!page) {
      issues.push({ code: 'missing-guide', package: name });
      continue;
    }
    const item = evidence.get(name);
    const fields = ['sources', 'tests', 'compositions', 'verifiedCommands'];
    if (!item || fields.some((field) =>
      !Array.isArray(item[field]) || item[field].length === 0 ||
      item[field].some((value) => typeof value !== 'string' || value.trim() === ''),
    )) {
      issues.push({ code: 'incomplete-evidence', package: name });
    } else {
      if (item.page !== page) issues.push({ code: 'evidence-page-mismatch', package: name });
      for (const source of [...item.sources, ...item.tests]) {
        if (!Object.hasOwn(framework.evidencePaths, source) ||
            !/^[a-f0-9]{40}$/.test(framework.evidencePaths[source])) {
          issues.push({ code: 'missing-evidence-path', package: name, path: source });
        }
      }
      if (!item.sources.some((source) => source.startsWith(prefix))) {
        issues.push({ code: 'missing-package-source', package: name });
      }
    }
    if (changedFiles.some((file) => file.startsWith(prefix))) {
      affected.push({ package: name, page, pageChanged: changedFiles.includes(page) });
    }
  }
  return { packages: packages.size, guides: pages.size, affected, issues };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const result = await verifyPackageGuides(root, { changedFiles: process.argv.slice(2) });
  for (const entry of result.affected) {
    console.log(`DOCS_IMPACT ${entry.package} ${entry.page} changed=${entry.pageChanged}`);
  }
  for (const issue of result.issues) console.error(JSON.stringify(issue));
  if (result.issues.length) process.exitCode = 1;
  else console.log(`Package guide coverage passed: ${result.packages} packages, ${result.guides} guides.`);
}
