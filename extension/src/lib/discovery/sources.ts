import { finalizeJob } from '../extraction/normalize';
import type { DiscoverySource, DiscoverySourceKind, ExtractedJob, Salary, WorkArrangement } from '../types';
import { decodeEntities, htmlToTextLite } from '../util';

/**
 * Adapters for documented, public, unauthenticated job-board APIs:
 *  - Greenhouse Job Board API: https://developers.greenhouse.io/job-board.html
 *  - Lever Postings API:       https://github.com/lever/postings-api
 *  - Ashby Job Postings API:   https://developers.ashbyhq.com/docs/public-job-posting-api
 *  - Workable public jobs:     https://help.workable.com/hc/en-us/articles/115012771647
 *    (the documented www.workable.com/api/accounts/<account> route redirects to the widget endpoint used here)
 *  - SmartRecruiters Posting API (unauthenticated, public data): https://developers.smartrecruiters.com/docs/posting-api
 *  - Recruitee Careers Site API (public, no auth): https://docs.recruitee.com/reference/offers
 * Each adapter is independent; a failing source never affects the others.
 */

export interface DiscoveredJob {
  sourceJobId: string;
  job: ExtractedJob;
}

export interface SourceAdapter {
  kind: DiscoverySourceKind;
  label: string;
  apiOrigin: string;
  endpoint(token: string): string;
  boardUrl(token: string): string;
  parse(body: unknown, source: DiscoverySource): DiscoveredJob[];
  /**
   * For boards whose list has no descriptions (SmartRecruiters): fetch each posting's details,
   * at most MAX_DETAILS per run, after the title filter. `get` returns the parsed JSON or throws.
   */
  details?(found: DiscoveredJob[], source: DiscoverySource, get: (url: string) => Promise<unknown>): Promise<DiscoveredJob[]>;
}

/** Detail requests per source and run, so a large board can't flood its API. */
export const MAX_DETAILS = 40;

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

function arrangementFrom(v: string | undefined, isRemote?: boolean): WorkArrangement {
  const t = (v ?? '').toLowerCase().replace(/[^a-z]/g, '');
  if (t === 'remote' || isRemote) return 'remote';
  if (t === 'hybrid') return 'hybrid';
  if (t === 'onsite' || t === 'inoffice') return 'onsite';
  return 'unknown';
}

const greenhouse: SourceAdapter = {
  kind: 'greenhouse',
  label: 'Greenhouse',
  apiOrigin: 'https://boards-api.greenhouse.io/*',
  endpoint: (t) => `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(t)}/jobs?content=true`,
  boardUrl: (t) => `https://job-boards.greenhouse.io/${encodeURIComponent(t)}`,
  parse(body, source) {
    if (!isObj(body) || !Array.isArray(body.jobs)) throw new Error('Unexpected Greenhouse response');
    return body.jobs.filter(isObj).flatMap((j) => {
      const id = j.id !== undefined ? String(j.id) : undefined;
      const title = str(j.title);
      const url = str(j.absolute_url);
      if (!id || !title || !url) return [];
      const html = decodeEntities(str(j.content) ?? '');
      return [
        {
          sourceJobId: id,
          job: finalizeJob({
            title,
            company: str(j.company_name) ?? (source.label || source.token),
            location: isObj(j.location) ? str(j.location.name) : undefined,
            descriptionText: htmlToTextLite(html),
            descriptionHtml: html,
            datePosted: str(j.first_published) ?? str(j.updated_at),
            url,
            applyUrl: `${url}#app`,
            adapter: 'greenhouse-api',
          }),
        },
      ];
    });
  },
};

