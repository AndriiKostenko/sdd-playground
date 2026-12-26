# sdd-playground

A small book loan API for trying the [`sdd-engineering`](https://github.com/AndriiKostenko/dev-digest-ai-marketplace) plugin:
from a request to a spec, a plan, code and a check of every requirement.

## Start

Needs Node.js 22.18 or later.

```bash
npm ci
npm run typecheck
npm test
npm start
```

| Request | Does |
| :- | :- |
| `POST /loans` with `{"bookId": "…", "memberId": "…"}` | Lends a book for 14 days |
| `GET /loans/:id` | Shows a loan |
| `POST /loans/:id/return` | Returns the book |
| `POST /loans/:id/renew` | Adds 14 days to the due date, at most 2 times, not for a returned or overdue loan |

Loans are kept in memory and are lost on restart.

## Try the plugin

Open Claude Code in this folder and trust it. `.claude/settings.json` names the marketplace and the plugin. If Claude Code
doesn't offer to install it, run:

```bash
claude plugin marketplace add AndriiKostenko/dev-digest-ai-marketplace --scope project
claude plugin install sdd-engineering@dev-digest-ai-marketplace --scope project
```

Then, on a new branch:

1. **Spec:** "Use sdd-engineering:spec-creator for docs/requests/renew-loan.md". Answer its questions, read the spec and
   approve it.
2. **Plan:** "Use sdd-engineering:implementation-planner for the approved spec, and save the plan". Answer its questions.
3. **Build and check:** `/sdd-engineering:run-plan docs/specs/plans/<plan>.plan.md`
4. **Look back:** `/sdd-engineering:workflow-retro`
