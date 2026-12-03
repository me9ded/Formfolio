import { describe, expect, it } from 'vitest';
import { jobLink, readyJobs } from '../../src/lib/autofill/queue';
import type { ApplicationRecord, JobRecord } from '../../src/lib/types';
import { isHttpUrl } from '../../src/lib/util';

const app = (id: string, jobId: string) =>
  ({ id, jobId, status: 'ready', statusHistory: [], submissionConfirmed: false, notes: '', contacts: [], createdAt: '2026-12-01', updatedAt: `2026-12-01T00:00:0${id.slice(1)}Z` }) as ApplicationRecord;
const job = (id: string, url: string, applyUrl?: string) => ({ id, title: `Job ${id}`, company: 'Acme', url, applyUrl }) as unknown as JobRecord;

describe('only web addresses are opened or linked', () => {
  it('accepts http and https URLs', () => {
    expect(isHttpUrl('https://jobs.example.com/1')).toBe(true);
    expect(isHttpUrl('HTTP://127.0.0.1:8080/apply')).toBe(true);
  });

  it('rejects every other scheme, relative paths and junk', () => {
    for (const bad of ['javascript:alert(1)', ' javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,<script>alert(1)</script>', 'file:///etc/passwd', 'chrome://settings', 'chrome-extension://abc/x.html', 'blob:https://a.com/1', '/jobs/1', '//evil.example/1', 'not a url', '', undefined, null]) {
      expect(isHttpUrl(bad), String(bad)).toBe(false);
    }
  });

  it('the queue opens the posting when the apply link is not a web address', () => {
    expect(jobLink(job('j1', 'https://jobs.example.com/1', 'javascript:alert(1)'))).toBe('https://jobs.example.com/1');
    expect(jobLink(job('j2', 'https://jobs.example.com/2', 'https://apply.example.com/2'))).toBe('https://apply.example.com/2');
  });

  it('the queue leaves out jobs with no web link at all', () => {
    const jobs = [job('j1', 'https://jobs.example.com/1'), job('j2', 'data:text/html,hi'), job('j3', 'manual:pasted', 'file:///x'), job('j4', 'https://jobs.example.com/4', 'chrome://settings')];
    expect(readyJobs(['a1', 'a2', 'a3', 'a4'].map((a, i) => app(a, `j${i + 1}`)), jobs).map((j) => j.id)).toEqual(['j1', 'j4']);
  });
});
