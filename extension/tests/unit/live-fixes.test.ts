import { afterEach, describe, expect, it } from 'vitest';
import { classifyQuestion, mediaOnly } from '../../src/lib/autofill/engine/classify';
import { hasApplicationForm, scopedQuestions } from '../../src/lib/autofill/engine/detect';
import { findQuestions } from '../../src/lib/autofill/engine/discover';
import { hasCaptcha, mayOpenForm, needsLogin } from '../../src/lib/autofill/engine/steps';
import { extractJobFromDocument, isGonePage } from '../../src/lib/extraction/extract';

/** Regressions found by running Autofill on live application sites (tests/live). */

afterEach(() => {
  document.body.innerHTML = '';
});

describe('captchas that only challenge on submit do not stop filling', () => {
  it('ignores invisible reCAPTCHA and hCaptcha', () => {
    document.body.innerHTML = `
      <div class="grecaptcha-badge"><iframe src="https://www.google.com/recaptcha/api2/anchor?k=x"></iframe></div>
      <div class="h-captcha" data-sitekey="abc" data-size="invisible"></div>
      <iframe src="https://www.google.com/recaptcha/enterprise/anchor?k=x&size=invisible"></iframe>
      <iframe src="https://newassets.hcaptcha.com/captcha/v1/abc/static/hcaptcha-enclave.html#frame=en"></iframe>`;
    expect(hasCaptcha(document)).toBe(false);
  });

  it('still stops at a checkbox captcha and at a page-wide bot check', () => {
    document.body.innerHTML = `<div class="g-recaptcha" data-sitekey="abc"></div>`;
    expect(hasCaptcha(document)).toBe(true);
    document.body.innerHTML = `<h1>Verification Required</h1><p>Slide right to secure your access</p>`;
    expect(hasCaptcha(document)).toBe(true);
  });
});

describe('labels', () => {
  it('reads Lever-style custom questions from the text beside the field, not its name', () => {
    document.body.innerHTML = `<form><ul>
      <li class="application-question custom-question">
        <div class="application-label"><div class="text">What has been your proudest accomplishment?<span class="required">✱</span></div></div>
        <div class="application-field"><textarea name="cards[3da58b41][field0]" placeholder="Type your response"></textarea></div>
      </li></ul></form>`;
    const [q] = findQuestions(document);
    expect(q!.label).toBe('What has been your proudest accomplishment?');
    expect(q!.required).toBe(true);
  });

  it('leaves hidden helper text out of a label', () => {
    document.body.innerHTML = `<form><label>Current location<span>✱</span><div style="display:none">No location found. Try entering a different location</div><input name="location"></label></form>`;
    const [q] = findQuestions(document);
    expect(q!.label).toBe('Current location');
    expect(q!.required).toBe(true);
  });
});

describe('recruiting chatbots are not the application', () => {
  it('skips a chat reply box', () => {
    document.body.innerHTML = `<div class="paradox-widget"><input placeholder="Write a reply..."></div>`;
    expect(scopedQuestions(document)).toEqual([]);
    expect(hasApplicationForm(document)).toBe(false);
  });

  it('presses Apply even when a chatbot frame from the ATS domain is on the page', () => {
    document.body.innerHTML = `<a href="/oneclick-ui/x">Apply</a><iframe src="https://eu.winstonchat.smartrecruiters.com/v2?options=x"></iframe>`;
    expect(mayOpenForm(document)).toBe(true);
    document.body.innerHTML = `<iframe src="https://boards.greenhouse.io/embed/job_app?for=acme"></iframe>`;
    expect(mayOpenForm(document)).toBe(false);
  });
});

describe('uploads', () => {
  it('never treats a video-only upload as the résumé', () => {
    expect(mediaOnly('video/mp4, video/x-m4v, video/*')).toBe(true);
    expect(mediaOnly('.pdf,.doc,.docx')).toBe(false);
    expect(mediaOnly('')).toBe(false);
    document.body.innerHTML = `<form><label for="v">Upload Video résumé</label><input id="v" type="file" accept="video/mp4, video/*"></form>`;
    expect(classifyQuestion(findQuestions(document)[0]!)).toEqual({ type: 'file', doc: 'other' });
  });
});

describe('yes / no questions', () => {
  it('does not fill the current employer into a yes/no question that mentions it', () => {
    document.body.innerHTML = `<form><label for="a">Are you subject to any employment agreements with your current employer?</label><select id="a"><option></option><option>Yes</option><option>No</option></select></form>`;
    expect(classifyQuestion(findQuestions(document)[0]!).type).not.toBe('profile');
    document.body.innerHTML = `<form><label for="c">Current employer</label><input id="c"></form>`;
    expect(classifyQuestion(findQuestions(document)[0]!)).toMatchObject({ type: 'profile', key: 'currentCompany' });
  });
});

describe('sign-in steps without a password field', () => {
  it('recognises Workday-style "Sign in with…" buttons', () => {
    document.body.innerHTML = `<h2>Sign In</h2><button>Sign in with Google</button><button>Sign in with email</button>`;
    expect(needsLogin(document)).toBe(true);
  });

  it('is not fooled by a "Sign in" link on an application form', () => {
    document.body.innerHTML = `<a href="/login">Sign In</a><form><label for="e">Email</label><input id="e" type="email"></form>`;
    expect(needsLogin(document)).toBe(false);
  });
});

describe('expired postings', () => {
  it('are not detected as jobs even with the job still in the page head', () => {
    document.head.innerHTML = `<script type="application/ld+json">${JSON.stringify({ '@type': 'JobPosting', title: 'Engineer', description: 'x'.repeat(400), hiringOrganization: { name: 'Acme' } })}</script>`;
    document.body.innerHTML = `<h2>The page you are looking for doesn't exist.</h2>`;
    expect(isGonePage(document)).toBe(true);
    expect(extractJobFromDocument(document, 'https://acme.wd5.myworkdayjobs.com/en-US/careers/job/x').status).toBe('not_job');
    document.head.innerHTML = '';
  });

  it('leaves real postings alone', () => {
    document.body.innerHTML = `<h1>Senior Engineer</h1><h2>What you'll do</h2>`;
    expect(isGonePage(document)).toBe(false);
  });
});
