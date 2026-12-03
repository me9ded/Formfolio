#!/usr/bin/env node
/**
 * Checks a built extension package before it goes to the Chrome Web Store.
 *
 *   node scripts/verify-package.mjs [dir-or-zip ...]
 *
 * With no arguments it checks dist/chrome-mv3 and the newest dist/*-chrome.zip
 * (`npm run zip` runs it after zipping). Prints every problem and exits 1 if
 * there is any.
 *
 * What it enforces:
 * - Manifest V3 rules: no remotely hosted code and no code built from strings
 *   (eval, new Function, string timers), nothing loaded from another site.
 * - This extension's own promises (docs/PERMISSIONS.md): the exact permission
 *   set, no site access at install, no content scripts or web-accessible files,
 *   no messages from web pages, a strict content security policy.
 * - Store limits: name up to 75 characters, description up to 132.
 * - Nothing that shouldn't ship: source maps, keys, .env files, OS clutter.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';

/** Required permissions, exactly. Change them only together with wxt.config.ts and docs/PERMISSIONS.md. */
export const PERMISSIONS = ['storage', 'unlimitedStorage', 'sidePanel', 'activeTab', 'scripting', 'alarms', 'contextMenus'];
/** Permissions that may be requested at run time. */
export const OPTIONAL_PERMISSIONS = ['notifications'];

const CODE = /\.(m?js|html?)$/i;

