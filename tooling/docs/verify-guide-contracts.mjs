import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const site = resolve(import.meta.dirname, '../..');
const { repository, revision } = JSON.parse(readFileSync(join(site, 'apps/docs/framework-source.json'), 'utf8'));
assert.equal(repository, 'https://github.com/fluojs/fluo');
assert.match(revision, /^[a-f0-9]{40}$/);

// Only this disposable workspace contains framework implementation and dependencies.
const workspace = mkdtempSync(join(tmpdir(), 'fluo-guide-contracts-'));
const run = (command, args) => execFileSync(command, args, { cwd: workspace, stdio: 'inherit' });
const gitOutput = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' });
const checkpoints = ['01-modules', '02-controllers', '03-providers', '04-validation', '05-serialization', '06-errors'];
const learning = 'tooling/docs/fixtures/learning-path';
const compositionEntry = 'tooling/docs/fixtures/concepts/composition-entry.test.ts';
const suites = [
  compositionEntry,
  ...['http-website-guide-snippets', 'tutorial-source', 'standard-decorator-docs', 'package-recipes']
    .map((name) => `tooling/site-contracts/${name}.test.ts`),
  ...checkpoints.map((stage) => `${learning}/${stage}.test.ts`),
  `${learning}/generated/test/posts.e2e.test.ts`,
];

try {
  run('git', ['init', '--quiet']);
  run('git', ['-c', 'credential.helper=', 'fetch', '--depth=1', `${repository}.git`, revision]);
  run('git', ['checkout', '--quiet', '--detach', 'FETCH_HEAD']);
  assert.equal(gitOutput(workspace, 'rev-parse', 'HEAD').trim(), revision);
  run('pnpm', ['install', '--frozen-lockfile']);

  // Read the standalone sources, never the old examples in the framework pin.
  if (process.env.FLUO_EXAMPLES_DIR) {
    process.env.FLUO_EXAMPLES_DIR = resolve(process.env.FLUO_EXAMPLES_DIR);
  } else {
    const examples = join(workspace, '.public-examples');
    run('git', ['-c', 'credential.helper=', 'clone', '--depth=1', '--branch', 'main',
      'https://github.com/fluojs/fluo-examples.git', examples]);
    process.env.FLUO_EXAMPLES_DIR = examples;
    console.log(`GUIDE_EXAMPLES revision=${gitOutput(examples, 'rev-parse', 'HEAD').trim()}`);
  }

  // Replace, never overlay: a page or fixture missing from this site must not
  // resolve to its historical copy. Include edits and new non-ignored files.
  const paths = ['apps/docs', learning, 'tooling/site-contracts', compositionEntry,
    'tooling/docs/fixtures/package-guides/foundation/composition'];
  for (const path of paths) rmSync(join(workspace, path), { recursive: true, force: true });
  const files = gitOutput(site, 'ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...paths);
  for (const file of files.split('\0').filter(Boolean)) {
    mkdirSync(dirname(join(workspace, file)), { recursive: true });
    copyFileSync(join(site, file), join(workspace, file));
  }

  // The composition entrypoint is a consumer of the public dist declarations,
  // not the source aliases used by the learning-path runtime tests.
  run('pnpm', ['--filter-prod', '@fluojs/config...', '--filter-prod', '@fluojs/i18n...',
    '--filter-prod', '@fluojs/platform-fastify...', 'exec', 'tsc', '-p', 'tsconfig.build.json']);
  run('pnpm', ['exec', 'tsc', '-p', 'tooling/site-contracts/tsconfig.json']);
  run('pnpm', ['--filter', '@fluojs/cli', 'exec', 'tsx', join(workspace, 'tooling/site-contracts/scaffold-learning-path.mts')]);

  const report = join(workspace, 'site-test-results.json');
  run('pnpm', ['exec', 'vitest', 'run', '--project', 'tooling', '--reporter=default', '--reporter=json',
    `--outputFile.json=${report}`, 'tooling/site-contracts/', `${learning}/`, compositionEntry]);
  const { testResults } = JSON.parse(readFileSync(report, 'utf8'));
  for (const suite of suites) {
    const result = testResults.find(({ name }) => name.endsWith(`/${suite}`));
    assert.ok(result?.assertionResults.length, `No tests executed for ${suite}`);
  }
  for (const result of testResults) {
    assert.ok(result.assertionResults.length, `Empty suite: ${result.name}`);
    for (const test of result.assertionResults) assert.equal(test.status, 'passed', test.fullName);
  }
  console.log(`GUIDE_CONTRACTS_PASS framework=${revision} suites=${testResults.length}`);
} finally {
  rmSync(workspace, { force: true, recursive: true });
}