const lever: SourceAdapter = {
  kind: 'lever',
  label: 'Lever',
  apiOrigin: 'https://api.lever.co/*',
  endpoint: (t) => `https://api.lever.co/v0/postings/${encodeURIComponent(t)}?mode=json`,
  boardUrl: (t) => `https://jobs.lever.co/${encodeURIComponent(t)}`,
  parse(body, source) {
    if (!Array.isArray(body)) throw new Error('Unexpected Lever response');
    return body.filter(isObj).flatMap((j) => {
      const id = str(j.id);
      const title = str(j.text);
      const url = str(j.hostedUrl);
      if (!id || !title || !url) return [];
      const cats = isObj(j.categories) ? j.categories : {};
      const lists = Array.isArray(j.lists) ? j.lists.filter(isObj) : [];
      const listText = lists.map((l) => `${str(l.text) ?? ''}\n${htmlToTextLite(`<ul>${str(l.content) ?? ''}</ul>`)}`).join('\n\n');
      const listHtml = lists.map((l) => `<h3>${str(l.text) ?? ''}</h3><ul>${str(l.content) ?? ''}</ul>`).join('');
      const range = isObj(j.salaryRange) ? j.salaryRange : undefined;
      const interval = str(range?.interval) ?? '';
      const salary: Salary | undefined =
        range && (num(range.min) || num(range.max))
          ? {
              min: num(range.min),
              max: num(range.max),
              currency: str(range.currency),
              period: /hour/.test(interval) ? 'hour' : /month/.test(interval) ? 'month' : 'year',
            }
          : undefined;
      const created = num(j.createdAt);
      return [
        {
          sourceJobId: id,
          job: finalizeJob({
            title,
            company: source.label || source.token,
            location: str(cats.location),
            employmentType: str(cats.commitment),
            workArrangement: arrangementFrom(str(j.workplaceType)),
            salary,
            descriptionText: [str(j.descriptionPlain) ?? htmlToTextLite(str(j.description) ?? ''), listText, str(j.additionalPlain) ?? ''].join('\n\n'),
            descriptionHtml: `${str(j.description) ?? ''}${listHtml}${str(j.additional) ?? ''}`,
            datePosted: created ? new Date(created).toISOString() : undefined,
            url,
            applyUrl: str(j.applyUrl),
            adapter: 'lever-api',
          }),
        },
      ];
    });
  },
};

const ashby: SourceAdapter = {
  kind: 'ashby',
  label: 'Ashby',
  apiOrigin: 'https://api.ashbyhq.com/*',
  endpoint: (t) => `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(t)}?includeCompensation=true`,
  boardUrl: (t) => `https://jobs.ashbyhq.com/${encodeURIComponent(t)}`,
  parse(body, source) {
    if (!isObj(body) || !Array.isArray(body.jobs)) throw new Error('Unexpected Ashby response');
    return body.jobs.filter(isObj).flatMap((j) => {
      if (j.isListed === false) return [];
      const id = str(j.id);
      const title = str(j.title);
      const url = str(j.jobUrl);
      if (!id || !title || !url) return [];
      const comp = isObj(j.compensation) ? j.compensation : undefined;
      const salaryPart = Array.isArray(comp?.summaryComponents)
        ? (comp.summaryComponents as unknown[]).filter(isObj).find((c) => c.compensationType === 'Salary')
        : undefined;
      const salary: Salary | undefined = salaryPart
        ? {
            min: num(salaryPart.minValue),
            max: num(salaryPart.maxValue),
            currency: str(salaryPart.currencyCode),
            period: /hour/i.test(str(salaryPart.interval) ?? '') ? 'hour' : 'year',
            text: str(comp?.compensationTierSummary),
          }
        : undefined;
      const employment = str(j.employmentType)?.replace(/([a-z])([A-Z])/g, '$1-$2');
      return [
        {
          sourceJobId: id,
          job: finalizeJob({
            title,
            company: source.label || source.token,
            location: str(j.location),
            employmentType: employment,
            workArrangement: arrangementFrom(str(j.workplaceType), j.isRemote === true),
            salary,
            descriptionText: str(j.descriptionPlain) ?? htmlToTextLite(str(j.descriptionHtml) ?? ''),
            descriptionHtml: str(j.descriptionHtml),
            datePosted: str(j.publishedAt),
            url,
            applyUrl: str(j.applyUrl),
            adapter: 'ashby-api',
          }),
        },
      ];
    });
  },
};

