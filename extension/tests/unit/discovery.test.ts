import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { runDiscovery } from '../../src/lib/discovery/run';
import { boardToken, fetchSource, MAX_DETAILS, SOURCE_ADAPTERS, titleFilterMatches } from '../../src/lib/discovery/sources';
import { getSettings, listJobs, updateSettings } from '../../src/lib/storage/repo';
import type { DiscoverySource } from '../../src/lib/types';

const greenhouseBody = {
  jobs: [
    {
      id: 101,
      title: 'Backend Engineer',
      absolute_url: 'https://job-boards.greenhouse.io/acme/jobs/101',
      location: { name: 'Remote, Canada' },
      company_name: 'Acme',
      first_published: '2026-10-01T00:00:00Z',
      content: '&lt;h3&gt;Requirements&lt;/h3&gt;&lt;ul&gt;&lt;li&gt;Python and Go&lt;/li&gt;&lt;/ul&gt;&lt;p&gt;Pay: $120,000 - $140,000 USD&lt;/p&gt;',
    },
    { id: 102, title: 'Account Executive', absolute_url: 'https://job-boards.greenhouse.io/acme/jobs/102', content: '' },
    { title: 'missing id' },
  ],
};
const leverBody = [
  {
    id: 'aaa',
    text: 'Data Engineer',
    hostedUrl: 'https://jobs.lever.co/acme/aaa',
    applyUrl: 'https://jobs.lever.co/acme/aaa/apply',
    categories: { location: 'Berlin', commitment: 'Full-time' },
    workplaceType: 'hybrid',
    descriptionPlain: 'Join us.',
    lists: [{ text: 'What you need', content: '<li>Spark</li><li>Airflow</li>' }],
    salaryRange: { min: 70000, max: 90000, currency: 'EUR', interval: 'per-year-salary' },
    createdAt: 1790000000000,
  },
];
const ashbyBody = {
  jobs: [
    {
      id: 'x1',
      title: 'ML Engineer',
      jobUrl: 'https://jobs.ashbyhq.com/acme/x1',
      applyUrl: 'https://jobs.ashbyhq.com/acme/x1/application',
      employmentType: 'FullTime',
      location: 'Remote - US',
      isRemote: true,
      isListed: true,
      descriptionPlain: 'Requirements\nPyTorch',
      compensation: { summaryComponents: [{ compensationType: 'Salary', interval: '1 YEAR', currencyCode: 'USD', minValue: 150000, maxValue: 200000 }] },
    },
    { id: 'x2', title: 'Hidden', jobUrl: 'https://jobs.ashbyhq.com/acme/x2', isListed: false },
  ],
};

const src = (kind: DiscoverySource['kind'], extra: Partial<DiscoverySource> = {}): DiscoverySource => ({
  id: `${kind}:acme`,
  kind,
  token: 'acme',
  label: 'Acme',
  titleFilter: '',
  enabled: true,
  ...extra,
});
const respond = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

