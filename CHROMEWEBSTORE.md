# Chrome Web Store Listing — Job Copilot

> Last Updated: 2026-12-02

Everything to paste into the [Chrome Developer Dashboard](https://chrome.google.com/webstore/devconsole). Upload `extension/dist/job-copilot-extension-<version>-chrome.zip` (built with `cd extension && npm run zip`).

## Store Listing

**Extension Name**
Job Copilot

**Short Description** (manifest `description`, 104 characters)
Autofill job applications from your own résumé. Parsed and stored locally in your browser.

**Detailed Description**

```
Job Copilot fills in job applications for you from your own résumé, shows how well each posting matches your experience, and tracks every application, with everything stored in your browser.

AUTOFILL APPLICATIONS
Open an application form and press Autofill. Job Copilot types your name, contact details, links, current role and education into the matching fields, picks options in dropdowns, radio buttons and pickers, attaches your résumé file, and moves through multi-step forms by pressing Next for you. Every value is checked after filling; anything it couldn't fill is listed and outlined in red on the page.

ANSWERS YOU CONTROL
Written questions ("Why do you want to work here?") get a suggested answer built from your own résumé lines, shown in the side panel for you to edit before it goes into the page. Screening questions such as work authorization, sponsorship, salary and demographics are answered only with answers you saved yourself; nothing is guessed. It never signs for you, never fills passwords or ID numbers, and stops at CAPTCHAs and sign-in pages.

YOU SUBMIT
Job Copilot stops before the final Submit button. Press it on the page yourself, or press Review & submit in the side panel to see what's about to be sent and submit that one application. Applications are marked Applied only after you confirm.

JOB MATCHING
Open a job posting and press Analyze to see a match score, the required skills you already have, and the gaps, compared with your résumé.

TRACKER
Save jobs and follow each application from Saved to Applied, Interviewing and Offer, with dates, notes, contacts and follow-up reminders. Mark several jobs Ready to apply and start a queue: each one opens and is filled in turn, and you review and submit or skip each.

RÉSUMÉ STUDIO
Import your résumé (PDF, DOCX or text), check what was found, and create versions tailored to a job. Tailoring only selects, reorders and trims what is already in your résumé; it never adds experience or skills.

WORKS ON
Company career sites and common applicant tracking systems, including Greenhouse, Lever, Ashby, Workable, SmartRecruiters, Workday, iCIMS, Taleo, SuccessFactors, Jobvite, BambooHR, Recruitee and Teamtailor pages. It does not run on LinkedIn, Indeed, Glassdoor or ZipRecruiter.

HOW TO USE
1. Open the side panel from the toolbar icon and import your résumé on the Profile tab.
2. Open a job's application form and press Autofill.
3. Answer anything it lists for you, check the page, and submit.

PRIVACY
No account, no analytics, no tracking. Your profile, résumé, jobs and applications are stored only in your browser. Job Copilot reads a page only on sites you enable or when you press a button. Optional AI features are off by default and use only the provider you set up (a model on your own computer or your own server). Full details: https://github.com/me9ded/job-copilot/blob/main/docs/PRIVACY.md

Source code and support: https://github.com/me9ded/job-copilot
```

**Category**
Productivity → Workflow & Planning

**Single Purpose**
Helps you apply for jobs: fills in job application forms from your own résumé, and compares job postings with it.

**Primary Language**
English

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon | 128×128 PNG | ✅ Ready | `extension/public/icon/128.png` |
| Screenshot 1 | 1280×800 | ✅ Ready | `store-assets/1-autofill.png` |
| Screenshot 2 | 1280×800 | ✅ Ready | `store-assets/2-job-match.png` |
| Screenshot 3 | 1280×800 | ✅ Ready | `store-assets/3-tracker.png` |
| Screenshot 4 | 1280×800 | ✅ Ready | `store-assets/4-profile.png` |
| Small Promo Tile | 440×280 | ⬜ Not created (optional) | |

### Screenshot Notes
All screenshots use a fictional applicant (Jordan Avery) and fictional employers.
1. Autofill on an application form: filled fields outlined in green, a suggested answer in the side panel.
2. Job match: score, skills found, gaps.
3. Applications table with statuses and match scores.
4. Résumé Studio profile.

## Permissions Justification

Paste each into the matching field on the Privacy practices tab.

| Permission | Justification |
|------------|---------------|
| `storage` | Saves the user's profile, résumé, saved jobs, applications and settings on their own device, and remembers per-tab state (the job analyzed in a tab, the last autofill report) while the browser is open. |
| `unlimitedStorage` | The user's uploaded résumé file is kept so it can be attached to applications; with résumé versions and many saved jobs this can exceed the default 10 MB storage limit. |
| `sidePanel` | The extension's main interface (job match, autofill results, suggested answers, tracker) is shown in the side panel next to the application form the user is filling in. |
| `activeTab` | When the user clicks the toolbar icon, the right-click menu item or the keyboard shortcut, the extension may read and fill that one tab's job posting or application form. No other tab is accessed. |
| `scripting` | Injects the job-posting reader on sites the user enabled, and the form filler into the current tab only when the user presses Autofill. Nothing runs on a page without the user enabling that site or pressing a button. |
| `alarms` | Optional scheduled refresh of the job feeds the user follows, and follow-up reminders for applications. Both are off by default. |
| `contextMenus` | Adds "Autofill with Job Copilot" to the right-click menu, so the user can start autofill on the page they are on. |
| `notifications` (optional) | Requested only when the user turns on alerts: follow-up reminders and new strong job matches. |
| Host permissions (all optional) | Nothing is granted at install. Each site is requested only when the user turns it on: the applicant-tracking-system job sites listed in Settings (so job postings are read and the on-page Autofill button appears there), the public job-board APIs for feeds the user adds (Greenhouse, Lever, Ashby, Workable, SmartRecruiters, Recruitee), a single company careers site the user types in, or the user's own AI server (including localhost). The `https://*/*` entry is never requested as a whole; it only lets the user grant one site they type in. |

**Are you using remote code?** No. All code is in the package. (The bundled PDF reader library contains `eval` / `new Function` code paths for fonts; the extension's Content Security Policy blocks them and the library falls back to its normal path.)

## Privacy & Data Use

The data use form asks what the extension handles. Data stays on the device, except where the user chooses to send it (their own AI provider or backend, and a company name to public job-board APIs). Declared conservatively:

| Data Type | Declare? | Notes |
|-----------|----------|-------|
| Personally identifiable info | ✅ Yes | Name, email, phone, address from the résumé: stored locally, typed into application forms on the user's request; sent to an AI provider only if the user sets one up and uses an AI feature. |
| Health info | No | Voluntary self-identification answers (which may include disability status) are stored only if the user saves them, and only typed into forms on request. If unsure, tick it. |
| Financial info | No | |
| Authentication info | No | Passwords are never filled or stored. |
| Personal communications | No | |
| Location | No | Only the city in the user's own résumé, covered by PII. |
| Web history | No | |
| User activity | No | |
| Website content | ✅ Yes | Text of job postings the user analyzes or saves. |

**Certifications** (tick all three)
- [x] I do not sell or transfer user data to third parties, outside of the approved use cases
- [x] I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- [x] I do not use or transfer user data to determine creditworthiness or for lending purposes

## Privacy Policy

**Privacy Policy URL**
https://github.com/me9ded/job-copilot/blob/main/docs/PRIVACY.md

## Distribution

**Visibility**: Unlisted (anyone with the link can install; not shown in search)
**Regions**: All regions

## Developer Info

**Publisher Name**: _(set in the dashboard account)_
**Contact Email**: _(the email shown publicly on the listing; Google sends policy notices here)_
**Support URL**: https://github.com/me9ded/job-copilot/issues
**Homepage URL**: https://github.com/me9ded/job-copilot

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 0.1.0 | 2026-12-02 | First submission: autofill, job matching, tracker and queue, Résumé Studio, job feeds | Draft |

To publish an update, bump `version` in `extension/package.json` (the store rejects an upload whose version isn't higher), run `npm run zip`, and upload the new ZIP under Package.

## Review Notes

### Known Issues / Limitations
- Some custom dropdowns on Greenhouse, Lever and SmartRecruiters forms (phone country, location) are not filled yet.
- iCIMS, Taleo, SuccessFactors and BambooHR have not been tested against live forms.

### Rejection History
_None yet._
