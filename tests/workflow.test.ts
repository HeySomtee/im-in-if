import test from 'node:test';
import assert from 'node:assert/strict';
// This policy is executed directly by Node in CI, independently of the app build.
import { policyErrors } from '../scripts/check-pr-policy.ts';

function pr(head = 'feat/payment-receipt', base = 'dev', title = 'feat: bind receipt to approved leg', repo = 'owner/product') {
  return { head: { ref: head, repo: { full_name: repo } }, base: { ref: base, repo: { full_name: 'owner/product' } }, title, body: 'Documentation: docs/STATUS.md records the verified outcome and remaining gates.\nExtra mile: Restart recovery was checked after losing the initial response.' };
}

test('delivery accepts work into dev and dev promotion, rejecting bypasses and forks', () => {
  for (const type of ['feat', 'fix', 'docs', 'chore', 'test', 'refactor', 'perf', 'ci', 'build']) {
    assert.deepEqual(policyErrors(pr(`${type}/task`)), []);
  }
  assert.deepEqual(policyErrors(pr('dev', 'main', 'chore(release): promote reviewed work')), []);
  for (const [head, base] of [['feat/task', 'main'], ['main', 'dev'], ['dev', 'dev'], ['unknown/task', 'dev'], ['feat/task', 'other']]) {
    assert.ok(policyErrors(pr(head, base)).length, `${head} → ${base} must fail`);
  }
  assert.ok(policyErrors(pr('feat/task', 'dev', 'feat: valid title', 'stranger/fork')).length);
  assert.ok(policyErrors(pr('feat/task', 'dev', 'WIP')).length);
  assert.ok(policyErrors(undefined).length);
});


test('delivery requires substantive documentation and extra-mile fields, including promotions', () => {
  const valid = pr();
  for (const body of [undefined, '', 'Documentation:\nExtra mile: An otherwise valid description of the observed improvement.', 'Documentation: TODO\nExtra mile: TBD',
    'Documentation: Replace this sentence with paths.\nExtra mile: Replace this sentence with results.',
    '<!-- Documentation: This is an example hidden in a comment.\nExtra mile: This is an example hidden in a comment. -->']) {
    assert.ok(policyErrors({...valid, body}).length);
  }
  assert.deepEqual(policyErrors({...valid, body: 'Documentation: No user behavior changed; docs/STATUS.md explains why current instructions remain valid.\nExtra mile: Checked the missing-configuration path and documented recovery.'}), []);
});
