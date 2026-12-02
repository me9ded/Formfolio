import { AiError } from '../ai/client';
import { aiAnswerQuestion } from '../ai/features';
import type { ExtractedJob, ResumeContent } from '../types';
import { composeAnswer, hasSlot } from './answers';
import { CONSENT_RE, NEVER_RE, OTHER_PERSON_RE, SIGNATURE_RE } from './engine/classify';
import type { FillReport, Unanswered } from './engine/report';
import { normalize } from './engine/text';
import type { AnswerOutcome } from './fill';

/**
 * Filling written questions with AI when the applicant has no saved answer.
 *
 * Only questions about experience, skills and motivation qualify. Anything
 * that is a fact about the applicant's situation (eligibility, sponsorship,
 * pay, availability, relocation, demographics), a consent, a signature or
 * someone else's details is never answered by a model: a guess there is a
 * false statement made in the applicant's name.
 */

const AI_KINDS = new Set(['text', 'textarea', 'editable']);
const AI_CATEGORIES = new Set(['experience', 'custom']);
const AI_REASONS = new Set(['no_answer', 'skill']);

/** Personal facts a model can't know, whatever category the classifier gave them. */
const PERSONAL_FACT_RE =
  /salary|compensation|\bpay\b|\b(hourly|day|daily) rate\b|\bvisa\b|sponsor|authori[sz]|citizen|clearance|relocat|start date|notice period|\bavailab|when can you|gender|\brace\b|ethnic|veteran|disab|pronoun|how did you (hear|find)|referr|(street|home|mailing|postal|current) address|^address\b|postal code|\bzip\b|phone|e ?mail|\bname\b|\burl\b|website|linked ?in|github|portfolio|\bdate\b|\bage\b|criminal|convict|background check|\bdrug|\brelatives?\b|related to (anyone|someone|an? (current )?employee)|(worked|been employed|applied) (here|for us|with us|at this company)|former employee|non ?compete|\bgpa\b|\bgrades?\b/;

export function aiFillable(q: Unanswered): boolean {
  if (!AI_KINDS.has(q.kind ?? 'text')) return false;
  if (q.reason && !AI_REASONS.has(q.reason)) return false;
  if (q.category && !AI_CATEGORIES.has(q.category)) return false;
  const label = normalize(`${q.label} ${q.section ?? ''}`);
  if (!label.trim()) return false;
  return ![NEVER_RE, SIGNATURE_RE, OTHER_PERSON_RE, CONSENT_RE, PERSONAL_FACT_RE].some((re) => re.test(label));
}

export interface AiFillResult {
  /** Questions answered and filled on the page. */
  filled: Unanswered[];
  /** Questions the model's answer wasn't used for, and why (shown in the panel). */
  left: Array<{ q: Unanswered; why: string }>;
  /** Set when the provider failed (limits, connection): the remaining questions weren't tried. */
  error?: string;
}

export interface AiFillDeps {
  answer(q: Unanswered, value: string): Promise<AnswerOutcome>;
  ask?: typeof aiAnswerQuestion;
}

/** Drafts each eligible question from the profile, has the model write it, and fills it when the answer checks out. */
export async function aiFillQuestions(report: FillReport, profile: ResumeContent, job: ExtractedJob | null, deps: AiFillDeps): Promise<AiFillResult> {
  const ask = deps.ask ?? aiAnswerQuestion;
  const out: AiFillResult = { filled: [], left: [] };
  for (const q of report.unanswered.filter(aiFillable)) {
    const draft = composeAnswer(q.label, profile, job, { maxLength: q.maxLength, short: q.kind === 'text' });
    let text: string;
    try {
      const res = await ask(q.label, profile, job, { text: draft.text, evidence: draft.evidence.map((e) => e.text) }, q.maxLength);
      const { unsupportedNumbers: nums, unsupportedSkills: skills } = res.data.check;
      text = res.data.answer.trim();
      if (!text) {
        out.left.push({ q, why: 'nothing in your profile answers it' });
        continue;
      }
      if (hasSlot(text)) {
        out.left.push({ q, why: 'it needs your own words' });
        continue;
      }
      if (nums.length || skills.length) {
        out.left.push({ q, why: `the AI answer mentioned ${[...nums, ...skills].map((x) => `“${x}”`).join(', ')}, which isn’t in your profile` });
        continue;
      }
      if (q.maxLength && text.length > q.maxLength) text = text.slice(0, q.maxLength);
    } catch (e) {
      out.error = e instanceof AiError || e instanceof Error ? e.message : 'The AI provider failed.';
      break;
    }
    const filled = await deps.answer(q, text);
    if (filled.ok) out.filled.push(q);
    else out.left.push({ q, why: filled.message });
  }
  return out;
}

/** The report after AI filled some questions: they move from "need you" to filled, marked as written by AI. */
export function applyAiFill(report: FillReport, res: AiFillResult): FillReport {
  if (!res.filled.length) return report;
  const keys = new Set(res.filled.map((q) => q.id ?? q.label));
  return {
    ...report,
    unanswered: report.unanswered.filter((u) => !keys.has(u.id ?? u.label)),
    filled: [...report.filled, ...res.filled.map((q) => ({ label: q.label, key: 'saved' as const, id: q.id, basis: 'ai' as const }))],
  };
}

/** Whether only optional questions (or none) still need the applicant, so stepping on can continue. */
export const nothingRequiredLeft = (r: FillReport) => !r.unanswered.some((u) => u.required) && !(r.failed ?? []).length && !r.errors.length;
