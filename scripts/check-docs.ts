import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const required = ['README.md', 'AGENTS.md', 'docs/STATUS.md', 'docs/REVIEW_GUIDE.md',
  'docs/DOCUMENTATION.md', 'docs/QUALITY_BAR.md', '.agents/skills/evidence-docs/SKILL.md'];
const reference = (file: string) => file.startsWith('docs/design/references/');
const maintained = (file: string) => /^(README|AGENTS|PRODUCT|DESIGN)\.md$/.test(file)
  || (/^docs\/.*\.md$/.test(file) && !reference(file) && !file.startsWith('docs/design/studies/'))
  || file.startsWith('.agents/skills/') && file.endsWith('/SKILL.md');

export function documentationImpactErrors(changed: string[]) {
  const behavior = changed.some(file => /^(src\/|tests\/|scripts\/|\.github\/workflows\/|\.codex\/agents\/|package(?:-lock)?\.json$|tsconfig\.json$|\.nvmrc$)/.test(file));
  return behavior && !changed.some(maintained)
    ? ['Behavior/tooling changed without maintained documentation. Update the affected reader path, or record why no reader instructions changed in docs/STATUS.md.'] : [];
}

export function documentationErrors(files: Map<string, string>, paths: Set<string>, scripts: Set<string>) {
  const errors: string[] = [];
  for (const file of required) if (!files.has(file)) errors.push(`Missing required reader path: ${file}`);
  for (const [file, content] of files) {
    if (reference(file)) continue;
    // Check conventional inline links and reference definitions; code examples are not links.
    const prose = content.replace(/^\s*(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\s*\1\s*$/gm, '').replace(/`[^`\n]+`/g, '');
    const targets = [...prose.matchAll(/!?\[[^\]\n]*\]\((?:<([^>]+)>|([^\s)]+))(?:\s+["'][^\n]*?["'])?\)/g)]
      .map(match => match[1] ?? match[2]);
    targets.push(...[...prose.matchAll(/^\s*\[[^\]\n]+\]:\s*(?:<([^>]+)>|(\S+))/gm)]
      .map(match => match[1] ?? match[2]));
    for (const target of targets) {
      if (/^(https?:|mailto:|#)/i.test(target)) continue;
      if (/^(?:[a-z][\w+.-]*:|\/|\\)/i.test(target)) {
        errors.push(`${file}: use a portable repository-relative link: ${target}`);
        continue;
      }
      let local: string;
      try { local = decodeURIComponent(target.split(/[?#]/)[0]); }
      catch { errors.push(`${file}: invalid encoded link: ${target}`); continue; }
      if (!local) continue;
      const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(file), local));
      if (resolved.startsWith('../') || !(paths.has(resolved) || [...paths].some(item => item.startsWith(`${resolved}/`)))) {
        errors.push(`${file}: missing repository target: ${target}`);
      }
    }
    for (const match of content.matchAll(/\bnpm(?:\.cmd)? run ([a-z][a-z0-9:_-]*)/g)) {
      if (!scripts.has(match[1])) errors.push(`${file}: unknown npm command: ${match[1]}`);
    }
  }
  return errors;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const git = (...args: string[]) => execFileSync('git', ['-c', `safe.directory=${root.replace(/\\/g, '/').replace(/\/$/, '')}`, ...args], {cwd: root, encoding: 'utf8'});
  // Include prospective, nonignored additions locally; CI contains committed files only.
  const paths = new Set(git('ls-files', '--cached', '--others', '--exclude-standard', '-z').split('\0').filter(Boolean));
  const files = new Map([...paths].filter(file => file.endsWith('.md')).map(file => [file, readFileSync(path.join(root, file), 'utf8')]));
  const scripts = new Set(Object.keys(JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).scripts));
  const errors = documentationErrors(files, paths, scripts);
  const args = process.argv.slice(2);
  if (args.length) {
    if (args.length !== 4 || args[0] !== '--base' || args[2] !== '--head'
      || !/^[a-f0-9]{40,64}$/i.test(args[1]) || !/^[a-f0-9]{40,64}$/i.test(args[3])) {
      throw new Error('Use --base <commit SHA> --head <commit SHA>.');
    }
    const changed = git('diff', '--name-only', '-z', `${args[1]}...${args[3]}`).split('\0').filter(Boolean);
    errors.push(...documentationImpactErrors(changed));
  }
  for (const error of errors) console.error(error);
  if (errors.length) process.exitCode = 1;
  else console.log(`Documentation: ${files.size} Markdown files inspected; reader paths, local link targets and npm commands pass.`);
}
