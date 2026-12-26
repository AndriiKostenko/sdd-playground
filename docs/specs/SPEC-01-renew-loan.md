# Spec: Renew a loan
Spec ID: SPEC-01
Status: implemented
Supersedes: none

## Problem and user
Members ask library staff to extend a loan because they haven't finished the book. Today staff return the book and lend it
again by hand. Members also sometimes dispute due dates, so each renewal needs a visible time.

Source: `docs/requests/renew-loan.md` and the user's answers.

## Goals and non-goals
- Goal: extend a loan with one API request, without returning the book.
- Goal: show when each renewal happened.
- Non-goal: reservations, reminders and fines.
- Non-goal: login, or a check of who is calling.
- Non-goal: keeping loans or renewal times after a restart.
- Non-goal: changing who can borrow a returned book. A member can still return a book and borrow it again.

## User stories
- As a member, I want to renew my loan, so that I can finish the book.
- As library staff, I want to see when each renewal happened, so that I can answer a dispute about a due date.

## Requirements
- **R1** [must] A loan can be renewed through the API and is then due 14 days after its current due date. Covered by: AC-1, AC-2
- **R2** [must] A returned loan can't be renewed. Covered by: AC-3
- **R3** [must] An overdue loan can't be renewed. Covered by: AC-4, AC-5
- **R4** [must] One loan can be renewed at most 2 times. Covered by: AC-6, AC-12
- **R5** [must] The time of each renewal is visible in the loan to anyone who can read the loan. Covered by: AC-7, AC-8
- **R6** [must] Anyone who can call the API can renew a loan, as with returning a book. Covered by: AC-2
- **R7** [optional] The answer shows how many renewals are left. Covered by: AC-11

## Acceptance criteria
- **AC-1** WHEN a loan that is not returned, not overdue and renewed fewer than 2 times is renewed, the loan rules shall set its due date to 14 days after its current due date, whatever the time of the renewal. [Verify: unit]
- **AC-2** WHEN `POST /loans/:id/renew` succeeds, the API shall answer 200 with the updated loan, without requiring a body or the caller's identity. [Verify: integration]
- **AC-3** IF a returned loan is renewed, THEN the API shall answer 409 with an `error` text that says the loan is returned. [Verify: unit, integration]
- **AC-4** IF a loan that is not returned is renewed after its due time, THEN the API shall answer 409 with an `error` text that says the loan is overdue, even when the loan was already renewed 2 times. [Verify: unit, integration]
- **AC-5** WHEN a loan that is not returned and renewed fewer than 2 times is renewed at exactly its due time, the loan rules shall accept the renewal. [Verify: unit]
- **AC-6** IF a loan that is not returned, not overdue and already renewed 2 times is renewed, THEN the API shall answer 409 with an `error` text that says the renewal limit is reached. [Verify: unit, integration]
- **AC-7** WHEN a loan is renewed, the loan rules shall add the time of that renewal to the loan's renewal times, oldest first. [Verify: unit]
- **AC-8** The API shall include the list of renewal times, named `renewedAt`, in every answer that contains a loan, with an empty list for a loan that was never renewed. [Verify: integration]
- **AC-9** IF a renewal is refused, THEN the loan rules shall leave the loan's due date and renewal times unchanged. [Verify: unit]
- **AC-10** IF the loan ID is unknown, THEN the API shall answer 404 with the error `Loan not found`. [Verify: integration]
- **AC-11** WHERE renewals left are shown, the API shall include `renewalsLeft` in every answer that contains a loan, equal to 2 minus the renewals made. For a loan that is returned, or overdue at the time of the answer, the value is 0. [Verify: unit, integration]
- **AC-12** WHEN the same renewal request arrives twice and both are accepted, the loan rules shall count 2 renewals and move the due date by 28 days in total. [Verify: unit]

## Edge cases
- Exactly at the due time: AC-5.
- Returned loan whose due date has passed: refused as returned, because AC-4 applies only to a loan that is still out.
- Overdue loan that was already renewed 2 times: refused as overdue (AC-4).
- The same request sent twice, for example by a double click or a retry: each accepted request is one renewal (AC-12).
- Loan returned after a renewal: its renewal times stay visible (AC-8).
- Restart: all loans and renewal times are lost, as today.

## Design review
Analyzed the request, the user's answers, `README.md`, the code and the tests. There are no screens.

- No login or member check exists (`src/server.ts:24-36`). Accepted by the user: D1.
- Loans are only in memory (`src/loans.ts:22`). Accepted by the user: D2.
- The request gives no renewal limit. Answered by the user: D3.
- The request doesn't say where renewal times are shown. Answered by the user: D4.
- "Overdue" is not defined in the code or the request for the exact due time. Answered by the user: D7.
- The request doesn't name the new fields: D8.
- The request doesn't cover renewals left on a returned or overdue loan, two refusal reasons at once, or repeated requests. Answered by the user: D9, D10, D11.

## Non-functional requirements
- Security: no access check, the same as the existing requests. Anyone who can call the API can renew any loan and read its renewal times.
- Size: at most 2 renewal times per loan.
- Dependencies: no new runtime dependency (`CLAUDE.md`).
- Latency, cost, accessibility and logging: no requirement was given.

## Inputs and trust
| Input | Source | Trusted | How it is handled |
| :- | :- | :- | :- |
| Loan ID in the path | Caller | No | Looked up among the known loans. Unknown: 404 (AC-10) |
| Request body | Caller | No | Not used, as with `POST /loans/:id/return` |
| Current time | Server clock (`now`) | Yes | Decides whether a loan is overdue and is stored as the renewal time |

## Decisions
- **D1 Who renews.** Anyone who can call the API, because this matches returning a book today. Answered by the user.
- **D2 Storage.** Renewal times stay in memory with the loan and are lost on restart. Answered by the user.
- **D3 Limit.** 2 renewals per loan, so a loan lasts at most 42 days before it is overdue. Answered by the user.
- **D4 History.** Renewal times are part of the loan, for anyone who can read it. Answered by the user.
- **D5 Request and statuses.** `POST /loans/:id/renew` with 200, 404 and 409, because this follows `POST /loans/:id/return` (`src/server.ts:5`, `src/server.ts:34`).
- **D6 History content.** Only the time of each renewal is kept, because the request asks for nothing more and each renewal adds exactly 14 days.
- **D7 Overdue.** A loan is overdue only after its due time, so a renewal at exactly that time is accepted. Answered by the user.
- **D8 Field names.** `renewedAt` for the renewal times, like `dueAt` and `returnedAt`. Answered by the user. `renewalsLeft` for the renewals left, from the wording of the request. Confirmed by the user when approving the spec.
- **D9 Renewals left.** 0 for a returned or overdue loan, because no renewal is possible. Answered by the user.
- **D10 Two reasons.** A loan that is both overdue and at the limit is refused as overdue, because the member has to return the book. Answered by the user.
- **D11 Repeated requests.** Each accepted request is one renewal, so a double click can use both. Answered by the user.

## Open questions
None.