describe('source adapters', () => {
  it('parses Greenhouse, skipping incomplete records', async () => {
    const jobs = await fetchSource(src('greenhouse'), respond(greenhouseBody) as never);
    expect(jobs).toHaveLength(2);
    expect(jobs[0]?.job).toMatchObject({ title: 'Backend Engineer', company: 'Acme', workArrangement: 'remote', adapter: 'greenhouse-api' });
    expect(jobs[0]?.job.requiredQualifications).toEqual(['Python and Go']);
    expect(jobs[0]?.job.salary).toMatchObject({ min: 120000, max: 140000, currency: 'USD' });
  });

  it('parses Lever lists, workplace type and salary', async () => {
    const [d] = await fetchSource(src('lever'), respond(leverBody) as never);
    expect(d?.job).toMatchObject({ workArrangement: 'hybrid', employmentType: 'Full-time', salary: { min: 70000, max: 90000, currency: 'EUR', period: 'year' } });
    expect(d?.job.requiredQualifications).toEqual(['Spark', 'Airflow']);
  });

  it('parses Ashby and drops unlisted jobs', async () => {
    const jobs = await fetchSource(src('ashby'), respond(ashbyBody) as never);
    expect(jobs.map((j) => j.job.title)).toEqual(['ML Engineer']);
    expect(jobs[0]?.job.salary).toMatchObject({ min: 150000, max: 200000 });
  });

  it('applies include/exclude title filters', () => {
    expect(titleFilterMatches('Senior Backend Engineer', 'engineer, -manager')).toBe(true);
    expect(titleFilterMatches('Engineering Manager', 'engineer, -manager')).toBe(false);
    expect(titleFilterMatches('Account Executive', 'engineer')).toBe(false);
    expect(titleFilterMatches('Anything', '')).toBe(true);
  });

  it('reports HTTP errors, malformed bodies and timeouts clearly', async () => {
    await expect(fetchSource(src('lever'), respond({}, 404) as never)).rejects.toThrow(/No Lever board named “acme”/);
    await expect(fetchSource(src('lever'), respond({}, 429) as never)).rejects.toThrow(/rate limit/);
    await expect(fetchSource(src('greenhouse'), respond({ nope: true }) as never)).rejects.toThrow(/Unexpected Greenhouse/);
    const hang = vi.fn((_url: string, init: RequestInit) => new Promise<Response>((_, reject) => init.signal?.addEventListener('abort', () => reject(new DOMException('x', 'AbortError')))));
    await expect(fetchSource(src('ashby'), hang as never, 20)).rejects.toThrow(/did not respond/);
  });

  it('uses documented public endpoints', () => {
    expect(SOURCE_ADAPTERS.greenhouse.endpoint('acme')).toBe('https://boards-api.greenhouse.io/v1/boards/acme/jobs?content=true');
    expect(SOURCE_ADAPTERS.lever.endpoint('acme')).toBe('https://api.lever.co/v0/postings/acme?mode=json');
    expect(SOURCE_ADAPTERS.ashby.endpoint('acme')).toBe('https://api.ashbyhq.com/posting-api/job-board/acme?includeCompensation=true');
    expect(SOURCE_ADAPTERS.workable.endpoint('acme')).toBe('https://apply.workable.com/api/v1/widget/accounts/acme?details=true');
    expect(SOURCE_ADAPTERS.smartrecruiters.endpoint('Acme')).toBe('https://api.smartrecruiters.com/v1/companies/Acme/postings?limit=100');
    expect(SOURCE_ADAPTERS.recruitee.endpoint('acme')).toBe('https://acme.recruitee.com/api/offers/');
  });

  it('parses Workable accounts', async () => {
    const body = {
      name: 'Acme Robotics',
      jobs: [
        { title: 'Platform Engineer', shortcode: 'ABC123', url: 'https://apply.workable.com/j/ABC123', application_url: 'https://apply.workable.com/j/ABC123/apply', city: 'Toronto', state: 'Ontario', country: 'Canada', telecommuting: true, employment_type: 'Full-time', published_on: '2026-11-30', description: '<p>Requirements</p><ul><li>Go and Kubernetes</li></ul>' },
        { title: 'No link', shortcode: 'X' },
      ],
    };
    const jobs = await fetchSource(src('workable'), respond(body) as never);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ sourceJobId: 'ABC123', job: { title: 'Platform Engineer', company: 'Acme Robotics', location: 'Toronto, Ontario, Canada', workArrangement: 'remote', applyUrl: 'https://apply.workable.com/j/ABC123/apply', adapter: 'workable-api' } });
    expect(jobs[0]!.job.descriptionText).toContain('Go and Kubernetes');
  });

  it('parses SmartRecruiters lists and fetches each posting’s description, capped per run', async () => {
    const list = {
      content: Array.from({ length: MAX_DETAILS + 2 }, (_, i) => ({
        id: String(i),
        name: i === 0 ? 'Backend Engineer' : `Engineer ${i}`,
        company: { name: 'Acme' },
        location: { fullLocation: 'Krakow, Poland', remote: false, hybrid: true },
        typeOfEmployment: { label: 'Full-time' },
        releasedDate: '2026-12-01T10:00:00Z',
      })),
    };
    const detail = { postingUrl: 'https://jobs.smartrecruiters.com/Acme/0-backend-engineer', applyUrl: 'https://jobs.smartrecruiters.com/Acme/0-backend-engineer?oga=true', jobAd: { sections: { jobDescription: { text: '<p>Build APIs</p>' }, qualifications: { text: '<ul><li>Java and Kafka</li></ul>' } } } };
    const fetchImpl = vi.fn(async (url: string) => new Response(JSON.stringify(url.includes('/postings?') ? list : detail)));
    const jobs = await fetchSource(src('smartrecruiters', { token: 'Acme' }), fetchImpl as never);
    expect(jobs).toHaveLength(MAX_DETAILS + 2);
    expect(fetchImpl).toHaveBeenCalledTimes(1 + MAX_DETAILS);
    expect(jobs[0]!.job).toMatchObject({ title: 'Backend Engineer', company: 'Acme', location: 'Krakow, Poland', workArrangement: 'hybrid', url: detail.postingUrl, applyUrl: detail.applyUrl });
    expect(jobs[0]!.job.descriptionText).toContain('Java and Kafka');
    // Past the cap the posting is still listed, without a description.
    expect(jobs.at(-1)!.job.descriptionText).toBe('');
  });

  it('keeps a SmartRecruiters posting whose details fail', async () => {
    const list = { content: [{ id: '7', name: 'Data Engineer', location: {} }] };
    const fetchImpl = vi.fn(async (url: string) => (url.includes('/postings?') ? new Response(JSON.stringify(list)) : new Response('{}', { status: 500 })));
    const [d] = await fetchSource(src('smartrecruiters'), fetchImpl as never);
    expect(d?.job).toMatchObject({ title: 'Data Engineer', url: 'https://jobs.smartrecruiters.com/acme/7' });
  });

  it('parses Recruitee offers', async () => {
    const body = {
      offers: [
        { id: 2844268, title: 'Backend Developer', careers_url: 'https://careers.acme.com/o/backend-developer', careers_apply_url: 'https://careers.acme.com/o/backend-developer/c/new', company_name: 'Acme', location: 'Paris, France', hybrid: true, remote: false, on_site: false, employment_type_code: 'fulltime_permanent', published_at: '2026-11-27 15:40:24 UTC', description: '<p>About</p>', requirements: '<ul><li>Elixir</li></ul>', salary: { min: '50000', max: '65000', currency: 'EUR', period: 'year' } },
      ],
    };
    const [d] = await fetchSource(src('recruitee'), respond(body) as never);
    expect(d).toMatchObject({ sourceJobId: '2844268', job: { title: 'Backend Developer', company: 'Acme', workArrangement: 'hybrid', employmentType: 'fulltime permanent', applyUrl: 'https://careers.acme.com/o/backend-developer/c/new', adapter: 'recruitee-api' } });
    expect(d!.job.salary).toMatchObject({ min: 50000, max: 65000, currency: 'EUR' });
    expect(d!.job.descriptionText).toContain('Elixir');
  });

  it('reads the board name from a name or a pasted URL', () => {
    expect(boardToken('greenhouse', 'acme')).toBe('acme');
    expect(boardToken('greenhouse', 'https://job-boards.greenhouse.io/acme/jobs/123')).toBe('acme');
    expect(boardToken('smartrecruiters', 'https://jobs.smartrecruiters.com/Acme/7440-engineer')).toBe('Acme');
    expect(boardToken('workable', 'https://apply.workable.com/acme/')).toBe('acme');
    expect(boardToken('workable', 'https://apply.workable.com/j/ABC123')).toBe('');
    expect(boardToken('recruitee', 'https://acme.recruitee.com/o/backend')).toBe('acme');
    expect(boardToken('recruitee', 'acme.recruitee.com/')).toBe('acme');
    expect(boardToken('recruitee', 'https://careers.acme.com/o/backend')).toBe('');
  });
});

