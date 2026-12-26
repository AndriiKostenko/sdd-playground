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
