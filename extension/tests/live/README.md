# Live smoke tests

Runs Autofill on real, public application forms in a visible Chromium window and records what happened. It is run by hand, never in CI, and is not part of `npm run e2e`.

```bash
cp tests/live/urls.example.json tests/live/urls.json   # git-ignored: edit the targets
npm run live                                           # builds dist-live/ and runs
```

Each target is either a fixed `url`, or a public job `board` (`greenhouse`, `lever`, `ashby`, `workable`, `smartrecruiters` or `workday`, with the company's `token`). Boards open their first current posting, so the list doesn't go stale. For Workday the token is `tenant.wdN/Site`, for example `workday.wd5/Workday`.

Results go to `test-results/live/<site>.json` (summary plus the full fill report) and `<site>.png` (full-page screenshot).

## Nothing can be submitted

- **Every non-GET request is aborted** unless it matches the read-only allowlist in `live.spec.ts` (`READ_ONLY`). That blocks form posts, autosave calls (Ashby's `ApiSetFormValue`), résumé uploads and "apply" APIs. Blocked requests are listed in each site's summary.
- **No résumé is attached** (`attach: 'none'`). Attaching is covered by the fixture tests, and some forms break when their upload is blocked.
- **It never signs in** and never presses Submit. The applicant is fictional (Jordan Avery, `@example.com`).
- Add to `READ_ONLY` only after reading the request in a run's blocked list and checking it can't create or change anything.

## Be gentle

These are real sites. Run a few targets at a time and not repeatedly: Workday (Cloudflare) and SmartRecruiters (DataDome) start showing bot checks after several automated visits in a row. Job Copilot then correctly stops with "captcha", but you learn nothing about the form.
