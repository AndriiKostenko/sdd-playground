# sdd-playground

A small API for book loans. Node.js runs the TypeScript files directly, so there is no build step.

- `src/loans.ts`: the rules, without HTTP. Errors are `LoanError` with a code.
- `src/server.ts`: routes, input checks, and the status for each error code.
- `test/`: `node:test`. Test rules in `loans.test.ts` and routes in `server.test.ts`.

Checks: `npm run typecheck` and `npm test`.

- Don't add runtime dependencies.
- Take the time from `now`, so that tests can set it.
- Imports need the `.ts` extension.
