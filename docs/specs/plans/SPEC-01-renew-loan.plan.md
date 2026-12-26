## Development Plan: Renew a loan
Spec: `docs/specs/SPEC-01-renew-loan.md` · Branch `main` @ `1340eb8`
**Goal:** Add `POST /loans/:id/renew`, which moves the due date by 14 days, at most 2 times per loan. Every loan in an answer also shows `renewedAt` and `renewalsLeft`.
**Out of scope:** reservations, reminders, fines, login or caller checks, storage that survives a restart, and changes to who can borrow a returned book (all excluded by the spec).

### AC coverage
| AC | Steps | Verify | Tests |
| :- | :- | :- | :- |
| AC-1 | S1 | unit | `test/loans.test.ts` |
| AC-2 | S2 | integration | `test/server.test.ts` |
| AC-3 | S1, S2 | unit, integration | `test/loans.test.ts`, `test/server.test.ts` |
| AC-4 | S1, S2 | unit, integration | `test/loans.test.ts`, `test/server.test.ts` |
| AC-5 | S1 | unit | `test/loans.test.ts` |
| AC-6 | S1, S2 | unit, integration | `test/loans.test.ts`, `test/server.test.ts` |
| AC-7 | S1 | unit | `test/loans.test.ts` |
| AC-8 | S1, S2 | integration | `test/server.test.ts` |
| AC-9 | S1 | unit | `test/loans.test.ts` |
| AC-10 | S2 | integration | `test/server.test.ts` |
| AC-11 | S1, S2 | unit, integration | `test/loans.test.ts`, `test/server.test.ts` |
| AC-12 | S1 | unit | `test/loans.test.ts` |

### Context
- Rules belong in `src/loans.ts`; routes and statuses belong in `src/server.ts` (`CLAUDE.md`). So all renewal checks are in S1, and S2 adds only a route.
- Time must come from `now` (`CLAUDE.md`). `renewalsLeft` depends on the time of the answer (AC-11), so it is calculated for each answer and never stored.
- Today the rules return the stored, mutable object (`src/loans.ts:24-43`), and the server serializes it as is (`src/server.ts:31-34`). Returning a copy with the calculated field from the rules covers every loan answer without a second mapping in the server.
- `CONFLICT` already maps to 409 and `NOT_FOUND` to 404 (`src/server.ts:5`), so no new error code is needed.
- `git log -S renew` finds only the initial commit, so there is no earlier attempt at this feature.

