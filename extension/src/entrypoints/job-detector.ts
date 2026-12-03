import { browser } from 'wxt/browser';
import { defineUnlistedScript } from 'wxt/utils/define-unlisted-script';
import { hasApplicationForm } from '../lib/autofill/engine/detect';
import { extractJobFromDocument, type ExtractionOutcome } from '../lib/extraction/extract';
import type { DetectorSummary } from '../lib/messages';

/**
 * Job detector. Runs only on sites the user enabled (dynamic registration) or
 * on a tab where the user invoked the extension (activeTab). It reads the
 * page, never modifies it apart from one optional button in a closed shadow
 * root, and sends the extraction to the service worker.
 */

type G = typeof globalThis & {
  __jobCopilot?: { run(): { url: string; outcome: ExtractionOutcome } };
  __jobCopilotManual?: boolean;
};

export default defineUnlistedScript(() => {
  const g = globalThis as G;
  const run = () => ({ url: location.href, outcome: extractJobFromDocument(document, location.href) });
  if (g.__jobCopilot) return; // already initialised in this isolated world
  g.__jobCopilot = { run };
  const manual = g.__jobCopilotManual === true;

  let lastUrl = location.href;
  let host: HTMLElement | null = null;

  const report = async (): Promise<ExtractionOutcome> => {
    const { url, outcome } = run();
    try {
      await browser.runtime.sendMessage({ type: 'detector/result', url, outcome });
    } catch {
      /* extension reloaded or service worker unavailable; nothing to do */
    }
    return outcome;
  };

  // Bumped on every navigation so checks scheduled for the previous page are dropped.
  let generation = 0;
  let dismissed = false;

  const formHere = () => {
    try {
      return hasApplicationForm(document);
    } catch {
      return false;
    }
  };

  const detect = async (gen: number, attempt = 0) => {
    const outcome = await report();
    if (gen !== generation) return;
    const form = formHere();
    if (outcome.status === 'not_job' && !form && attempt < 2) {
      // Some boards render the description after load; retry briefly.
      setTimeout(() => void detect(gen, attempt + 1), attempt === 0 ? 1500 : 4000);
      return;
    }
    removeButton();
    if (form) await formFound();
    else watchForForm(gen);
    if ((outcome.status === 'ok' || form) && !manual && !dismissed) await showButton(form);
  };

  /** Forms that render late or open in place after "Apply" (no URL change): look a few more times. */
  const watchForForm = (gen: number, attempt = 0) => {
    const delays = [1500, 4000, 8000];
    if (attempt >= delays.length) return;
    setTimeout(async () => {
      if (gen !== generation) return;
      if (!formHere()) return watchForForm(gen, attempt + 1);
      await formFound();
      removeButton();
      if (!manual && !dismissed) await showButton(true);
    }, delays[attempt]);
  };

  const formFound = async () => {
    try {
      await browser.runtime.sendMessage({ type: 'detector/formFound', url: location.href });
    } catch {
      /* service worker unavailable */
    }
  };

  void detect(generation);

  // Single-page boards change the URL without reloading.
  setInterval(() => {
    if (location.href === lastUrl) return;
    lastUrl = location.href;
    const gen = ++generation;
    removeButton();
    setTimeout(() => void detect(gen), 1200);
  }, 1500);

  // Each call to showButton takes a ticket; only the latest one may put the button on the page.
  let ticket = 0;

  function removeButton() {
    ticket++;
    host?.remove();
    host = null;
  }

  async function ask<T>(type: string): Promise<T> {
    const res = (await browser.runtime.sendMessage({ type })) as { ok: boolean; data?: T; error?: string } | undefined;
    if (!res?.ok) throw new Error(res?.error ?? 'No response');
    return res.data as T;
  }

  async function showButton(form: boolean) {
    const mine = ++ticket;
    let summary: (DetectorSummary & { showButton: boolean; isJob?: boolean }) | null = null;
    try {
      summary = await ask('detector/summary');
    } catch {
      return;
    }
    if (!summary?.showButton || host || mine !== ticket) return;
    const isJob = summary.isJob !== false;

    host = document.createElement('job-copilot-root');
    host.style.cssText = 'all: initial; position: fixed; z-index: 2147483646; right: 16px; bottom: 16px;';
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `
      <style>
        :host { all: initial; }
        .pill { font: 500 13px/1.3 system-ui, -apple-system, "Segoe UI", sans-serif; display: flex; align-items: center; gap: 8px;
          background: #fcfbf8; color: #33383d; border: 1px solid #d2cdc1; border-radius: 999px; padding: 6px 6px 6px 10px;
          box-shadow: 0 4px 16px rgba(51, 56, 61, .10); }
        .logo { width: 18px; height: 18px; border-radius: 5px; background: #3b7282; display: grid; place-items: center; flex: none; }
        .score { font-weight: 700; font-variant-numeric: tabular-nums; }
        .muted { color: #666c72; font-weight: 400; }
        button { font: inherit; cursor: pointer; border-radius: 999px; border: 1px solid transparent; padding: 4px 10px; }
        button:focus-visible { outline: 2px solid #3b7282; outline-offset: 2px; }
        .primary { background: #3b7282; color: #fff; }
        .primary:hover { background: #30606e; }
        .primary[disabled] { background: #3b7553; cursor: default; }
        .ghost { background: transparent; color: #33383d; border-color: #d2cdc1; }
        .ghost:hover { background: #efede6; }
        .close { background: transparent; color: #666c72; padding: 4px 7px; }
        .hint { font: 400 12px/1.4 system-ui, sans-serif; margin: 0 0 6px; background: #33383d; color: #fcfbf8; padding: 6px 10px; border-radius: 8px; max-width: 280px; }
      </style>
      <div class="hint" hidden role="status"></div>
      <div class="pill" role="region" aria-label="Formfolio">
        <span class="logo" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg></span>
        <span class="label"></span>
        <button class="save" type="button"></button>
        <button class="details" type="button">Autofill</button>
        <button class="close" type="button" aria-label="Hide Formfolio on this page">✕</button>
      </div>`;

    const label = root.querySelector('.label') as HTMLElement;
    const save = root.querySelector('.save') as HTMLButtonElement;
    const hint = root.querySelector('.hint') as HTMLElement;
    const fill = root.querySelector('.details') as HTMLButtonElement;
    // On an application form, Autofill is the main action; on a posting, saving it is.
    save.className = form ? 'ghost save' : 'primary save';
    fill.className = form ? 'primary details' : 'ghost details';
    if (form) fill.textContent = 'Autofill application';
    if (!isJob) save.hidden = true;

    if (!isJob) {
      label.textContent = 'Application form';
    } else if (summary.score !== null) {
      const top = summary.matched.slice(0, 2).join(', ');
      label.innerHTML = '';
      const score = document.createElement('span');
      score.className = 'score';
      score.textContent = `${summary.score}`;
      const rest = document.createElement('span');
      rest.className = 'muted';
      rest.textContent = top ? ` match · ${top}` : ' match';
      label.append(score, rest);
      label.title = `Match score ${summary.score}/100 (skill overlap, not a hiring prediction)`;
    } else {
      label.textContent = summary.hasProfile ? 'Job detected' : 'Job detected · add your profile to score';
    }

    const setSaved = () => {
      save.textContent = 'Saved ✓';
      save.disabled = true;
    };
    if (summary.savedJobId) setSaved();
    else save.textContent = 'Save';

    const showHint = (text: string) => {
      hint.textContent = text;
      hint.hidden = false;
      setTimeout(() => (hint.hidden = true), 6000);
    };

    // Only real clicks count: a script on the page can't save, open the panel or hide the button.
    save.addEventListener('click', async (e) => {
      if (!e.isTrusted) return;
      try {
        await ask('detector/save');
        setSaved();
      } catch (e) {
        showHint(e instanceof Error ? e.message : 'Could not save this job');
      }
    });
    root.querySelector('.details')!.addEventListener('click', async (e) => {
      if (!e.isTrusted) return;
      try {
        await ask('detector/openPanel');
      } catch {
        showHint('Click the Formfolio icon in the toolbar, then press Autofill.');
      }
    });
    root.querySelector('.close')!.addEventListener('click', (e) => {
      if (!e.isTrusted) return;
      dismissed = true; // stays hidden on this page until it reloads
      removeButton();
    });
    document.documentElement.appendChild(host);
  }
});
