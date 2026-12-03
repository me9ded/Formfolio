import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { afterAll, describe, expect, it } from 'vitest';

// scripts/verify-package.mjs is run as `npm run zip` runs it, on small packages written here.
const SCRIPT = join(process.cwd(), 'scripts', 'verify-package.mjs');
const root = mkdtempSync(join(tmpdir(), 'verify-package-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const MANIFEST = {
  manifest_version: 3,
  name: 'Formfolio',
  version: '0.1.0',
  description: 'Fills job applications from your résumé.',
  permissions: ['storage', 'unlimitedStorage', 'sidePanel', 'activeTab', 'scripting', 'alarms', 'contextMenus'],
  optional_permissions: ['notifications'],
  host_permissions: [],
  background: { service_worker: 'background.js' },
  action: { default_popup: 'popup.html' },
  icons: { 16: 'icon/16.png' },
  content_security_policy: { extension_pages: "script-src 'self'; object-src 'none'" },
};

type Files = Record<string, string>;
const pkg = (over: { manifest?: Record<string, unknown>; files?: Files } = {}): Files => ({
  'manifest.json': JSON.stringify({ ...MANIFEST, ...over.manifest }),
  'background.js': 'chrome.runtime.onInstalled.addListener(() => {});',
  'popup.html': '<!doctype html><html><head><script type="module" crossorigin src="/chunks/popup.js"></script></head></html>',
  'chunks/popup.js': 'document.title = "Formfolio";',
  'icon/16.png': 'png',
  ...over.files,
});

let n = 0;
function verify(files: Files, as: 'dir' | 'zip' = 'dir'): { code: number | null; out: string } {
  const target = join(root, `p${n++}${as === 'zip' ? '.zip' : ''}`);
  if (as === 'zip') {
    writeFileSync(target, zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)]))));
  } else {
    for (const [path, body] of Object.entries(files)) {
      mkdirSync(dirname(join(target, path)), { recursive: true });
      writeFileSync(join(target, path), body);
    }
  }
  const r = spawnSync(process.execPath, [SCRIPT, target], { encoding: 'utf8' });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

const withCode = (js: string) => pkg({ files: { 'chunks/popup.js': js } });

describe('package verifier', () => {
  it('passes a clean package, as a folder and as a ZIP', () => {
    for (const as of ['dir', 'zip'] as const) {
      const r = verify(pkg(), as);
      expect(r.out).toContain('no problems');
      expect(r.code).toBe(0);
    }
  });

  it.each([
    ['eval', 'x=1;eval("x+1")', 'calls eval()'],
    ['new Function', 'const f = new Function("a", "return a")', 'new Function()'],
    ['Function from a string', 'Function(`return this`)()', 'builds a function from a string'],
    ['an aliased Function constructor', 'const F=Function;new F(code)', 'reference to the Function constructor'],
    ['a string timer', "setTimeout('tick()', 10)", 'string of code to a timer'],
    ['importScripts', "importScripts('lib.js')", 'importScripts()'],
    ['a remote dynamic import', 'await import("https://cdn.example.com/x.js")', 'imports code from another site'],
    ['a remote static import', 'import x from"https://cdn.example.com/x.js"', 'imports a module from another site'],
  ])('fails on %s', (_name, js, message) => {
    const r = verify(withCode(js));
    expect(r.code).toBe(1);
    expect(r.out).toContain(message);
  });

  it('does not flag look-alikes', () => {
    // A class whose name starts with "Function", a method named eval, comparisons and instanceof.
    const r = verify(withCode('new FunctionBasedShading(a);obj.eval(x);a instanceof Function;t===Function?1:2;setTimeout(fn,1)'));
    expect(r.out).toContain('no problems');
    expect(r.code).toBe(0);
  });

  it("notes zod's switched-off code generation instead of hiding it, and only in zod's shape", () => {
    const zod = 'var we=de(()=>{if(E.jitless||typeof navigator<`u`)return!1;try{return Function(``),!0}catch{return!1}});class D{compile(){let e=Function,t=this?.content??[``];return new e(...t)}}';
    const ok = verify(withCode(zod));
    expect(ok.code).toBe(0);
    expect(ok.out.match(/known, switched off/g)).toHaveLength(2);
    // The same probe with no jitless check in front of it is a problem.
    const bad = verify(withCode('try{return Function(``),!0}catch{return!1}'));
    expect(bad.code).toBe(1);
  });

  it('fails on a remote or inline script in a page', () => {
    expect(verify(pkg({ files: { 'popup.html': '<script src="https://cdn.example.com/a.js"></script>' } })).out).toContain('loads a script from another site');
    expect(verify(pkg({ files: { 'popup.html': '<script src="//cdn.example.com/a.js"></script>' } })).code).toBe(1);
    expect(verify(pkg({ files: { 'popup.html': '<script>alert(1)</script>' } })).out).toContain('inline <script>');
  });

  it.each([
    ['site access at install', { host_permissions: ['https://*/*'] }, 'host_permissions must be empty'],
    ['an added permission', { permissions: [...MANIFEST.permissions, 'tabs'] }, 'added: tabs'],
    ['a removed permission', { permissions: MANIFEST.permissions.filter((p) => p !== 'alarms') }, 'missing: alarms'],
    ['an unreviewed optional permission', { optional_permissions: ['notifications', 'history'] }, 'history'],
    ['a static content script', { content_scripts: [{ matches: ['<all_urls>'], js: ['c.js'] }] }, 'content_scripts must not be declared'],
    ['messages from web pages', { externally_connectable: { matches: ['https://*/*'] } }, 'externally_connectable'],
    ['web-accessible files', { web_accessible_resources: [{ resources: ['*'], matches: ['<all_urls>'] }] }, 'web_accessible_resources'],
    ['unsafe-eval in the policy', { content_security_policy: { extension_pages: "script-src 'self' 'unsafe-eval'" } }, 'script-src allows more'],
    ['a remote script source in the policy', { content_security_policy: { extension_pages: "script-src 'self' https://cdn.example.com" } }, 'script-src allows more'],
    ['Manifest V2', { manifest_version: 2 }, 'must be 3'],
    ['a name over 75 characters', { name: 'F'.repeat(76) }, 'the store allows 75'],
    ['a description over 132 characters', { description: 'd'.repeat(133) }, 'the store allows 132'],
    ['a key', { key: 'MIIB' }, 'key must not be set'],
    ['an update URL', { update_url: 'https://example.com/updates.xml' }, 'update_url'],
  ])('fails on %s', (_name, manifest, message) => {
    const r = verify(pkg({ manifest }));
    expect(r.code).toBe(1);
    expect(r.out).toContain(message);
  });

  it('allows wasm-unsafe-eval, which runs only packaged WebAssembly', () => {
    expect(verify(pkg({ manifest: { content_security_policy: { extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'" } } })).code).toBe(0);
  });

  it('fails when a file the manifest names is missing', () => {
    const files = pkg();
    delete files['popup.html'];
    expect(verify(files).out).toContain('popup.html, which is not in the package');
  });

  it.each([
    ['a source map', 'chunks/popup.js.map', 'source map'],
    ['a private key', 'key.pem', 'private key'],
    ['an environment file', '.env.local', 'environment file'],
    ['OS clutter', '.DS_Store', 'OS clutter'],
  ])('fails on %s', (_name, path, message) => {
    const r = verify(pkg({ files: { [path]: 'x' } }), 'zip');
    expect(r.code).toBe(1);
    expect(r.out).toContain(message);
  });
});
