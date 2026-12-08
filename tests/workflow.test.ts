import test from 'node:test';
import assert from 'node:assert/strict';
// This policy is executed directly by Node in CI, independently of the app build.
import { policyErrors } from '../scripts/check-pr-policy.ts';

function pr(head = 'feat/payment-receipt', base = 'dev', title = 'feat: bind receipt to approved leg', repo = 'owner/product') {
  return { head: { ref: head, repo: { full_name: repo } }, base: { ref: base, repo: { full_name: 'owner/product' } }, title };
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
