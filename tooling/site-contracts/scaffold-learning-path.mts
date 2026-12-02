import assert from 'node:assert/strict';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runNewCommand } from '../../packages/cli/src/commands/new.ts';

const learning = join(import.meta.dirname, '../docs/fixtures/learning-path');
const app = join(learning, 'generated');
const code = await runNewCommand(['generated', '--shape', 'application', '--transport', 'http',
  '--runtime', 'node', '--platform', 'fastify', '--package-manager', 'pnpm', '--no-install', '--no-git'],
{ cwd: learning, interactive: false });
assert.equal(code, 0, 'Pinned CLI could not generate the learning-path starter');
const modulePath = join(app, 'src/app.ts');
const module = readFileSync(modulePath, 'utf8');
assert.ok(module.includes('imports: ['), 'Generated root module structure changed');
cpSync(join(learning, '06-errors'), join(app, 'src/posts'), { recursive: true });
writeFileSync(modulePath, `import { PostsModule } from './posts/posts.module';\n${module.replace(
  'imports: [', 'imports: [PostsModule,',
)}`);

const lesson = readFileSync(join(import.meta.dirname, '../../apps/docs/content/docs/overview/testing.mdx'), 'utf8');
const tests = [...lesson.matchAll(/^```ts title="test\/posts\.e2e\.test\.ts"\r?\n([\s\S]*?)\r?\n```$/gmu)];
assert.equal(tests.length, 1, 'The testing lesson must contain exactly one executable posts.e2e.test.ts');
writeFileSync(join(app, 'test/posts.e2e.test.ts'), tests[0][1]);
