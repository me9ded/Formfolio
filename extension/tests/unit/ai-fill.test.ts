import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { routeMessage } from '../../src/background/router';
import { aiFillable, aiFillQuestions, applyAiFill, nothingRequiredLeft } from '../../src/lib/autofill/aiFill';
import { hasApplicationForm } from '../../src/lib/autofill/engine/detect';
import { emptyReport, type Unanswered } from '../../src/lib/autofill/engine/report';
import { updateSettings } from '../../src/lib/storage/repo';
import { SESSION_KEYS } from '../../src/lib/storage/schema';
import { makeProfile } from '../helpers';

const written = (label: string, extra: Partial<Unanswered> = {}): Unanswered => ({ label, required: true, kind: 'textarea', reason: 'no_answer', id: label, ...extra });

describe('which questions AI may answer', () => {
  it('takes written experience and open questions', () => {
    expect(aiFillable(written('Describe a challenging project you worked on'))).toBe(true);
    expect(aiFillable(written('Tell us about your Python experience', { category: 'experience' }))).toBe(true);
    expect(aiFillable(written('How did you collaborate with designers to generate ideas?', { category: 'custom' }))).toBe(true);
    expect(aiFillable(written('How did you address a difficult bug?'))).toBe(true);
  });

  it('never answers facts about the applicant, consents or signatures', () => {
    for (const label of [
      'What are your salary expectations?',
      'Will you now or in the future require visa sponsorship?',
      'Are you legally authorized to work in Canada?',
      'When are you available to start?',
      'How did you hear about us?',
      'Gender',
      'Home address',
      'Please type your full name as an electronic signature',
      'Have you ever been convicted of a criminal offence?',
      'Name of the employee who referred you',
      'I certify that the information above is true',
      'Social insurance number',
    ])
      expect(aiFillable(written(label)), label).toBe(false);
  });

  it('skips sensitive categories and choice questions whatever the wording', () => {
    expect(aiFillable(written('Tell us more', { category: 'eligibility' }))).toBe(false);
    expect(aiFillable(written('Tell us more', { category: 'demographics' }))).toBe(false);
    expect(aiFillable(written('Do you know Python?', { kind: 'radio' }))).toBe(false);
    expect(aiFillable(written('Describe your work', { reason: 'signature' }))).toBe(false);
    expect(aiFillable(written('Describe your work', { reason: 'ambiguous' }))).toBe(false);
  });
});

describe('filling with AI', () => {
  const profile = makeProfile();
  const answerFrom = (answer: string, check = { unsupportedNumbers: [] as string[], unsupportedSkills: [] as string[], ok: true }) =>
    vi.fn(async () => ({ data: { answer, evidence: [], droppedUnsupported: 0, check }, cached: false }) as never);

  it('fills a checked answer and marks it as written by AI', async () => {
    const report = { ...emptyReport('https://x.test'), stop: 'needs_answers' as const, unanswered: [written('Describe a project you are proud of')] };
    const answer = vi.fn(async () => ({ ok: true as const, value: 'x' }));
    const res = await aiFillQuestions(report, profile, null, { answer, ask: answerFrom('I built the payments API in Go.') });
    expect(answer).toHaveBeenCalledWith(report.unanswered[0], 'I built the payments API in Go.');
    const after = applyAiFill(report, res);
    expect(after.unanswered).toEqual([]);
    expect(after.filled).toEqual([{ label: 'Describe a project you are proud of', key: 'saved', id: 'Describe a project you are proud of', basis: 'ai' }]);
    expect(nothingRequiredLeft(after)).toBe(true);
  });

  it('leaves answers with made-up claims, placeholders or nothing to say', async () => {
    const report = { ...emptyReport('https://x.test'), unanswered: [written('Describe your leadership experience')] };
    const answer = vi.fn();
    const flagged = await aiFillQuestions(report, profile, null, { answer, ask: answerFrom('I led a team of 40.', { unsupportedNumbers: ['40'], unsupportedSkills: [], ok: false }) });
    const slot = await aiFillQuestions(report, profile, null, { answer, ask: answerFrom('I want to join because [your reason].') });
    const empty = await aiFillQuestions(report, profile, null, { answer, ask: answerFrom('') });
    expect(answer).not.toHaveBeenCalled();
    expect(flagged.left[0]!.why).toMatch(/“40”/);
    expect(slot.left[0]!.why).toMatch(/own words/);
    expect(empty.left[0]!.why).toMatch(/nothing in your profile/);
  });

  it('never asks the model about questions it may not answer', async () => {
    const report = { ...emptyReport('https://x.test'), unanswered: [written('What are your salary expectations?'), written('Gender', { kind: 'select' })] };
    const ask = answerFrom('anything');
    const res = await aiFillQuestions(report, profile, null, { answer: vi.fn(), ask });
    expect(ask).not.toHaveBeenCalled();
    expect(res.filled).toEqual([]);
  });

  it('stops at a provider error instead of guessing', async () => {
    const report = { ...emptyReport('https://x.test'), unanswered: [written('Describe a project'), written('Describe a challenge')] };
    const ask = vi.fn(async () => {
      throw new Error('Daily AI limit reached');
    });
    const res = await aiFillQuestions(report, profile, null, { answer: vi.fn(), ask: ask as never });
    expect(ask).toHaveBeenCalledTimes(1);
    expect(res.error).toBe('Daily AI limit reached');
  });
});

