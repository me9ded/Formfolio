# Privacy

_Last updated: 2026-12-02. This is the privacy policy for the Formfolio Chrome extension (formerly Job Copilot)._

Formfolio has no account, no analytics, no telemetry and no Formfolio server. **The developer receives none of your data.** Nothing you enter is sent anywhere except to the places listed under [What leaves your device](#what-leaves-your-device-and-when), and only when you trigger it: the job sites whose application forms you fill, the job boards you add as feeds, and, if you set them up, your AI provider and your own backend.

## What is stored, and where

All data lives in your Chrome profile (`chrome.storage.local`), on this device:

- Profile: contact details, summary, skills, experience, education, projects, certifications and job preferences
- Résumé versions: the extracted text of uploaded originals, plus tailored versions
- The uploaded PDF / DOCX file itself (so autofill can attach your own file). It's deleted with its résumé version, and included in backups
- Saved jobs: posting text and URL, your notes and corrections
- Applications: status history, dates, notes, contacts, follow-ups
- Cover letters and interview-prep notes
- A local **autofill activity log**: the last 50 runs, each with the time, site host, job title and company, how many fields were filled and why it stopped. It never contains anything typed into a form. It's shown on the panel's Home tab, included in backups and removed by Delete all data
- Settings, including the values you corrected for form autofill and your saved screening-question answers. These may include answers to voluntary EEO questions (gender, ethnicity, veteran or disability status) if you chose to save them; they are used only to fill those questions on application forms
- If you set up the optional backend: its address and access token (kept in this browser only; the token is never included in exports or backups)
- AI usage counters (no prompts or outputs), and caches of match scores and AI results

`chrome.storage.session` is cleared when Chrome exits. It holds:

- the detection result for each open tab (cleared when the tab navigates or closes)
- the last autofill report for a tab
- the job last analyzed in a tab (kept when the tab navigates, so a job's application form knows which job it is for; removed when the tab closes)
- the application queue, if you started one: which saved jobs are queued and in which tab
- short-lived requests between the toolbar popup, the right-click menu and the side panel, such as "autofill this tab" (a tab number and a time)

Chrome Sync is **not** used.

## What is read from web pages

- On sites you **enabled** in Settings → Job sites, the extractor runs on page load and reads the job posting (title, company, location, description, salary, dates). For pages that aren't job postings, nothing from the page is kept, only a "no job found" marker for that tab in session storage.
- On any other site, a page is touched only when you press **Autofill** (or use the shortcut or right-click menu), and only that tab.
- LinkedIn, Indeed, Glassdoor and ZipRecruiter pages are never read or filled.
- Your browsing history is never read or collected. A page's address is kept only for jobs: the posting and application links of a job you save, analyze or apply to, and the site name in the autofill log. These stay in this browser.

Job text is treated as untrusted: it is sanitized before display and never executed.

## What is written into web pages

On sites you enabled in Settings → Job sites, a small Formfolio button is shown on job postings (**Save**, **Autofill**) and application forms (**Autofill application**). It lives in its own isolated element that the page can't read, and can be turned off in Settings → Job sites → On-page button.

Form fields are filled only when you press **Autofill** (side panel or on-page button), choose **Autofill with Formfolio** from the right-click menu or press `Alt+Shift+J`, or, if you turned on **Start automatically**, when an application form opens on an enabled site while the side panel is open. Only that tab is filled:

- Your profile details (name, email, phone, location, links, current title and company, education), the résumé file you chose and any cover letter saved for that job are put into matching **empty** fields.
- Written questions ("Tell us about…", "Why do you want…") get a **suggested answer** in the side panel, built from your own résumé lines. It is put into the page only when you press **Use this answer**, after you've read and edited it. Drafts never claim a skill your profile doesn't list, and parts only you can write must be replaced first.
- If you turn on **Fill written questions with AI** (off by default), experience and open questions are answered by the AI provider you configured, from your profile, and marked *written by AI* in the panel. Eligibility, sponsorship, pay, availability, demographic, consent and signature questions are never sent to AI or answered by it.
- Screening questions (work authorization, sponsorship, salary, start date, how you heard, EEO / demographic questions…) are answered **only** with answers you saved in Settings → Applications or in the side panel. Nothing is guessed; unanswered questions are listed for you. "I agree / I certify" boxes are ticked only if you turned that on.
- It presses the page's own buttons the way you would: **Apply** to open the form, **Next / Continue** between steps, and options in pickers. It never presses the final **Submit** on its own. You either press it on the page yourself, or press **Review & submit → Submit this application** in the side panel, which presses it once, for that one application, after checking that nothing required is empty and no CAPTCHA is shown. The application queue opens and fills jobs one after another but never submits; each one waits for you.
- It stops at CAPTCHAs and sign-in pages, and never fills passwords, ID or Social Security / Insurance numbers, dates of birth or payment details.
- The values stay in the extension's isolated content-script world until they are put into the form. Once there they belong to that page, as if you had typed them, and the site may read them before you submit.
- Autofill is refused on LinkedIn, Indeed, Glassdoor and ZipRecruiter.

## What leaves your device, and when

| Data | Destination | When |
|---|---|---|
| The profile details, résumé file, cover letter and answers that Autofill puts into a form | The job site you are applying on (the employer, or the applicant-tracking system it uses) | The page can read the values once they are in its form, and receives them when the application is submitted, by you or by **Review & submit** on your click. That site's own privacy policy applies to what you send it. |
| A company identifier (e.g. `acme`) | `boards-api.greenhouse.io`, `api.lever.co`, `api.ashbyhq.com`, `apply.workable.com`, `api.smartrecruiters.com`, `<company>.recruitee.com` | When you add a job feed and when it refreshes (manually, or on the schedule you enabled). No profile data is sent, and no cookies. |
| Job text + relevant profile text | The AI provider **you** configured for that feature | Only when you press an AI button (e.g. "Draft with AI", or "Improve with AI" on a suggested answer, which also sends that question and draft), or during Autofill if you turned on **Fill written questions with AI** (the question text and relevant profile text). Off by default for every feature. |
| Full backup (profile, résumés, jobs, applications, settings, **without** the backend token) | Your own backend | Only when you press **Upload backup**, after you ticked the backend's consent checkbox. The backend keeps only the latest upload; uploading again replaces it, and `DELETE /v1/sync` on your backend removes it. |

For AI:
- **Ollama / local OpenAI-compatible server**: the request goes to a server on your own machine.
- **Your backend**: you must tick a consent checkbox before anything is sent. The backend forwards the request to the provider it is configured with (e.g. Anthropic or OpenAI). That provider's own data policy then applies. The backend stores only usage counts (feature, model, token counts, errors), never prompts or outputs.
- Provider API keys never live in the extension. Hosted providers are reached only through your backend.

## How long data is kept

Until you delete it. Everything in `chrome.storage.local` stays until you delete the item (a job, an application, a résumé version), press **Delete all data**, or remove the extension. Session data is cleared when Chrome exits. The autofill log keeps only the last 50 runs. Caches are rebuilt as needed and are not exported.

## Your controls

- **Settings → Data → Export backup**: a complete JSON copy of your data
- **Settings → Data → Delete all data**: removes everything from this browser (typed confirmation)
- **Settings → Privacy**: lists granted permissions and site access, with **Revoke** buttons
- Removing the extension deletes all of its local data

## Limited Use

Formfolio's use of information complies with the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements. Your data is used only to provide the features described above. It is not sold, not used for advertising, and not used to determine creditworthiness or for lending. It is not transferred to anyone except as described in [What leaves your device](#what-leaves-your-device-and-when), at your direction. No person reads it: the developer never receives it.

## Contact

Questions about this policy or the extension: open an issue at [github.com/me9ded/job-copilot/issues](https://github.com/me9ded/job-copilot/issues).

## Factual integrity

Formfolio never adds employers, titles, dates, skills, metrics or credentials to your résumé. Tailoring only reorders, selects and trims your existing content. AI suggestions are checked against your profile; numbers and skills that don't appear in it are flagged, and nothing is applied without your explicit choice.
