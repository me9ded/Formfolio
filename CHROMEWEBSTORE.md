# Chrome Web Store Listing — Formfolio

> Last Updated: 2026-12-02

Everything to paste into the [Chrome Developer Dashboard](https://chrome.google.com/webstore/devconsole). Upload `extension/dist/formfolio-<version>-chrome.zip`, built with `cd extension && npm run zip`. That command also runs `scripts/verify-package.mjs` on the build and the ZIP; don't upload a ZIP it failed.

Formfolio was called Job Copilot during development. The name was changed before the first submission because other job-application extensions already use "JobCopilot" / "Job Copilot", and "Copilot" is a Microsoft brand. The GitHub repository keeps its old name.

## Store Listing

**Extension Name**
Formfolio

**Short Description** (manifest `description`, 124 of 132 characters)
Fill job applications from your résumé, see how well you match each job and track your applications. Stored in your browser.

**Detailed Description**

```
Formfolio fills in job applications from your own résumé, shows how well each job matches your experience, and keeps track of everything you apply to. There is no account and no tracking: your profile, résumé and applications are stored in your browser.

AUTOFILL APPLICATIONS
Open an application form and press Autofill. Formfolio types your name, contact details, links, work history and education into the matching fields, picks options in dropdowns, radio buttons and pickers, attaches your résumé file, and moves through multi-step forms by pressing Next for you. Every value is checked after filling; anything it couldn't fill is listed with the reason and outlined in red on the page. With Start automatically turned on (off by default), filling begins as soon as an application form opens on a job site you turned on.

ANSWERS YOU CONTROL
Written questions ("Why do you want to work here?") get a suggested answer built from your own résumé lines, shown in the side panel for you to edit before it goes into the page. Screening questions such as work authorization, sponsorship, salary and voluntary demographic questions are answered only with answers you saved yourself; nothing is guessed. It never signs for you, never fills passwords, ID numbers or payment details, and stops at CAPTCHAs and sign-in pages.

YOU DECIDE WHEN TO SUBMIT
Formfolio never submits on its own. Press Submit on the page yourself, or open Review & submit in the side panel to see what is about to be sent, then press Submit this application to submit that one application. An application is marked Applied when you confirm you sent it, or when the page confirms a submission made with Review & submit.

JOB MATCHING
Open a job posting and press Analyze to see a match score, the skills you already have and the gaps, compared with your résumé.

TRACKER AND QUEUE
Save jobs and follow each application from Saved to Applied, Interviewing and Offer, with dates, notes, contacts and follow-up reminders. Mark jobs Ready to apply and start a queue: each one opens and is filled in turn, and you submit or skip each one yourself.

RÉSUMÉ STUDIO
Import your résumé (PDF, DOCX or text), check what was found, and create versions tailored to a job. Tailoring only selects, reorders and trims what is already in your résumé; it never adds experience or skills.

WHERE IT WORKS
Company career sites and common applicant tracking systems such as Greenhouse, Lever and Workday. Full list: https://github.com/me9ded/job-copilot#supported-job-sites
On job sites you turn on, a small Formfolio button appears on job postings and application forms; you can hide it in Settings. Not every form can be filled completely: anything left is listed for you. Formfolio stays off job boards whose terms forbid add-ons from reading their pages.

HOW TO USE
1. Click the toolbar icon, press Upload résumé, and check what was found.
2. Open a job's application form, click the toolbar icon and press Autofill this application.
3. Answer anything it lists for you, check the page, and submit.

PRIVACY
No account, no analytics, no tracking, and the developer receives none of your data. Your profile, résumé, jobs and applications are stored in your browser. Formfolio reads a page only on job sites you turn on, or when you use its toolbar icon, right-click menu or keyboard shortcut on that page. When you autofill a form, your details go into that job site's form, as if you had typed them. Optional AI features are off by default and use only the provider you set up: a model on your own computer, or a hosted model reached through your own server.
Privacy policy: https://github.com/me9ded/job-copilot/blob/main/docs/PRIVACY.md

Source code and support: https://github.com/me9ded/job-copilot
```

Brand names in the description: Greenhouse, Lever, Workday (3). Keep it at five or fewer: the store treats longer lists of sites or brands as keyword spam, which is why the full list is a link.

**Category**
Productivity → Workflow & Planning

**Single Purpose**
Helps you apply for jobs: fills in job application forms from your own résumé, shows how well a job matches your résumé, and keeps track of your applications.

**Primary Language**
English

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon | 128×128 PNG (96×96 artwork, transparent padding) | ✅ Ready | `store-assets/store-icon-128.png` |
| Screenshot 1 | 1280×800 | ✅ Ready | `store-assets/1-autofill.png` |
| Screenshot 2 | 1280×800 | ✅ Ready | `store-assets/2-job-match.png` |
| Screenshot 3 | 1280×800 | ✅ Ready | `store-assets/3-tracker.png` |
| Screenshot 4 | 1280×800 | ✅ Ready | `store-assets/4-profile.png` |
| Small Promo Tile | 440×280 | ✅ Ready (optional) | `store-assets/promo-small-440x280.png` |

### Screenshot Notes
All screenshots show the real extension with a fictional applicant (Jordan Avery), a fictional school and fictional employers, on local test pages.
1. Autofill on an application form: filled fields outlined in green, a suggested answer in the side panel.
2. Job match: score, skills found, gaps.
3. Applications table with statuses and match scores.
4. Résumé Studio profile.

## Permissions Justification

Paste each into the matching field on the Privacy practices tab.

| Permission | Justification |
|------------|---------------|
| `storage` | Saves the user's profile, résumé, saved jobs, applications and settings on their own device, and remembers per-tab state (the job analyzed in a tab, the last autofill report, the application queue) while the browser is open. |
| `unlimitedStorage` | The user's uploaded résumé file is kept so it can be attached to applications; with résumé versions and many saved jobs this can exceed the default 10 MB storage limit. |
| `sidePanel` | The extension's main interface (job match, autofill results, suggested answers, tracker) is shown in the side panel next to the application form the user is filling in. |
| `activeTab` | When the user clicks the toolbar icon, the right-click menu item or the keyboard shortcut, the extension may read and fill that one tab's job posting or application form. No other tab is accessed. |
| `scripting` | Injects the job-posting reader on job sites the user turned on (or the current tab after the user clicks the toolbar icon), and the form filler into the current tab when the user starts autofill: the Autofill button, the right-click menu, the shortcut, or, only if the user turned on "Start automatically", an application form opening on a site they turned on. On the user's click, "Submit this application" presses the form's Submit button once. Nothing runs on a page the user hasn't turned on or acted on. |
| `alarms` | Optional scheduled refresh of the job feeds the user follows, and follow-up reminders for applications. Both are off by default. |
| `contextMenus` | Adds "Autofill with Formfolio" to the right-click menu, so the user can start autofill on the page they are on. |
| `notifications` (optional) | Requested only when the user turns on alerts: follow-up reminders and new strong job matches. |
| Host permissions (all optional) | Nothing is granted at install. Each site is requested only when the user turns it on: the applicant-tracking-system job sites listed in Settings (so job postings are read and the on-page Autofill button appears there), the public job-board APIs for feeds the user adds, a single company careers site the user types in, or the user's own AI server or backend (including localhost). The `https://*/*` entry is never requested as a whole; it only lets the user grant one site they type in. |

**Are you using remote code?** No, I am not using remote code. All code is in the package; nothing is loaded from elsewhere and nothing is built from strings (see Review Notes).

## Privacy & Data Use

The data use form asks what the extension *handles*, including data that never leaves the device. Nothing is sent to the developer. Data leaves the device only to the job site whose form the user fills, the job-board APIs of feeds the user adds (a company identifier only), and the AI provider or backend the user sets up. Declared conservatively:

| Data Type | Declare? | Notes |
|-----------|----------|-------|
| Personally identifiable information | ✅ Yes | Name, email, phone, address, links, work and education history from the user's résumé: stored locally, typed into application forms when the user autofills; sent to an AI provider only if the user sets one up and uses an AI feature. |
| Health information | ✅ Yes | Voluntary self-identification answers (which may include disability status) are stored only if the user saves them, and only typed into those questions on application forms. |
| Financial and payment information | No | Payment fields are never filled. A salary expectation the user saves is a preference, not a financial record. |
| Authentication information | ✅ Yes | Only the access token of the user's own backend, if they set one up: stored locally, sent only to that backend, never exported. Passwords are never filled or stored. |
| Personal communications | No | |
| Location | ✅ Yes | The city or address in the user's own profile, used to fill location fields and to match job locations. No device location, IP address or GPS. |
| Web history | ✅ Yes | The addresses of job pages the user saves, analyzes or applies to, and a local autofill log (time, site, job title). Stored only on the device. General browsing history is never read. |
| User activity | No | |
| Website content | ✅ Yes | Text of job postings the user analyzes or saves, and the questions on application forms the user fills. |

**Certifications** (tick all three)
- [x] I do not sell or transfer user data to third parties, outside of the approved use cases
- [x] I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- [x] I do not use or transfer user data to determine creditworthiness or for lending purposes

## Privacy Policy

**Privacy Policy URL**
https://github.com/me9ded/job-copilot/blob/main/docs/PRIVACY.md

The URL works once this branch is merged into `main`.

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
| 0.1.0 | 2026-12-02 | First submission as Formfolio: autofill, job matching, tracker and queue, Résumé Studio, job feeds | Draft |

To publish an update, bump `version` in `extension/package.json` (the store rejects an upload whose version isn't higher), run `npm run zip`, and upload the new ZIP under Package.

## Review Notes

### How a reviewer can test it
No account or sign-in is needed.
1. Click the toolbar icon and press **Upload résumé**; choose any PDF or Word résumé. Check what was found and press **Save to profile**.
2. Open a public job posting on an applicant tracking system, for example any job on `job-boards.greenhouse.io`. Click the toolbar icon and press **Analyze job** to see the match.
3. Open that job's application form, click the toolbar icon and press **Autofill this application**. Fields are filled and outlined in green; nothing is submitted.
4. Settings → Privacy lists every permission and site access granted, with Revoke buttons.

### Code
- Everything runs from the package. The extension pages' Content Security Policy is `script-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'`.
- No `eval` or `new Function`. The bundle includes the zod validation library, whose optional validator compiler uses the `Function` constructor; the extension switches it off (`z.config({ jitless: true })` in `src/lib/zod.ts`), so zod neither tries it nor probes for it. An end-to-end test checks that no extension page triggers a policy violation, and `scripts/verify-package.mjs` checks every build.
- Page text is sanitized before display. The on-page button lives in a closed shadow root and acts only on real clicks.

### Known Issues / Limitations
- Some custom dropdowns on Greenhouse, Lever and SmartRecruiters forms (phone country, location) are not filled yet; they are listed for the user.
- iCIMS, Taleo, SuccessFactors and BambooHR forms use the general form rules and have not been tested against live forms.

### Rejection History
_None yet._
