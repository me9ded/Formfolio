import { matchJob } from '../matching/service';
import { putResume } from '../storage/repo';
import type { JobRecord, MatchResult, Profile, ResumeContent, ResumeVersion } from '../types';
import { nowIso, uid } from '../util';
import { DEFAULT_TAILOR_OPTIONS, tailorResume } from './tailor';

/** The résumé part of the profile (what a version stores). */
export function profileContent(p: Profile): ResumeContent {
  const { version: _v, updatedAt: _u, preferences: _p, ...content } = p;
  return content;
}

export interface PerJobDeps {
  put(v: ResumeVersion): Promise<unknown>;
  match(job: JobRecord, profile: Profile): Promise<MatchResult | null>;
}

const DEFAULT_DEPS: PerJobDeps = { put: putResume, match: (job, profile) => matchJob(job, { profile }) };

/**
 * The résumé version tailored to this job: the one already saved for it (the
 * newest, so edits made in Résumé Studio are kept), or a new one. Tailoring
 * only selects, orders and trims the profile's own content (see tailor.ts).
 */
export async function tailoredForJob(job: JobRecord, profile: Profile, versions: ResumeVersion[], deps: PerJobDeps = DEFAULT_DEPS): Promise<{ version: ResumeVersion; created: boolean }> {
  const existing = versions.filter((v) => v.kind === 'tailored' && v.jobId === job.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  if (existing) return { version: existing, created: false };
  const { content } = tailorResume(profileContent(profile), job, await deps.match(job, profile), DEFAULT_TAILOR_OPTIONS);
  const now = nowIso();
  const version: ResumeVersion = { id: uid('res'), name: `${job.company} — ${job.title}`.slice(0, 80), kind: 'tailored', jobId: job.id, content, createdAt: now, updatedAt: now };
  await deps.put(version);
  return { version, created: true };
}