describe('application form detection', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('recognises an application form', () => {
    document.body.innerHTML = `<form>
      <label for="f">First name</label><input id="f">
      <label for="l">Last name</label><input id="l">
      <label for="e">Email</label><input id="e" type="email">
      <label for="r">Résumé</label><input id="r" type="file">
    </form>`;
    expect(hasApplicationForm(document)).toBe(true);
  });

  it('ignores search boxes and newsletter sign-ups', () => {
    document.body.innerHTML = `<form role="search"><label for="q">Search jobs</label><input id="q"></form>
      <form><label for="n">Email</label><input id="n" type="email"><button>Subscribe to our newsletter</button></form>`;
    expect(hasApplicationForm(document)).toBe(false);
  });
});

describe('auto-start', () => {
  const url = 'https://jobs.lever.co/acme/1f2e3d4c-aaaa-bbbb-cccc-1234567890ab/apply';
  const sender = {
    id: fakeBrowser.runtime.id,
    url,
    frameId: 0,
    tab: { id: 9, windowId: 1, index: 0, pinned: false, highlighted: false, active: true, incognito: false, selected: true, discarded: false, autoDiscardable: true, groupId: -1 },
  };

  it('does nothing while it is off', async () => {
    expect(await routeMessage({ type: 'detector/formFound', url }, sender as never)).toEqual({ ok: true, data: { autoStarted: false } });
    expect((await fakeBrowser.storage.session.get(SESSION_KEYS.autofillRequest))[SESSION_KEYS.autofillRequest]).toBeUndefined();
  });

  it('asks the panel to fill once per tab, not on every step', async () => {
    await updateSettings((s) => ({ ...s, autofill: { ...s.autofill, autoStart: true } }));
    expect(await routeMessage({ type: 'detector/formFound', url }, sender as never)).toEqual({ ok: true, data: { autoStarted: true } });
    const req = (await fakeBrowser.storage.session.get(SESSION_KEYS.autofillRequest))[SESSION_KEYS.autofillRequest] as { tabId: number };
    expect(req.tabId).toBe(9);
    expect(await routeMessage({ type: 'detector/formFound', url }, sender as never)).toEqual({ ok: true, data: { autoStarted: false } });
  });

  it('rejects a form reported for another origin', async () => {
    expect(await routeMessage({ type: 'detector/formFound', url: 'https://bank.example/' }, sender as never)).toEqual({ ok: false, error: 'URL mismatch' });
  });
});
