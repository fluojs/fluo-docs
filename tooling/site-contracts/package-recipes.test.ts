import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// Imported from the immutable framework checkout. Only the pages and fixtures
// being evaluated come from the site; canonical inputs remain framework-owned.
import { enforceExpressApplicationOwnershipDocs } from '../governance/express-application-ownership-docs.mjs';
import { enforceExpressSseDocumentationContract } from '../governance/express-sse-documentation-contract.mjs';
import { enforceMongooseNestjsMigrationDocs } from '../governance/mongoose-nestjs-migration-docs.mjs';
import { enforceNextjsPublicImports } from '../governance/nextjs-public-imports.mjs';
import { enforceNoRootMappedTypeImports } from '../governance/validation-mapped-types-import-boundary.mjs';
import {
  enforceCloudflareWorkersLifecycleDocsSync,
  enforceExpressRuntimeMigrationDocsSync,
  enforceOpenApiNullableNormalizationContract,
  enforcePersistenceTransactionInterceptorCompatibility,
  enforcePlatformFastifyEngineDocumentation,
  enforcePlatformNodejsEngineDocumentation,
} from '../governance/verify-platform-consistency-governance.mjs';

const read = (file: string) => readFileSync(file, 'utf8');
const guides = 'apps/docs/content/docs/guides/';
const runtime = `${guides}runtime-adapters.mdx`;
const persistence = `${guides}persistence.mdx`;
const validation = `${guides}validation-serialization.mdx`;
type Reader = typeof read;
type Guard = (reader: Reader) => void;

it('publishes the canonical CLI dry-run flag', () => {
  expect(read(`${guides}cli.mdx`)).toContain('--dry-run');
});

it('keeps Fastify TLS and Bun host boundaries discoverable in their actual recipes', () => {
  const adapter = read(runtime);
  for (const token of ['### Fastify HTTPS/TLS', 'Node.js `https.ServerOptions`',
    'FastifyHttpApplicationAdapter.create', 'plain HTTP behind that infrastructure boundary',
    'const handler = createBunFetchHandler({', 'manual `Bun.serve(...)` call']) {
    expect(adapter).toContain(token);
  }
  for (const obsolete of ['bootstrapFastifyApplication(...)', 'runFastifyApplication(...)', 'await createBunFetchHandler']) {
    expect(adapter).not.toContain(obsolete);
  }
  expect(read(`${guides}realtime.mdx`)).toContain('adapter exposes only an `upgrade(...)` host');
});

const guards = {
  express: enforceExpressApplicationOwnershipDocs,
  sse: enforceExpressSseDocumentationContract,
  expressRuntime: enforceExpressRuntimeMigrationDocsSync,
  fastify: enforcePlatformFastifyEngineDocumentation,
  rawNode: enforcePlatformNodejsEngineDocumentation,
  workers: enforceCloudflareWorkersLifecycleDocsSync,
  mongoose: enforceMongooseNestjsMigrationDocs,
  transactions: enforcePersistenceTransactionInterceptorCompatibility,
  next: enforceNextjsPublicImports,
  openapi: enforceOpenApiNullableNormalizationContract,
  mappedTypes: (reader: Reader) => enforceNoRootMappedTypeImports(reader(validation), validation),
} satisfies Record<string, Guard>;

for (const [name, guard] of Object.entries(guards)) {
  it(`${name}: actual site recipes agree with the framework`, () => guard(read));
}

function rejects(name: keyof typeof guards, page: string, label: string, mutate: (source: string) => string) {
  it(`${name}: rejects ${label} in ${page}`, () => {
    const source = read(page);
    const changed = mutate(source);
    expect(changed).not.toBe(source);

    expect(() => guards[name]((file) => file === page ? changed : read(file))).toThrow(page);
  });
}

rejects('express', runtime, 'late native registration', (s) =>
  `${s}\nPost-bootstrap code may call \`use(...)\` to register another native handler.`);
rejects('express', runtime, 'contradictory adoption', (s) =>
  `${s}\nAlthough adoption is unsupported, the adapter can reuse an existing Express application.`);
rejects('sse', runtime, 'an additive @Res decorator', (s) => s.replace("@Sse('events')", "@Res()\n@Sse('events')"));
rejects('sse', runtime, 'a response disconnected from its handler', (s) =>
  s.replace('new SseResponse(context)', 'new SseResponse()'));