/** Patterns that mean code is built from strings or loaded from elsewhere. */
const CODE_RULES = [
  { id: 'eval', re: /(?<![\w$.])eval\s*\(/, why: 'calls eval()' },
  { id: 'new-function', re: /\bnew\s+Function\s*\(/, why: 'builds a function with new Function()' },
  { id: 'string-function', re: /(?<![\w$.])Function\s*\(\s*['"`]/, why: 'builds a function from a string' },
  // `const F = Function; new F(code)` hides the constructor from the rule above.
  { id: 'function-alias', re: /(?:(?<![=!<>])=|[:(,])\s*Function\s*[,;)}]/, why: 'keeps a reference to the Function constructor, which builds code from strings' },
  { re: /\b(?:setTimeout|setInterval)\s*\(\s*['"`]/, why: 'passes a string of code to a timer' },
  { re: /\bimportScripts\s*\(/, why: 'loads scripts with importScripts()' },
  { re: /\bimport\s*\(\s*['"`](?:https?:)?\/\//, why: 'imports code from another site' },
  { re: /\b(?:from|import)\s*['"`](?:https?:)?\/\//, why: 'imports a module from another site' },
  { re: /<script\b[^>]*\bsrc\s*=\s*['"]?(?:https?:)?\/\//i, why: 'loads a script from another site' },
  { re: /<link\b[^>]*\brel\s*=\s*['"]?(?:module)?preload['"]?[^>]*\bhref\s*=\s*['"]?(?:https?:)?\/\//i, why: 'preloads code from another site' },
];

/**
 * Matches in dependencies that were reviewed and are switched off here, each
 * recognised by the code around it. They are reported as notes, not hidden.
 */
const KNOWN = [
  {
    // zod checks once whether it may compile validators: `try { new Function("") } catch {}`.
    rule: 'string-function',
    test: (src, i) => /^Function\(\s*(``|""|'')\s*\)/.test(src.slice(i, i + 16)) && src.slice(Math.max(0, i - 200), i).includes('jitless'),
    note: "zod's check for whether it may compile code; skipped because src/lib/zod.ts sets jitless",
  },
  {
    // zod's optional validator compiler: `compile() { const F = Function; ... return new F(...) }`.
    rule: 'function-alias',
    test: (src, i) => /compile\(\)\{(?:let|const|var)\s+[\w$]+\s*$/.test(src.slice(Math.max(0, i - 40), i)),
    note: "zod's validator compiler; never runs because src/lib/zod.ts sets jitless",
  },
];

/** Files that must never be in the package. */
const FORBIDDEN_FILES = [
  { re: /\.map$/i, why: 'source map' },
  { re: /\.(pem|key|crx)$/i, why: 'private key or packed extension' },
  { re: /(^|\/)\.env(\.|$)/i, why: 'environment file' },
  { re: /(^|\/)\.git(\/|$)/, why: 'git metadata' },
  { re: /(^|\/)(\.DS_Store|Thumbs\.db)$/, why: 'OS clutter' },
  { re: /(^|\/)node_modules\//, why: 'node_modules' },
];

/**
 * Checks one package, given as a map of path ("a/b.js") to bytes.
 * Returns the problems found (none means it passed) and notes on known matches.
 */
export function checkPackage(files) {
  const problems = [];
  const notes = [];
  const text = (path) => new TextDecoder().decode(files.get(path));

  for (const path of files.keys()) {
    for (const f of FORBIDDEN_FILES) if (f.re.test(path)) problems.push(`${path}: ${f.why} must not be shipped`);
    if (!CODE.test(path)) continue;
    const src = text(path);
    for (const rule of CODE_RULES) {
      let shown = 0;
      for (const m of src.matchAll(new RegExp(rule.re.source, `${rule.re.flags}g`))) {
        const known = KNOWN.find((k) => k.rule === rule.id && k.test(src, m.index));
        if (known) notes.push(`${path}: ${known.note}`);
        else if (shown++ < 3) problems.push(`${path}: ${rule.why} (at character ${m.index}: “${src.slice(m.index, m.index + 40).replace(/\s+/g, ' ')}”)`);
      }
    }
    if (/\.html?$/i.test(path) && /<script\b(?![^>]*\bsrc\s*=)[^>]*>\s*[^\s<]/i.test(src)) problems.push(`${path}: has an inline <script>, which Manifest V3 pages can't run`);
  }

  if (!files.has('manifest.json')) return { problems: [...problems, 'manifest.json is missing'], notes };
  let m;
  try {
    m = JSON.parse(text('manifest.json'));
  } catch (e) {
    return { problems: [...problems, `manifest.json is not valid JSON: ${e instanceof Error ? e.message : e}`], notes };
  }

  if (m.manifest_version !== 3) problems.push(`manifest_version is ${m.manifest_version}, must be 3`);
  if (typeof m.name !== 'string' || !m.name.trim()) problems.push('name is missing');
  else if (!m.name.startsWith('__MSG_') && m.name.length > 75) problems.push(`name is ${m.name.length} characters; the store allows 75`);
  if (typeof m.description !== 'string' || !m.description.trim()) problems.push('description is missing');
  else if (!m.description.startsWith('__MSG_') && m.description.length > 132) problems.push(`description is ${m.description.length} characters; the store allows 132`);
  if (typeof m.version !== 'string' || !/^\d+(\.\d+){0,3}$/.test(m.version)) problems.push(`version "${m.version}" is not 1 to 4 dot-separated numbers`);

  const perms = [...(m.permissions ?? [])].sort();
  const want = [...PERMISSIONS].sort();
  if (JSON.stringify(perms) !== JSON.stringify(want)) {
    const extra = perms.filter((p) => !want.includes(p));
    const missing = want.filter((p) => !perms.includes(p));
    problems.push(`permissions differ from the reviewed set${extra.length ? `; added: ${extra.join(', ')}` : ''}${missing.length ? `; missing: ${missing.join(', ')}` : ''}`);
  }
  const extraOptional = (m.optional_permissions ?? []).filter((p) => !OPTIONAL_PERMISSIONS.includes(p));
  if (extraOptional.length) problems.push(`optional_permissions has unreviewed entries: ${extraOptional.join(', ')}`);
  if ((m.host_permissions ?? []).length) problems.push(`host_permissions must be empty (site access is requested when the user asks); found ${m.host_permissions.join(', ')}`);

  for (const key of ['content_scripts', 'externally_connectable', 'web_accessible_resources']) {
    if (m[key] !== undefined) problems.push(`${key} must not be declared`);
  }
  if (m.update_url !== undefined) problems.push('update_url must not be set: the store manages updates');
  if (m.key !== undefined) problems.push('key must not be set in a store upload');

  const csp = m.content_security_policy?.extension_pages;
  if (typeof csp !== 'string') problems.push('content_security_policy.extension_pages is missing');
  else {
    const directive = (name) => csp.split(';').map((d) => d.trim().split(/\s+/)).find((d) => d[0] === name)?.slice(1);
    const scriptSrc = directive('script-src');
    if (!scriptSrc) problems.push('the content security policy has no script-src');
    else {
      const allowed = ["'self'", "'wasm-unsafe-eval'"];
      const other = scriptSrc.filter((s) => !allowed.includes(s));
      if (other.length) problems.push(`script-src allows more than this package: ${other.join(' ')}`);
    }
  }
  if (m.sandbox !== undefined) problems.push('sandbox pages must not be declared');

  // Every file the manifest points to must be in the package.
  const refs = [
    m.background?.service_worker,
    m.action?.default_popup,
    m.side_panel?.default_path,
    m.options_page,
    m.options_ui?.page,
    ...Object.values(m.icons ?? {}),
    ...(typeof m.action?.default_icon === 'string' ? [m.action.default_icon] : Object.values(m.action?.default_icon ?? {})),
  ].filter((r) => typeof r === 'string');
  for (const r of refs) if (!files.has(r.replace(/^\//, ''))) problems.push(`manifest refers to ${r}, which is not in the package`);
  if (!m.background?.service_worker) problems.push('background.service_worker is missing');

  for (const path of files.keys()) {
    if (/\.json$/i.test(path) && path !== 'manifest.json') {
      try {
        JSON.parse(text(path));
      } catch {
        problems.push(`${path}: not valid JSON`);
      }
    }
  }
  return { problems, notes };
}

/** Reads a package from a directory or a .zip into a path → bytes map. */
export function readPackage(path) {
  if (/\.zip$/i.test(path)) {
    const entries = unzipSync(new Uint8Array(readFileSync(path)));
    return new Map(Object.entries(entries).filter(([name]) => !name.endsWith('/')));
  }
  const files = new Map();
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else files.set(relative(path, full).split(sep).join('/'), new Uint8Array(readFileSync(full)));
    }
  };
  walk(path);
  return files;
}

function defaultTargets() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const dist = join(root, 'dist');
  const targets = [join(dist, 'chrome-mv3')];
  if (existsSync(dist)) {
    const zips = readdirSync(dist)
      .filter((f) => f.endsWith('-chrome.zip'))
      .map((f) => join(dist, f))
      .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
    if (zips[0]) targets.push(zips[0]);
  }
  return targets;
}

function main(args) {
  const targets = args.length ? args.map((a) => resolve(a)) : defaultTargets();
  let failed = false;
  for (const target of targets) {
    if (!existsSync(target)) {
      console.error(`✗ ${target}: not found (build first: npm run build)`);
      failed = true;
      continue;
    }
    const files = readPackage(target);
    const { problems, notes } = checkPackage(files);
    const shown = relative(process.cwd(), target) || target;
    if (problems.length) {
      failed = true;
      console.error(`✗ ${shown}: ${problems.length} problem${problems.length === 1 ? '' : 's'} in ${files.size} files`);
      for (const p of problems) console.error(`  - ${p}`);
    } else {
      console.log(`✓ ${shown}: ${files.size} files, no problems`);
    }
    for (const n of notes) console.log(`  · known, switched off: ${n}`);
  }
  process.exitCode = failed ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