const workable: SourceAdapter = {
  kind: 'workable',
  label: 'Workable',
  apiOrigin: 'https://apply.workable.com/*',
  endpoint: (t) => `https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(t)}?details=true`,
  boardUrl: (t) => `https://apply.workable.com/${encodeURIComponent(t)}/`,
  parse(body, source) {
    if (!isObj(body) || !Array.isArray(body.jobs)) throw new Error('Unexpected Workable response');
    const company = str(body.name) ?? (source.label || source.token);
    return body.jobs.filter(isObj).flatMap((j) => {
      const id = str(j.shortcode);
      const title = str(j.title);
      const url = str(j.url) ?? str(j.shortlink);
      if (!id || !title || !url) return [];
      const html = str(j.description) ?? '';
      const place = [str(j.city), str(j.state), str(j.country)].filter(Boolean).join(', ');
      return [
        {
          sourceJobId: id,
          job: finalizeJob({
            title,
            company,
            location: place || undefined,
            employmentType: str(j.employment_type),
            workArrangement: arrangementFrom(undefined, j.telecommuting === true),
            descriptionText: htmlToTextLite(html),
            descriptionHtml: html || undefined,
            datePosted: str(j.published_on) ?? str(j.created_at),
            url,
            applyUrl: str(j.application_url),
            adapter: 'workable-api',
          }),
        },
      ];
    });
  },
};

const smartrecruiters: SourceAdapter = {
  kind: 'smartrecruiters',
  label: 'SmartRecruiters',
  apiOrigin: 'https://api.smartrecruiters.com/*',
  endpoint: (t) => `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(t)}/postings?limit=100`,
  boardUrl: (t) => `https://jobs.smartrecruiters.com/${encodeURIComponent(t)}`,
  parse(body, source) {
    if (!isObj(body) || !Array.isArray(body.content)) throw new Error('Unexpected SmartRecruiters response');
    return body.content.filter(isObj).flatMap((j) => {
      const id = str(j.id);
      const title = str(j.name);
      if (!id || !title) return [];
      const loc = isObj(j.location) ? j.location : {};
      const company = isObj(j.company) ? str(j.company.name) : undefined;
      return [
        {
          sourceJobId: id,
          job: finalizeJob({
            title,
            company: company ?? (source.label || source.token),
            location: str(loc.fullLocation) ?? [str(loc.city), str(loc.region), str(loc.country)?.toUpperCase()].filter(Boolean).join(', '),
            employmentType: isObj(j.typeOfEmployment) ? str(j.typeOfEmployment.label) : undefined,
            workArrangement: loc.remote === true ? 'remote' : loc.hybrid === true ? 'hybrid' : 'unknown',
            descriptionText: '',
            datePosted: str(j.releasedDate),
            url: `https://jobs.smartrecruiters.com/${encodeURIComponent(source.token)}/${id}`,
            adapter: 'smartrecruiters-api',
          }),
        },
      ];
    });
  },
  async details(found, source, get) {
    const out: DiscoveredJob[] = [];
    for (const [i, d] of found.entries()) {
      if (i >= MAX_DETAILS) {
        out.push(d);
        continue;
      }
      try {
        const body = await get(`https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(source.token)}/postings/${encodeURIComponent(d.sourceJobId)}`);
        const sections = isObj(body) && isObj(body.jobAd) && isObj(body.jobAd.sections) ? body.jobAd.sections : {};
        const html = ['jobDescription', 'qualifications', 'additionalInformation']
          .map((k) => (isObj(sections[k]) ? str((sections[k] as Json).text) : undefined))
          .filter(Boolean)
          .join('\n');
        const { completeness: _c, missingFields: _m, warnings: _w, adapter: _a, ...base } = d.job;
        out.push({
          ...d,
          job: finalizeJob({
            ...base,
            descriptionText: htmlToTextLite(html),
            descriptionHtml: html || undefined,
            url: (isObj(body) && str(body.postingUrl)) || d.job.url,
            applyUrl: (isObj(body) && str(body.applyUrl)) || undefined,
            adapter: 'smartrecruiters-api',
          }),
        });
      } catch {
        out.push(d); // keep the posting without its description; it's still listed
      }
    }
    return out;
  },
};

