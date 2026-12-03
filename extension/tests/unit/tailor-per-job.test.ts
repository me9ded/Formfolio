import { describe, expect, it, vi } from 'vitest';
import { tailoredForJob } from '../../src/lib/resume/perJob';
import { AutofillSettings, type JobRecord, type ResumeVersion } from '../../src/lib/types';
import { makeJob, makeProfile } from '../helpers';

const job = { ...makeJob(), id: 'job_1' } as JobRecord;
const deps = () => ({ put: vi.fn(async () => undefined), match: vi.fn(async () => null) });

describe('a résumé tailored to each job', () => {
  it('is off by default', () => {
    expect(AutofillSettings.parse({}).tailorPerJob).toBe(false);
  });

  it('is made once from the profile and saved as a tailored version for that job', async () => {
    const profile = makeProfile();
    const d = deps();
    const { version, created } = await tailoredForJob(job, profile, [], d);
    expect(created).toBe(true);
    expect(d.put).toHaveBeenCalledWith(version);
    expect(version).toMatchObject({ kind: 'tailored', jobId: 'job_1', name: 'Acme — Senior Backend Engineer' });
    // Only the profile's own content: no new employers, and every bullet comes from the profile.
    const bullets = new Set(profile.experience.flatMap((e) => e.bullets));
    expect(version.content.experience.map((e) => e.company).every((c) => profile.experience.some((p) => p.company === c))).toBe(true);
    for (const b of version.content.experience.flatMap((e) => e.bullets)) expect(bullets.has(b)).toBe(true);
  });

  it('reuses the newest version already saved for the job, so edits are kept', async () => {
    const profile = makeProfile();
    const mk = (id: string, updatedAt: string, jobId = 'job_1'): ResumeVersion => ({ id, name: id, kind: 'tailored', jobId, content: profile, createdAt: updatedAt, updatedAt });
    const d = deps();
    const res = await tailoredForJob(job, profile, [mk('old', '2026-11-01'), mk('edited', '2026-11-20'), mk('other-job', '2026-12-01', 'job_2')], d);
    expect(res).toMatchObject({ created: false, version: { id: 'edited' } });
    expect(d.put).not.toHaveBeenCalled();
  });
});
