import { browser } from 'wxt/browser';
import { SESSION_KEYS } from '../storage/schema';
import type { ApplicationRecord, JobRecord } from '../types';
import { isHttpUrl } from '../util';

/**
 * The application queue: jobs marked "Ready to apply", opened one after
 * another in one tab. Each is filled by Autofill as usual; nothing is ever
 * submitted by the queue. The applicant submits (or skips) each one, and the
 * queue then opens the next. Kept in session storage, so it survives the side
 * panel closing but not the browser.
 */
export interface Queue {
  jobIds: string[];
  index: number;
  tabId: number;
  applied: string[];
  skipped: string[];
}

/** Jobs to queue: applications marked "Ready to apply" whose job has a web link, oldest first. */
export function readyJobs(apps: ApplicationRecord[], jobs: JobRecord[]): JobRecord[] {
  const byId = new Map(jobs.map((j) => [j.id, j]));
  return apps
    .filter((a) => a.status === 'ready')
    .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
    .map((a) => byId.get(a.jobId))
    .filter((j): j is JobRecord => !!j && isHttpUrl(jobLink(j)));
}

export const currentJobId = (q: Queue): string | undefined => q.jobIds[q.index];

/** The queue after the current job was applied to or skipped; null when that was the last one. */
export function advanceQueue(q: Queue, outcome: 'applied' | 'skipped'): Queue | null {
  const id = currentJobId(q);
  const next: Queue = {
    ...q,
    index: q.index + 1,
    applied: outcome === 'applied' && id ? [...q.applied, id] : q.applied,
    skipped: outcome === 'skipped' && id ? [...q.skipped, id] : q.skipped,
  };
  return next.index < next.jobIds.length ? next : null;
}

/** The page to open for a job: its application page if that is a web address, else the posting. */
export const jobLink = (j: JobRecord): string => (isHttpUrl(j.applyUrl) ? j.applyUrl : j.url);

export async function getQueue(): Promise<Queue | null> {
  return ((await browser.storage.session.get(SESSION_KEYS.queue))[SESSION_KEYS.queue] as Queue | undefined) ?? null;
}

export async function setQueue(q: Queue | null): Promise<void> {
  if (q) await browser.storage.session.set({ [SESSION_KEYS.queue]: q });
  else await browser.storage.session.remove(SESSION_KEYS.queue);
}

/** Opens a job in the queue's tab and, once it has loaded, asks the open side panel to fill it. */
export async function openQueuedJob(tabId: number, job: JobRecord, timeoutMs = 30_000): Promise<void> {
  const url = jobLink(job);
  // Job links come from job pages and job-board APIs: open only web addresses.
  if (!isHttpUrl(url)) throw new Error(`“${job.title}” has no web link to open.`);
  const loaded = new Promise<void>((resolve) => {
    const done = () => {
      browser.tabs.onUpdated.removeListener(listener);
      clearTimeout(timer);
      resolve();
    };
    const listener = (id: number, info: { status?: string }) => {
      if (id === tabId && info.status === 'complete') done();
    };
    const timer = setTimeout(done, timeoutMs);
    browser.tabs.onUpdated.addListener(listener);
  });
  await browser.tabs.update(tabId, { url, active: true });
  await loaded;
  await browser.storage.session.set({ [SESSION_KEYS.autofillRequest]: { tabId, at: Date.now() } });
}

/** Starts a queue in this tab with these jobs and opens the first. */
export async function startQueue(tabId: number, jobs: JobRecord[]): Promise<Queue | null> {
  if (!jobs.length) return null;
  const q: Queue = { jobIds: jobs.map((j) => j.id), index: 0, tabId, applied: [], skipped: [] };
  await setQueue(q);
  await openQueuedJob(tabId, jobs[0]!);
  return q;
}
