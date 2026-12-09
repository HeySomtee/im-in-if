import test from 'node:test';
import assert from 'node:assert/strict';
import { documentationErrors, documentationImpactErrors } from '../scripts/check-docs.ts';

const required = ['README.md', 'AGENTS.md', 'docs/STATUS.md', 'docs/REVIEW_GUIDE.md',
  'docs/DOCUMENTATION.md', 'docs/QUALITY_BAR.md', '.agents/skills/evidence-docs/SKILL.md'];
function inspect(readme: string, extra: string[] = [], scripts = ['check']) {
  const files = new Map(required.map(name => [name, name === 'README.md' ? readme : 'Maintained instructions.']));
  return documentationErrors(files, new Set([...required, ...extra]), new Set(scripts));
}

test('documentation detects missing and nonportable evidence links, including reference definitions', () => {
  assert.deepEqual(inspect('[Guide](docs/STATUS.md#current)\n[Source][s]\n[s]: src/example.ts\n[External](https://example.org/a)', ['src/example.ts']), []);
  for (const target of ['docs/missing.md', '../outside.md', 'C:/private/evidence.md', 'file:///tmp/report.md', 'docs/%ZZ.md']) {
    assert.ok(inspect(`[Evidence](${target})`).length, target);
  }
  assert.ok(inspect('[Evidence][missing]\n[missing]: docs/missing.md').length);
  assert.deepEqual(inspect('[Space](<docs/a file.md>)', ['docs/a file.md']), []);
  assert.deepEqual(inspect('```md\n[Example](missing.md)\n```'), []);
  assert.ok(documentationErrors(new Map(), new Set(), new Set()).length);
});

test('documentation checks runnable npm names against the package scripts', () => {
  assert.deepEqual(inspect('Run `npm run check` or `npm.cmd run check`.'), []);
  assert.ok(inspect('```sh\nnpm run obsolete-script\n```').length);
});

test('behavior and delivery changes require maintained docs rather than archived references', () => {
  for (const file of ['src/app/Composer.tsx', 'tests/store.test.ts', 'scripts/check-docs.ts',
    '.github/workflows/check.yml', '.codex/agents/fiber.toml', 'package-lock.json']) {
    assert.ok(documentationImpactErrors([file]).length, file);
    assert.ok(documentationImpactErrors([file, 'docs/design/references/vendor.md']).length);
    assert.ok(documentationImpactErrors([file, 'docs/design/studies/old.md']).length);
    assert.deepEqual(documentationImpactErrors([file, 'docs/STATUS.md']), []);
  }
  assert.deepEqual(documentationImpactErrors(['docs/DOCUMENTATION.md']), []);
});
