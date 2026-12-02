import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';
import { expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../../../..');
const lesson = readFileSync(resolve(root, 'apps/docs/content/docs/guides/package-composition.mdx'), 'utf8');
const entry = lesson.match(/```ts title="src\/main.ts"\n([\s\S]*?)\n```/)?.[1];
if (!entry) throw new Error('The composition guide must expose its shipped entrypoint.');
const filename = resolve(root, 'tooling/docs/fixtures/package-guides/foundation/composition/documented-main.ts');

function diagnostics(code: string) {
  const config = ts.readConfigFile(resolve(root, 'tsconfig.tools.json'), ts.sys.readFile);
  if (config.error) throw new Error(ts.flattenDiagnosticMessageText(config.error.messageText, '\n'));
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
  const host = ts.createCompilerHost(parsed.options);
  const original = host.getSourceFile.bind(host);
  host.getSourceFile = (file, ...args) => file === filename
    ? ts.createSourceFile(file, code.replace("'./welcome/app'", "'./app'"), ts.ScriptTarget.Latest, true)
    : original(file, ...args);
  return ts.getPreEmitDiagnostics(ts.createProgram([filename], parsed.options, host));
}

function describeIssue(issue: ts.Diagnostic) {
  return `TS${issue.code}: ${ts.flattenDiagnosticMessageText(issue.messageText, '\n')}`;
}

it('typechecks the shipped composition entrypoint against public package declarations', () => {
  const issues = diagnostics(entry);
  expect(issues.map(describeIssue)).toEqual([]);
});

it('detects the previously incorrect shutdown registration option', () => {
  const mutant = entry.replace('shutdownRegistration:', 'registerShutdownSignals:');
  expect(mutant).not.toBe(entry);
  const issues = diagnostics(mutant).filter((issue) => issue.file?.fileName === filename);
  expect(issues.map(describeIssue)).toContainEqual(expect.stringMatching(/^TS2353: .*'registerShutdownSignals'/u));
});
