import { afterEach, describe, expect, it, vi } from 'vitest';
import { pressSubmit, submitProbe, submitState } from '../../src/lib/autofill/fill';
import { advanceQueue, currentJobId, readyJobs, type Queue } from '../../src/lib/autofill/queue';
import type { ApplicationRecord, JobRecord } from '../../src/lib/types';

const app = (id: string, jobId: string, status: ApplicationRecord['status'], updatedAt: string) =>
  ({ id, jobId, status, statusHistory: [], submissionConfirmed: false, notes: '', contacts: [], createdAt: updatedAt, updatedAt }) as ApplicationRecord;
const job = (id: string, url = `https://jobs.example.com/${id}`) => ({ id, title: `Job ${id}`, company: 'Acme', url }) as unknown as JobRecord;

describe('application queue', () => {
  it('queues Ready-to-apply jobs with a link, oldest first', () => {
    const apps = [app('a1', 'j1', 'ready', '2026-12-02'), app('a2', 'j2', 'saved', '2026-12-01'), app('a3', 'j3', 'ready', '2026-11-30'), app('a4', 'j4', 'ready', '2026-11-29')];
    const jobs = [job('j1'), job('j2'), job('j3'), job('j4', '')];
    expect(readyJobs(apps, jobs).map((j) => j.id)).toEqual(['j3', 'j1']);
  });

  it('advances, records the outcome, and ends after the last job', () => {
    const q: Queue = { jobIds: ['j1', 'j2'], index: 0, tabId: 7, applied: [], skipped: [] };
    const q2 = advanceQueue(q, 'skipped')!;
    expect(q2).toMatchObject({ index: 1, skipped: ['j1'], applied: [] });
    expect(currentJobId(q2)).toBe('j2');
    expect(advanceQueue(q2, 'applied')).toBeNull();
  });
});

describe('submitting on the applicant’s click', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  const form = (extra = '') =>
    `<form id="f"><label for="em">Email *</label><input id="em" type="email" required value="jordan@example.com">${extra}<button type="submit">Submit application</button></form>`;

  it('presses Submit only when every required field is answered', () => {
    vi.useFakeTimers();
    document.body.innerHTML = form();
    const sent = vi.fn((e: Event) => e.preventDefault());
    document.getElementById('f')!.addEventListener('submit', sent);
    expect(submitProbe(document)).toMatchObject({ submit: 'submit application', ready: true, captcha: false });
    expect(pressSubmit(document)).toEqual({ pressed: 'submit application' });
    expect(sent).not.toHaveBeenCalled(); // pressed just after the reply
    vi.advanceTimersByTime(50);
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it('refuses while a required field is empty', () => {
    vi.useFakeTimers();
    document.body.innerHTML = form('<label for="why">Why us? *</label><textarea id="why" required></textarea>');
    const sent = vi.fn((e: Event) => e.preventDefault());
    document.getElementById('f')!.addEventListener('submit', sent);
    expect(submitProbe(document)).toMatchObject({ ready: false, missing: 1 });
    expect(pressSubmit(document).pressed).toBeNull();
    vi.advanceTimersByTime(50);
    expect(sent).not.toHaveBeenCalled();
  });

  it('refuses when there is no submit button', () => {
    document.body.innerHTML = '<form><label for="em">Email</label><input id="em"><button type="button">Next</button></form>';
    expect(pressSubmit(document)).toMatchObject({ pressed: null });
  });

  it('tells a confirmation page from the form', () => {
    document.body.innerHTML = form();
    expect(submitState(document)).toMatchObject({ thanked: false, submitVisible: true });
    document.body.innerHTML = '<h1>Thank you for applying!</h1><p>We have received your application.</p>';
    expect(submitState(document)).toMatchObject({ thanked: true, submitVisible: false });
  });
});