rejects('sse', runtime, 'RequestContext moved to an unrelated helper', (s) =>
  s.replace('async streamEvents(_input: undefined, context: RequestContext)', 'async streamEvents(_input: undefined)')
    .replace("@Sse('events')", "function other(_: undefined, context: RequestContext) { return new SseResponse(context); }\n@Sse('events')"));
rejects('expressRuntime', runtime, 'an unrelated receiver for the concrete adapter target', (s) =>
  s.replace('= adapter.getListenTarget()', '= other.getListenTarget()'));
for (const [name, heading] of [['fastify', 'Fastify'], ['rawNode', 'Raw Node.js']] as const) {
  for (const replacement of [`### ${heading}`, `## ${heading}\n\n## ${heading}`]) {
    rejects(name, runtime, `an invalid ${heading} section: ${replacement}`, (s) => s.replace(`## ${heading}`, replacement));
  }
  rejects(name, runtime, `engine range drift in ${heading}`, (s) => {
    const start = s.indexOf(`\n## ${heading}\n`);
    return s.slice(0, start) + s.slice(start).replace('>=24.0.0 <27', '>=24.0.0 <28');
  });
}
rejects('workers', runtime, 'request-bound env advertised at bootstrap', (s) =>
  `${s}\nMap request-bound Worker env into \`@fluojs/config\` during bootstrap.`);
rejects('workers', `${guides}realtime.mdx`, 'missing request drain guidance', (s) =>
  s.replaceAll('executionContext.waitUntil(...)', 'wait()'));
rejects('openapi', `${guides}http-api.mdx`, 'a missing OpenAPI 3.1 rejection sentinel', (s) =>
  s.replace('fluo:openapi-31-rejection:', 'removed:'));
rejects('transactions', persistence, 'an obsolete Drizzle request transaction', (s) =>
  s.replace('`DrizzleDatabase.requestTransaction(...)` request transaction boundary',
    '`DrizzleDatabase.requestBoundary(...)` request transaction boundary'));
rejects('mongoose', persistence, 'a removed machine contract', (s) => s.replace('fluo-mongoose-contract:', 'removed:'));
rejects('mongoose', persistence, 'a non-facade query', (s) => s.replace('User.findOne({ _id: id })', 'User.findById(id)'));
for (const change of ['providers=exported', 'providers=exported; providers=removed']) {
  rejects('mongoose', persistence, change, (s) => s.replace('providers=removed', change));
}
for (const action of ['move', 'duplicate']) {
  rejects('mongoose', persistence, `${action} the removal marker`, (s) => {
    const [line] = s.match(/^\{\/\* fluo-mongoose-removal:.*$/mu) ?? [];
    if (!line) throw new Error('No Mongoose removal marker');
    return `${action === 'move' ? s.replace(line, '') : s}\n${line}\n`;
  });
}
for (const page of [runtime, 'apps/docs/content/docs/packages/http-platform.mdx']) {
  for (const statement of [
    "import { createNextAdapter as make } from '@fluojs/platform-nextjs';",
    "import { NextHttpApplicationAdapter } from '@fluojs/platform-nextjs/app-router';",
    "import type { NextAdapterOptions } from '@fluojs/platform-nextjs/pages-router';",
    "import { createNextAppRouterHandler } from '@fluojs/platform-nextjs';",
    "import { createNextPagesRouterHandler } from '@fluojs/platform-nextjs';",
    "import { withFluoNextBackend } from '@fluojs/platform-nextjs';",
    "import * as next from '@fluojs/platform-nextjs'; next.createNextAdapter();",
    "import Next from '@fluojs/platform-nextjs';",
    'const adapter = createNextAdapter();',
  ]) {
    rejects('next', page, statement, (s) => `${s}\n\`\`\`ts\n${statement}\n\`\`\`\n`);
  }
}
for (const helper of ['IntersectionType', 'OmitType', 'PartialType', 'PickType']) {
  rejects('mappedTypes', validation, `root import of ${helper}`, (s) =>
    `${s}\n\`\`\`ts\nimport { ${helper} as Mapped } from '@fluojs/validation';\n\`\`\`\n`);
}
