# Permissions

Formfolio requests the smallest set of permissions that makes each feature work. Site access is **never** granted at install: every host permission is optional and requested only when you turn on a feature that needs it, and can be revoked in **Settings → Privacy** or `chrome://extensions`.

## Required permissions

| Permission | Why | What it does *not* allow |
|---|---|---|
| `storage` | Saves your profile, jobs, applications, résumés and settings in `chrome.storage.local`; per-tab detection results in `chrome.storage.session`. | — |
| `unlimitedStorage` | Your uploaded résumé file (kept for autofill), résumé text, many saved jobs and cached scores can exceed the default 10 MB quota. | — |
| `sidePanel` | Shows the main UI beside the page. | — |
| `activeTab` | When you open the toolbar popup, use the right-click menu or the keyboard shortcut, the extension may access **that one tab** until it navigates away (for **Autofill**). | Reading any other tab, or the same tab after it navigates, without another click. |
| `scripting` | Injects the job extractor into (a) sites you enabled, via a dynamically registered content script, and (b) the active tab after an `activeTab` gesture. Injects the form filler (`form-filler.js`) only for an autofill you started: when you press Autofill or Continue, use the right-click menu or the shortcut, or (if you turned on **Start automatically**, off by default) when an application form opens on a site you enabled while the side panel is open. It is never registered to run on its own. **Review & submit → Submit this application** uses it to press the form's Submit button once, on your click. If **Apply** opens another page, the filler is injected again there to continue (which needs that site enabled, or another toolbar click). | Injecting anywhere without host permission or a gesture. |
| `alarms` | Periodic job-feed refresh and hourly follow-up checks, both off by default. | — |
| `contextMenus` | Adds "Autofill with Formfolio" to the right-click menu, which gives access to that one page and starts Autofill. | — |

Not requested: `tabs`, `history`, `webNavigation`, `webRequest`, `cookies`, `<all_urls>` host access, or any static content script. The extension never sees your browsing history. It only uses tab IDs and the URL of a tab it has access to.

## Optional permissions

| Permission | Requested when | Used for |
|---|---|---|
| `notifications` | You press **Allow notifications** in Settings → Alerts. | Follow-up reminders and strong-new-match alerts. |

## Optional host permissions

Each one is requested individually, from a button you press, with Chrome's permission prompt.

| Origin pattern | Requested when | Used for |
|---|---|---|
| `https://boards.greenhouse.io/*`, `https://job-boards.greenhouse.io/*` | Settings → Job sites → Greenhouse → Enable | Automatic detection on Greenhouse job pages |
| `https://jobs.lever.co/*` | … → Lever → Enable | Lever job pages |
| `https://jobs.ashbyhq.com/*` | … → Ashby → Enable | Ashby job pages |
| `https://apply.workable.com/*` | … → Workable → Enable | Workable job pages |
| `https://jobs.smartrecruiters.com/*` | … → SmartRecruiters → Enable | SmartRecruiters job pages |
| `https://*.myworkdayjobs.com/*` | … → Workday → Enable | Workday job pages |
| `https://*.icims.com/*` | … → iCIMS → Enable | iCIMS job pages and application forms |
| `https://*.taleo.net/*` | … → Taleo → Enable | Taleo job pages and application forms |
| `https://*.successfactors.com/*`, `https://*.successfactors.eu/*` | … → SuccessFactors → Enable | SuccessFactors job pages and application forms |
| `https://jobs.jobvite.com/*` | … → Jobvite → Enable | Jobvite job pages and application forms |
| `https://*.bamboohr.com/*` | … → BambooHR → Enable | BambooHR job pages and application forms |
| `https://*.recruitee.com/*` | … → Recruitee → Enable, or adding a Recruitee board in Job feeds | Recruitee job pages, application forms and the public Careers Site API (`<company>.recruitee.com/api/offers/`) |
| `https://*.teamtailor.com/*` | … → Teamtailor → Enable | Teamtailor job pages and application forms |
| `https://api.smartrecruiters.com/*` | Adding a SmartRecruiters board in Job feeds | The public Posting API (list, then up to 40 postings' details per refresh) |
| `https://apply.workable.com/*` (feeds) | Adding a Workable board in Job feeds | Workable's public jobs endpoint for an account |
| All of the above at once | Side panel Home, Settings or Settings → Job sites → **Enable all supported sites** | One Chrome prompt for every supported site, so the on-page Autofill button works there without the toolbar icon |
| `https://boards-api.greenhouse.io/*` | Job Matches → add a Greenhouse board | Public Greenhouse Job Board API |
| `https://api.lever.co/*` | Job Matches → add a Lever board | Public Lever Postings API |
| `https://api.ashbyhq.com/*` | Job Matches → add an Ashby board | Public Ashby Job Posting API |
| `https://<host>/*` (one host at a time; declared as `https://*/*` so any single host *can* be requested) | Settings → Job sites → add a company careers site, or an AI provider / backend on an https host | That one careers site, or that one backend |
| `http://localhost/*`, `http://127.0.0.1/*` | Settings → AI → Grant access, for a local Ollama / OpenAI-compatible server / backend | Calling your local model server |

The `https://*/*` entry is **optional**: it lets Chrome prompt for a specific host you type in. Formfolio always requests the single origin (e.g. `https://careers.example.com/*`), never the wildcard itself. Restricted job boards (LinkedIn, Indeed, Glassdoor, ZipRecruiter) are rejected when added as custom sites.

## Content Security Policy

```
script-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'
```

No remote code, no `eval` or `new Function`, and no inline scripts. `npm run zip` runs [`scripts/verify-package.mjs`](../extension/scripts/verify-package.mjs) on the built package and the ZIP, and fails on code built from strings (`eval`, `new Function`, an aliased `Function` constructor, string timers), code loaded from another site, any permission outside this page, install-time site access, content scripts, web-accessible resources, a relaxed policy, source maps or key files. The one match it notes rather than fails is zod's optional validator compiler, which is switched off: `src/lib/zod.ts` sets zod to `jitless`, so it never probes for or builds code from strings (an end-to-end test checks that no extension page triggers a policy violation). Job descriptions are sanitized with DOMPurify (allowlist, no scripts, handlers, iframes, forms or styles) before they are displayed, and links are forced to `rel="noopener noreferrer"`.

## Toolbar popup

The toolbar icon opens a popup. Opening it is the `activeTab` gesture for the current page, so the side panel can analyze or autofill that page afterwards. Its buttons open the side panel (`sidePanel.open`, called inside the click). The permission set is unchanged by the popup.

## Keyboard shortcut

`Alt+Shift+J` (changeable at `chrome://extensions/shortcuts`) opens the side panel and autofills the current tab. It counts as an `activeTab` gesture.
