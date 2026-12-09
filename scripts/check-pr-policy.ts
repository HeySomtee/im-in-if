import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const types = 'feat|fix|chore|docs|test|refactor|perf|build|ci';
const workBranch = new RegExp(`^(${types})/[a-z0-9][a-z0-9._/-]*$`);
const title = new RegExp(`^(${types})(\\([a-z0-9._/-]+\\))?!?: \\S.+$`);

type PullRequest = {
  head?: { ref?: string; repo?: { full_name?: string } | null };
  base?: { ref?: string; repo?: { full_name?: string } | null };
  title?: string;
  body?: string | null;
};

export function policyErrors(pr?: PullRequest) {
  if (!pr?.head?.ref || !pr?.base?.ref) return ['Missing pull-request branch metadata.'];
  const errors = [];
  if (!pr.head.repo?.full_name || pr.head.repo.full_name !== pr.base.repo?.full_name) {
    errors.push('Use a work branch in this private repository.');
  }
  const integration = pr.base.ref === 'dev' && workBranch.test(pr.head.ref);
  const promotion = pr.base.ref === 'main' && pr.head.ref === 'dev';
  if (!integration && !promotion) errors.push('Allowed route: work branch → dev, then dev → main.');
  if (!title.test(pr.title ?? '')) errors.push('Use a conventional PR title, e.g. feat: show approved transfers.');
  const body = (pr.body ?? '').replace(/<!--[\s\S]*?-->/g, '').replace(/^```[^\n]*\n[\s\S]*?^```\s*$/gm, '');
  for (const field of ['Documentation', 'Extra mile']) {
    const value = body.match(new RegExp(`^${field}:[ \\t]*([^\\r\\n]+)\\r?$`, 'im'))?.[1]?.trim();
    if (!value || value.length < 15 || /^(replace this|todo|tbd|n\/a|none(?:[.!]?$))/i.test(value)) {
      errors.push(`Add a concrete ${field}: line to the PR body; replace the template instructions.`);
    }
  }
  return errors;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.GITHUB_EVENT_PATH) throw new Error('GITHUB_EVENT_PATH is required.');
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  const errors = policyErrors(event.pull_request);
  for (const error of errors) console.error(error);
  if (errors.length) process.exitCode = 1;
  else console.log('PR route and title satisfy the delivery policy.');
}