describe('discovery runs', () => {
  it('stores jobs, is idempotent, and expires jobs that disappear', async () => {
    fakeBrowser.permissions.contains = vi.fn(async () => true) as never;
    await updateSettings((s) => ({ ...s, discovery: { ...s.discovery, enabled: true, sources: [src('greenhouse')] } }));

    const first = await runDiscovery({ fetchImpl: respond(greenhouseBody) as never });
    expect(first).toMatchObject({ fetched: 2, created: 2, errors: [] });
    const second = await runDiscovery({ fetchImpl: respond(greenhouseBody) as never });
    expect(second).toMatchObject({ created: 0, updated: 2 });
    expect(await listJobs()).toHaveLength(2);

    const shrunk = { jobs: greenhouseBody.jobs.slice(0, 1) };
    const third = await runDiscovery({ fetchImpl: respond(shrunk) as never });
    expect(third.expired).toBe(1);
    const expired = (await listJobs()).find((j) => j.sourceJobId === '102');
    expect(expired?.expired).toBe(true);
    expect((await getSettings()).discovery.sources[0]?.lastCount).toBe(1);
  });

  it('records a clear error when host permission is missing and keeps other sources working', async () => {
    fakeBrowser.permissions.contains = vi.fn(async ({ origins }: { origins: string[] }) => !origins[0]!.includes('lever')) as never;
    await updateSettings((s) => ({ ...s, discovery: { ...s.discovery, enabled: true, sources: [src('lever'), src('ashby')] } }));
    const res = await runDiscovery({ fetchImpl: respond(ashbyBody) as never });
    expect(res.errors[0]).toMatch(/has not been granted/);
    expect(res.created).toBe(1);
    expect((await getSettings()).discovery.sources.find((s) => s.kind === 'lever')?.lastError).toMatch(/not been granted/);
  });
});
