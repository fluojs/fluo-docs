import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const repoRoot = resolve(import.meta.dirname, '../..');
const examples = process.env.FLUO_EXAMPLES_DIR;
if (!examples) {
  throw new Error('Run pnpm verify:guides or set FLUO_EXAMPLES_DIR to the fluojs/fluo-examples checkout');
}
const exampleRoot = resolve(examples, 'fluo-blog');

describe('FluoBlog tutorial source copies', () => {
  const sourceLessons = [
    ['first-route', 5],
    ['dependency-injection', 6],
    ['validation-errors', 5],
    ['testing', 1],
  ] as const;

  for (const [lesson, count] of sourceLessons) {
    it(`ships the tested checkpoint files for ${lesson}`, () => {
      // Given: the tutorial page identifies its complete source-file examples.
      const page = readFileSync(
        join(repoRoot, 'apps/docs/content/docs/tutorial', `${lesson}.mdx`),
        'utf8',
      );
      const copies = [...page.matchAll(
        /\{\/\* fluo-tutorial-source: fluo-examples\/fluo-blog\/([^\s]+) \*\/\}\s*\n```[^\n]*\n([\s\S]*?)\n```/g,
      )];
      expect(copies, `${lesson} must identify all source copies`).toHaveLength(count);
      expect(new Set(copies.map((copy) => copy[1])).size).toBe(count);

      for (const copy of copies) {
        const sourcePath = copy[1];
        const printedSource = copy[2];
        if (sourcePath === undefined || printedSource === undefined) {
          throw new Error('A tutorial source marker must include a path and code fence');
        }

        // When: the complete snippet is compared with the executable source.
        const source = readFileSync(join(exampleRoot, sourcePath), 'utf8');

        // Then: documentation cannot silently diverge from its tested example.
        expect(printedSource.trimEnd(), sourcePath).toBe(source.trimEnd());
      }
    });
  }

  for (const suffix of ['']) {
    it(`builds every cumulative source state from the starter and ${suffix || 'English'} lesson edits`, () => {
      // Given: the learner begins with the health-only application.
      const readSources = (checkpoint: string) => {
        const directory = join(exampleRoot, checkpoint, 'src');
        return new Map(
          readdirSync(directory, { recursive: true, encoding: 'utf8' })
            .filter((path) => path.endsWith('.ts') && !path.endsWith('.test.ts'))
            .map((path) => [path, readFileSync(join(directory, path), 'utf8').trimEnd()]),
        );
      };
      const learnerFiles = readSources('00-start');
      const lessons = [
        ['first-route', '01-first-route'],
        ['dependency-injection', '02-dependency-injection'],
        ['validation-errors', '03-validation-errors'],
      ] as const;

      for (const [lesson, checkpoint] of lessons) {
        const page = readFileSync(
          join(repoRoot, 'apps/docs/content/docs/tutorial', `${lesson}${suffix}.mdx`),
          'utf8',
        );
        // When: complete source-file edits are applied in lesson order.
        for (const copy of page.matchAll(
          /\{\/\* fluo-tutorial-source: fluo-examples\/fluo-blog\/[^/]+\/src\/([^\s]+) \*\/\}\s*\n```[^\n]*\n([\s\S]*?)\n```/g,
        )) {
          const path = copy[1];
          const code = copy[2];
          if (path === undefined || code === undefined) {
            throw new Error('A cumulative tutorial edit must name a source file');
          }
          if (!path.endsWith('.test.ts')) {
            learnerFiles.set(path, code.trimEnd());
          }
        }

        // Then: no omitted file or import is hidden by an already-complete snapshot.
        expect(learnerFiles, `${lesson}${suffix}`).toEqual(readSources(checkpoint));
      }
    });
  }
});
