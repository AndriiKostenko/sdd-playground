import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLoans } from '../src/loans.ts';

const START = new Date('2026-01-01T10:00:00Z');

test('a loan is due in 14 days', () => {
  const loan = createLoans(() => START).borrow('book-1', 'member-1');
  assert.equal(loan.dueAt.toISOString(), '2026-01-15T10:00:00.000Z');
  assert.equal(loan.returnedAt, null);
});

test('a book on loan is refused until it is returned', () => {
  const loans = createLoans(() => START);
  const loan = loans.borrow('book-1', 'member-1');
  assert.throws(() => loans.borrow('book-1', 'member-2'), { code: 'CONFLICT', message: 'Book is already on loan' });
  loans.giveBack(loan.id);
  assert.equal(loans.borrow('book-1', 'member-2').memberId, 'member-2');
});

test('a loan is returned once', () => {
  const loans = createLoans(() => START);
  const { id } = loans.borrow('book-1', 'member-1');
  assert.deepEqual(loans.giveBack(id).returnedAt, START);
  assert.throws(() => loans.giveBack(id), { code: 'CONFLICT', message: 'Loan is already returned' });
});

test('an unknown loan is refused', () => {
  assert.throws(() => createLoans().get('9'), { code: 'NOT_FOUND', message: 'Loan not found' });
});

/** One loan, borrowed at START, with a clock that the test can move. */
function borrowed() {
  const clock = { time: START };
  const loans = createLoans(() => clock.time);
  const { id } = loans.borrow('book-1', 'member-1');
  return { clock, loans, id };
}

test('a renewal adds 14 days to the due date, not to the time of the renewal', () => {
  const { clock, loans, id } = borrowed();
  clock.time = new Date('2026-01-05T12:00:00Z');
  assert.equal(loans.renew(id).dueAt.toISOString(), '2026-01-29T10:00:00.000Z');
});

test('a loan is renewed at its due time, but not after it', () => {
  const onTime = borrowed();
  onTime.clock.time = new Date('2026-01-15T10:00:00.000Z');
  assert.equal(onTime.loans.renew(onTime.id).dueAt.toISOString(), '2026-01-29T10:00:00.000Z');

  const late = borrowed();
  late.clock.time = new Date('2026-01-15T10:00:00.001Z');
  assert.throws(() => late.loans.renew(late.id), { code: 'CONFLICT', message: 'Loan is overdue' });
});

test('an overdue loan at the limit is refused as overdue', () => {
  const { clock, loans, id } = borrowed();
  loans.renew(id);
  loans.renew(id);
  clock.time = new Date('2026-03-01T10:00:00Z');
  assert.throws(() => loans.renew(id), { code: 'CONFLICT', message: 'Loan is overdue' });
});

test('a returned loan is not renewed, also after its due date', () => {
  const { clock, loans, id } = borrowed();
  loans.giveBack(id);
  assert.throws(() => loans.renew(id), { code: 'CONFLICT', message: 'Loan is already returned' });
  clock.time = new Date('2026-03-01T10:00:00Z');
  assert.throws(() => loans.renew(id), { code: 'CONFLICT', message: 'Loan is already returned' });
});

test('a loan is renewed at most 2 times', () => {
  const { loans, id } = borrowed();
  loans.renew(id);
  loans.renew(id);
  assert.throws(() => loans.renew(id), { code: 'CONFLICT', message: 'Renewal limit is reached' });
});

test('renewal times are listed oldest first', () => {
  const { clock, loans, id } = borrowed();
  const first = new Date('2026-01-02T10:00:00Z');
  const second = new Date('2026-01-03T10:00:00Z');
  clock.time = first;
  loans.renew(id);
  clock.time = second;
  loans.renew(id);
  assert.deepEqual(loans.get(id).renewedAt, [first, second]);
});

test('a refused renewal changes nothing', () => {
  const returned = borrowed();
  returned.loans.giveBack(returned.id);

  const overdue = borrowed();
  overdue.clock.time = new Date('2026-03-01T10:00:00Z');

  const limit = borrowed();
  limit.loans.renew(limit.id);
  limit.loans.renew(limit.id);

  for (const { loans, id } of [returned, overdue, limit]) {
    const { dueAt, renewedAt } = loans.get(id);
    assert.throws(() => loans.renew(id), { code: 'CONFLICT' });
    assert.deepEqual(loans.get(id).dueAt, dueAt);
    assert.deepEqual(loans.get(id).renewedAt, renewedAt);
  }
});

test('renewals left count down, and are 0 for an overdue or returned loan', () => {
  const { clock, loans, id } = borrowed();
  assert.equal(loans.get(id).renewalsLeft, 2);
  assert.equal(loans.renew(id).renewalsLeft, 1);
  assert.equal(loans.renew(id).renewalsLeft, 0);

  const unused = borrowed();
  unused.clock.time = new Date('2026-01-15T10:00:00.000Z');
  assert.equal(unused.loans.get(unused.id).renewalsLeft, 2);
  unused.clock.time = new Date('2026-01-15T10:00:00.001Z');
  assert.equal(unused.loans.get(unused.id).renewalsLeft, 0);

  clock.time = START;
  const other = loans.borrow('book-2', 'member-1');
  assert.equal(loans.giveBack(other.id).renewalsLeft, 0);
  assert.equal(loans.get(other.id).renewalsLeft, 0);
});

test('two renewals at the same time both count', () => {
  const { loans, id } = borrowed();
  loans.renew(id);
  const loan = loans.renew(id);
  assert.equal(loan.renewedAt.length, 2);
  assert.equal(loan.dueAt.toISOString(), '2026-02-12T10:00:00.000Z');
});