### Steps
**S1 [api] Add the renewal rules and the new loan fields** · Depends on: none
- Files: modify `src/loans.ts` · modify `test/loans.test.ts`
- Covers: AC-1, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8, AC-9, AC-11, AC-12
- Change:
  - Add `MAX_RENEWALS = 2` next to `LOAN_DAYS`. Add `renewedAt: Date[]` and `renewalsLeft: number` to `Loan`. Store loans without `renewalsLeft` (for example, `Omit<Loan, 'renewalsLeft'>`).
  - Split the current `get` into an internal lookup, which returns the stored loan or throws `NOT_FOUND`, and a public `get`, which returns the loan for an answer.
  - Add one internal function that builds the loan for an answer from the stored loan and a time. It copies the loan and its `renewedAt` list and calculates `renewalsLeft`: 0 if returned or overdue at that time, otherwise `MAX_RENEWALS` minus the renewals made. `get`, `borrow`, `giveBack` and `renew` all return its result.
  - `borrow` starts with an empty `renewedAt`.
  - Add and export from `createLoans`: `renew(id: string): Loan`. Read `now()` once and use that value for the overdue check, the renewal time and the answer. Check in this order, before any change: returned, overdue, limit. Each refusal throws `CONFLICT`, with the messages `Loan is already returned` (existing text), `Loan is overdue` and `Renewal limit is reached`. Then set `dueAt` to `addDays(dueAt, LOAN_DAYS)` and append the time to `renewedAt`.
  - Overdue means strictly later than `dueAt`. Use one shared check for `renew` and `renewalsLeft`.
  - Add unit tests with a clock that the test can move:
    - renewal before the due date adds 14 days to the old due date, not to the current time (AC-1)
    - renewal exactly at the due time is accepted (AC-5), and 1 ms later is refused as overdue (AC-4)
    - overdue after 2 renewals is refused as overdue (AC-4)
    - returned is refused, also when its due date has passed (AC-3 and the spec's edge case)
    - a third renewal is refused (AC-6)
    - renewals at two different times are listed oldest first (AC-7)
    - after each of the three refusals, `dueAt` and `renewedAt` are unchanged (AC-9)
    - `renewalsLeft` is 2, 1, 0 as renewals are made, still counts at the exact due time, and is 0 when overdue or returned with renewals unused (AC-11)
    - two renewals at the same time give 2 entries and 28 days (AC-12)
- Acceptance: the new tests and the four existing tests in `test/loans.test.ts` pass, and the type check passes.
- Anchors: `src/loans.ts:1`: add the limit · `src/loans.ts:3-9`: extend the type · `src/loans.ts:24-28`: split `get` · `src/loans.ts:33`: initial fields · `src/loans.ts:38-43`: pattern for `renew` · `src/loans.ts:45`: export `renew` · `src/loans.ts:50-54`: reuse `addDays` · `test/loans.test.ts:21-26`: test pattern for a refusal
- Skills: none
- Verify: `npm run typecheck` and `npm test`, from `.`

**S2 [api] Add the renew route and document it** · Depends on: S1
- Files: modify `src/server.ts` · modify `test/server.test.ts` · modify `README.md`
- Covers: AC-2, AC-3, AC-4, AC-6, AC-8, AC-10, AC-11
- Change:
  - Add `POST /loans/:id/renew`, answering 200 with `loans.renew(id)`. Like the return route, it doesn't read the body.
  - In the integration tests, replace the fixed time with a variable that a test can move. Tests share one app, so each test that moves the time sets it back, and new tests use their own book and the `id` from the created loan.
  - Add integration tests:
    - renewal without a body answers 200 with the new `dueAt`, `renewedAt` and `renewalsLeft` (AC-2, AC-8, AC-11)
    - returned, overdue and limit reached each answer 409 with their own `error` text (AC-3, AC-4, AC-6)
    - overdue after 2 renewals answers 409 as overdue (AC-4)
    - an unknown ID answers 404 with `Loan not found`, not the route's `Not found` (AC-10)
    - `renewedAt` and `renewalsLeft` are in the answers to borrow, read, renew and return; `renewedAt` is `[]` for a new loan and stays visible after the return (AC-8, AC-11)
    - `GET` on an overdue loan shows `renewalsLeft` 0 (AC-11)
  - Add one row for the new request to the README table: adds 14 days to the due date, at most 2 times, not for a returned or overdue loan.
- Acceptance: all tests and the type check pass, and the README table lists the new request.
- Anchors: `src/server.ts:34`: pattern and insert point for the route · `test/server.test.ts:7`: make the time movable · `test/server.test.ts:20-26`: pattern for a flow test · `README.md:21`: add the row after it
- Skills: none
- Verify: `npm run typecheck` and `npm test`, from `.`

### Risks and assumptions
- The type check and tests were not run for this plan, because the planner's Bash is read-only. Run both before S1 to confirm they pass on the unchanged code.
- The work is on `main`, and the spec is not committed yet. The README asks for a new branch, so create one before the build. The spec and this plan should be committed with the change.
- Assumption: the optional requirement R7 (`renewalsLeft`) is included, because the approved spec defines it fully and it adds little code.
- Assumption: the texts `Loan is overdue` and `Renewal limit is reached` are the plan's wording. The spec fixes only their meaning.
- The rules will return copies instead of the stored object. The current callers in `src/` and `test/` don't rely on a shared object, so nothing there should break.
- A double click can use both renewals. The user accepted this (D11 in the spec).

### Recommendations
- None.

### Questions for the user
1. Execution mode? The change is two dependent steps in one small package, so separate runs would add cost without saving time. Options: a) Single agent (Recommended): one run for S1 and S2, then the final verification b) Multi-agent: B1 = S1, then B2 = S2, with an architecture review and up to three rounds of fixes, then the final verification

### Notes for reviewers
- Boundaries: one new public route, and two new fields in every answer that contains a loan. No existing field changes.
- Writes: a renewal changes `dueAt` and `renewedAt` in memory, in one synchronous function, after all checks.
- Inputs: only the loan ID from the path is used, for a lookup in a `Map`. The body is not read.
- Permissions: none. Anyone who can call the API can renew any loan and read its renewal times (D1 and D4 in the spec).
- Secrets and dependencies: none added.