const recruitee: SourceAdapter = {
  kind: 'recruitee',
  label: 'Recruitee',
  apiOrigin: 'https://*.recruitee.com/*',
  endpoint: (t) => `https://${encodeURIComponent(t)}.recruitee.com/api/offers/`,
  boardUrl: (t) => `https://${encodeURIComponent(t)}.recruitee.com/`,
  parse(body, source) {
    if (!isObj(body) || !Array.isArray(body.offers)) throw new Error('Unexpected Recruitee response');
    return body.offers.filter(isObj).flatMap((j) => {
      const id = j.id !== undefined ? String(j.id) : undefined;
      const title = str(j.title);
      const url = str(j.careers_url);
      if (!id || !title || !url) return [];
      const html = [str(j.description), str(j.requirements)].filter(Boolean).join('\n');
      const sal = isObj(j.salary) ? j.salary : undefined;
      const salary: Salary | undefined =
        sal && (num(Number(sal.min)) || num(Number(sal.max)))
          ? { min: num(Number(sal.min)) || undefined, max: num(Number(sal.max)) || undefined, currency: str(sal.currency), period: /hour/i.test(str(sal.period) ?? '') ? 'hour' : 'year' }
          : undefined;
      return [
        {
          sourceJobId: id,
          job: finalizeJob({
            title,
            company: str(j.company_name) ?? (source.label || source.token),
            location: str(j.location) ?? [str(j.city), str(j.country)].filter(Boolean).join(', '),
            employmentType: str(j.employment_type_code)?.replace(/_/g, ' '),
            workArrangement: j.remote === true ? 'remote' : j.hybrid === true ? 'hybrid' : j.on_site === true ? 'onsite' : 'unknown',
            salary,
            descriptionText: htmlToTextLite(html),
            descriptionHtml: html || undefined,
            datePosted: str(j.published_at)?.replace(' UTC', 'Z').replace(' ', 'T'),
            url,
            applyUrl: str(j.careers_apply_url),
            adapter: 'recruitee-api',
          }),
        },
      ];
    });
  },
};

export const SOURCE_ADAPTERS: Record<DiscoverySourceKind, SourceAdapter> = { greenhouse, lever, ashby, workable, smartrecruiters, recruitee };

/**
 * The board name from what the user typed: a bare name, or a pasted board / posting URL.
 * Recruitee boards are subdomains (company.recruitee.com); the others are the first path segment.
 */
export function boardToken(kind: DiscoverySourceKind, input: string): string {
  const raw = input.trim();
  if (!/^https?:\/\//i.test(raw) && !/\.[a-z]{2,}\//i.test(raw)) return raw.split(/[/?#]/)[0] ?? '';
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (kind === 'recruitee') return u.hostname.endsWith('.recruitee.com') ? u.hostname.split('.')[0]! : '';
    // apply.workable.com/api/v1/widget/accounts/<name> and jobs.smartrecruiters.com/<Company>/<id> both work.
    const parts = u.pathname.split('/').filter(Boolean);
    if (kind === 'workable' && parts[0] === 'api') return parts.at(-1) ?? '';
    if (kind === 'workable' && parts[0] === 'j') return ''; // a posting link has no account name in it
    return parts[0] ?? '';
  } catch {
    return '';
  }
}

export function titleFilterMatches(title: string, filter: string): boolean {
  const terms = filter
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  if (!terms.length) return true;
  const t = title.toLowerCase();
  const include = terms.filter((x) => !x.startsWith('-'));
  const exclude = terms.filter((x) => x.startsWith('-')).map((x) => x.slice(1));
  if (exclude.some((x) => x && t.includes(x))) return false;
  return include.length === 0 || include.some((x) => t.includes(x));
}

export async function fetchSource(
  source: DiscoverySource,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 20_000,
): Promise<DiscoveredJob[]> {
  const adapter = SOURCE_ADAPTERS[source.kind];
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(adapter.endpoint(source.token), {
      signal: ctrl.signal,
      headers: { Accept: 'application/json' },
      credentials: 'omit',
    });
    if (res.status === 404) throw new Error(`No ${adapter.label} board named “${source.token}”.`);
    if (res.status === 429) throw new Error(`${adapter.label} rate limit reached; try again later.`);
    if (!res.ok) throw new Error(`${adapter.label} returned HTTP ${res.status}.`);
    const body: unknown = await res.json();
    const found = adapter.parse(body, source).filter((d) => titleFilterMatches(d.job.title, source.titleFilter));
    if (!adapter.details) return found;
    clearTimeout(timer); // the list arrived; each detail request gets its own time limit
    const get = async (url: string) => {
      const one = new AbortController();
      const t = setTimeout(() => one.abort(), timeoutMs);
      try {
        const r = await fetchImpl(url, { signal: one.signal, headers: { Accept: 'application/json' }, credentials: 'omit' });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return (await r.json()) as unknown;
      } finally {
        clearTimeout(t);
      }
    };
    return await adapter.details(found, source, get);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw new Error(`${adapter.label} did not respond within ${timeoutMs / 1000}s.`);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
