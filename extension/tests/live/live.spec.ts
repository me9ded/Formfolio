import { chromium, test as base, expect, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import type { Browser } from '@wxt-dev/browser';

declare const chrome: typeof Browser;

/**
 * Live smoke test: runs Autofill on real, public application forms and saves
 * what happened (the fill report, a screenshot, blocked requests) to
 * test-results/live/. A fictional applicant, no sign-in, and nothing can be
 * submitted: every non-GET request is aborted unless it's on the read-only
 * allowlist below, so a form POST, an upload or an "apply" call never leaves
 * the browser. The harness never presses Submit either.
 */

const HERE = import.meta.dirname;
const EXTENSION = resolve(HERE, '../../dist-live/chrome-mv3');
const OUT = resolve(HERE, '../../test-results/live');
const URLS = resolve(HERE, 'urls.json');

type Board = { kind: 'greenhouse' | 'lever' | 'ashby' | 'workable' | 'smartrecruiters' | 'workday'; token: string };
type Target = { site: string; url?: string; board?: Board };

/**
 * Non-GET requests that only read data, per site. Add one only after reading
 * it in a run's blocked list and checking it can't create or change anything.
 */
const READ_ONLY: Record<string, RegExp[]> = {
  // Ashby loads the posting and the company through named GraphQL queries.
  ashby: [/^https:\/\/jobs\.ashbyhq\.com\/api\/non-user-graphql\?op=(ApiJobPosting|ApiOrganizationFromHostedJobsPageName|ApiAutocompleteGeoLocation)$/],
  // Bot checks and captcha configuration, sent by the page itself before anyone types: no form data.
  antiBot: [/\/cdn-cgi\/challenge-platform\//, /^https:\/\/(api2?\.)?hcaptcha\.com\/checksiteconfig\?/],
};

/** The first open posting on a public job board, so the list doesn't go stale. */
async function firstPosting(b: Board): Promise<string> {
  const get = async (u: string) => {
    const r = await fetch(u, { headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error(`${u} → HTTP ${r.status}`);
    return r.json() as Promise<any>;
  };
  switch (b.kind) {
    case 'greenhouse':
      return (await get(`https://boards-api.greenhouse.io/v1/boards/${b.token}/jobs`)).jobs[0].absolute_url;
    case 'lever':
      return (await get(`https://api.lever.co/v0/postings/${b.token}?mode=json&limit=1`))[0].hostedUrl;
    case 'ashby':
      return (await get(`https://api.ashbyhq.com/posting-api/job-board/${b.token}`)).jobs[0].jobUrl;
    case 'workable':
      return (await get(`https://apply.workable.com/api/v1/widget/accounts/${b.token}`)).jobs[0].url;
    case 'workday': {
      // token: "tenant.wdN/site", e.g. "workday.wd5/Workday". The job search is a read-only POST, sent from here, not the browser.
      const [host, site] = b.token.split('/');
      const tenant = host!.split('.')[0];
      const r = await fetch(`https://${host}.myworkdayjobs.com/wday/cxs/${tenant}/${site}/jobs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ appliedFacets: {}, limit: 1, offset: 0, searchText: '' }),
      });
      if (!r.ok) throw new Error(`Workday search → HTTP ${r.status}`);
      return `https://${host}.myworkdayjobs.com/en-US/${site}${(await r.json()).jobPostings[0].externalPath}`;
    }
    case 'smartrecruiters': {
      const p = (await get(`https://api.smartrecruiters.com/v1/companies/${b.token}/postings?limit=1`)).content[0];
      return `https://jobs.smartrecruiters.com/${b.token}/${p.id}`;
    }
  }
}

const RESUME_LINES = [
  'Jordan Avery',
  'Ottawa, ON | jordan.avery.test@example.com | +1 613 555 0142',
  'linkedin.com/in/jordan-avery-example',
  'Experience',
  'Platform Engineer - Northwind Systems',
  'Mar 2022 - Present',
  '- Built a Kubernetes deployment platform used by 14 teams',
  'Software Developer, Contoso Analytics',
  'Jun 2019 - Feb 2022',
  '- Built Go services for event ingestion',
  'Education',
  'Carleton University',
  'Bachelor of Science in Computer Science, 2019',
  'Skills',
  'Go, Kubernetes, Terraform, Python, PostgreSQL, Linux',
];

async function resumePdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([612, 792]);
  RESUME_LINES.forEach((line, i) => page.drawText(line, { x: 50, y: 740 - i * 18, size: 11, font }));
  return Buffer.from(await doc.save());
}

const test = base.extend<object, { ctx: BrowserContext; sw: Worker; extensionId: string; blocked: string[] }>({
  blocked: [async ({}, use) => use([]), { scope: 'worker' }],
  ctx: [
    async ({ blocked }, use) => {
      if (!existsSync(EXTENSION)) throw new Error('Build first: LIVE=1 npx wxt build (or npm run live)');
      const ctx = await chromium.launchPersistentContext('', {
        channel: 'chromium',
        headless: process.env.HEADLESS === '1',
        args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`],
      });
      // The guard: only reads leave the browser.
      await ctx.route('**/*', (route) => {
        const req = route.request();
        const url = req.url();
        const method = req.method();
        if (['GET', 'HEAD', 'OPTIONS'].includes(method) || url.startsWith('chrome-extension://') || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
        if (Object.values(READ_ONLY).flat().some((re) => re.test(url))) return route.continue();
        blocked.push(`${method} ${url.slice(0, 200)}`);
        return route.abort('blockedbyclient');
      });
      await use(ctx);
      await ctx.close();
    },
    { scope: 'worker' },
  ],
  sw: [async ({ ctx }, use) => use(ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'))), { scope: 'worker' }],
  extensionId: [async ({ sw }, use) => use(new URL(sw.url()).host), { scope: 'worker' }],
});

const targets: Target[] = existsSync(URLS) ? JSON.parse(readFileSync(URLS, 'utf8')) : [];
test.describe.configure({ mode: 'serial' });

let panel: Page;

test.beforeAll(async ({ ctx, extensionId }) => {
  mkdirSync(OUT, { recursive: true });
  panel = await ctx.newPage();
  await panel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
  await panel.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Profile', exact: true }).click();
  await panel.locator('#resume-file').setInputFiles({ name: 'jordan-avery.pdf', mimeType: 'application/pdf', buffer: await resumePdf() });
  const profile = panel.locator('#pane-profile');
  await expect(profile.getByRole('heading', { name: 'Check what was found' })).toBeVisible({ timeout: 20_000 });
  await profile.getByRole('button', { name: 'Save to profile' }).click();
  await expect(profile).toContainText('Northwind Systems', { timeout: 20_000 });
  // No résumé upload on live sites: the guard blocks the upload, and some forms break when it fails.
  // Attaching is covered by the fixture tests.
  await panel.evaluate(async () => {
    const { settings } = await chrome.storage.local.get('settings');
    const s = (settings ?? {}) as { autofill?: Record<string, unknown> };
    await chrome.storage.local.set({ settings: { ...s, autofill: { ...(s.autofill ?? {}), attach: 'none' } } });
  });
});

test('has targets', () => {
  test.skip(targets.length > 0, 'targets found');
  throw new Error(`No targets: copy tests/live/urls.example.json to tests/live/urls.json and fill it in.`);
});

for (const t of targets) {
  test(`autofill on ${t.site}`, async ({ ctx, sw, blocked }) => {
    blocked.length = 0;
    const url = t.url ?? (await firstPosting(t.board!));
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => undefined);
    const pill = await page.locator('job-copilot-root').waitFor({ state: 'attached', timeout: 10_000 }).then(() => 1, () => 0);

    await page.bringToFront();
    await panel.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Autofill', exact: true }).click();
    await page.bringToFront();
    await panel.getByRole('button', { name: /^(Autofill this page|Continue autofill)$/ }).click();
    // Done when the button is no longer busy and a report was stored.
    let report: any = null;
    for (let i = 0; i < 120 && !report; i++) {
      await page.waitForTimeout(1000);
      report = await sw.evaluate(async () => {
        const all = await chrome.storage.session.get(null);
        const reports = Object.entries(all).filter(([k]) => k.startsWith('autofill:')).map(([, v]) => v as { url: string });
        return reports.at(-1) ?? null;
      });
      if (report && (await panel.getByRole('button', { name: /^(Autofill this page|Continue autofill)$/ }).isDisabled())) report = null;
    }
    const pages = ctx.pages().filter((p) => !p.url().startsWith('chrome-extension://'));
    const last = pages.at(-1) ?? page;
    await last.screenshot({ path: resolve(OUT, `${t.site}.png`), fullPage: true }).catch(() => undefined);
    const summary = {
      site: t.site,
      postingUrl: url,
      endedAt: last.url(),
      pillShown: pill > 0,
      stop: report?.stop ?? 'no_report',
      filled: report?.filled?.length ?? 0,
      unanswered: report?.unanswered?.length ?? 0,
      failed: report?.failed?.length ?? 0,
      resume: report?.resume?.status,
      blocked: [...blocked],
      pageErrors: errors.slice(0, 10),
    };
    writeFileSync(resolve(OUT, `${t.site}.json`), JSON.stringify({ summary, report }, null, 2));
    console.log(JSON.stringify(summary));
    // Nothing was submitted: the guard blocks it, and the run must not have ended on a confirmation page.
    expect(last.url()).not.toMatch(/confirmation|thank-?you|submitted/i);
    for (const p of pages) if (p !== panel) await p.close();
  });
}
