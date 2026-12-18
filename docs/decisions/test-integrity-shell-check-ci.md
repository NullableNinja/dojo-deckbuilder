# Decisions: test integrity, the shell check in CI (push lane R1)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| R1-14 | `npm run shell:check` runs in CI as its own job, not yet blocking | The lead (Dec 18): shell:check failed on a lane's branch while CI stayed green, because nothing in CI ran it. It needs a build, Playwright and Chromium and takes about 5 minutes, so it is a job beside verify (as the accessibility job is: playwright@1.66.0 installed for the job only, the site built with vite), not a step in verify's serial path. It is left out of deploy's `needs` until it has three green runs on main, then becomes blocking (the lead's call). tests/build/ci-permissions.test.mjs pins the job, its read-only permissions and that it does not yet gate the deploy. | Claude (push lane R1) | Done |
