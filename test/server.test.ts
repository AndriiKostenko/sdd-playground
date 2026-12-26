import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { createLoans } from '../src/loans.ts';
import { createApp } from '../src/server.ts';

const START = new Date('2026-01-01T10:00:00Z');
const LATE = new Date('2026-03-01T10:00:00Z');

/** The clock of the app. A test that moves it sets it back. */
let time = START;
const app = createApp(createLoans(() => time));
let url = '';
before(async () => {
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
});
after(() => app.close());

async function call(method: string, path: string, body?: string) {
  const response = await fetch(url + path, { method, body: body ?? null });
  return { status: response.status, body: await response.json() };
}

test('borrow, read and return a book', async () => {
  const created = await call('POST', '/loans', JSON.stringify({ bookId: 'book-1', memberId: 'member-1' }));
  assert.equal(created.status, 201);
  assert.deepEqual(await call('GET', '/loans/1'), { status: 200, body: created.body });
  assert.equal((await call('POST', '/loans/1/return')).status, 200);
  assert.deepEqual(await call('POST', '/loans/1/return'), { status: 409, body: { error: 'Loan is already returned' } });
});

async function borrow(bookId: string) {
  const created = await call('POST', '/loans', JSON.stringify({ bookId, memberId: 'member-1' }));
  return created.body as { id: string; renewedAt: string[]; renewalsLeft: number };
}

test('renew a loan, and see the renewal in every answer', async () => {
  const created = await borrow('book-renew');
  assert.deepEqual([created.renewedAt, created.renewalsLeft], [[], 2]);

  const renewed = await call('POST', `/loans/${created.id}/renew`);
  const expected = {
    ...created,
    dueAt: '2026-01-29T10:00:00.000Z',
    renewedAt: ['2026-01-01T10:00:00.000Z'],
    renewalsLeft: 1,
  };
  assert.deepEqual(renewed, { status: 200, body: expected });
  assert.deepEqual(await call('GET', `/loans/${created.id}`), { status: 200, body: expected });

  const returned = await call('POST', `/loans/${created.id}/return`);
  assert.deepEqual(returned, {
    status: 200,
    body: { ...expected, returnedAt: '2026-01-01T10:00:00.000Z', renewalsLeft: 0 },
  });
  assert.deepEqual(await call('POST', `/loans/${created.id}/renew`), {
    status: 409,
    body: { error: 'Loan is already returned' },
  });
});

test('a renewal over the limit is refused', async () => {
  const { id } = await borrow('book-limit');
  await call('POST', `/loans/${id}/renew`);
  await call('POST', `/loans/${id}/renew`);
  assert.deepEqual(await call('POST', `/loans/${id}/renew`), {
    status: 409,
    body: { error: 'Renewal limit is reached' },
  });
});

test('an overdue loan is refused, also at the limit, and has no renewals left', async () => {
  const unused = await borrow('book-overdue');
  const used = await borrow('book-overdue-limit');
  await call('POST', `/loans/${used.id}/renew`);
  await call('POST', `/loans/${used.id}/renew`);
  time = LATE;
  try {
    const refused = { status: 409, body: { error: 'Loan is overdue' } };
    assert.deepEqual(await call('POST', `/loans/${unused.id}/renew`), refused);
    assert.deepEqual(await call('POST', `/loans/${used.id}/renew`), refused);
    assert.equal(((await call('GET', `/loans/${unused.id}`)).body as { renewalsLeft: number }).renewalsLeft, 0);
  } finally {
    time = START;
  }
});

test('renewing an unknown loan is refused', async () => {
  assert.deepEqual(await call('POST', '/loans/999/renew'), { status: 404, body: { error: 'Loan not found' } });
});

test('bad requests and unknown paths', async () => {
  assert.equal((await call('POST', '/loans', '{')).status, 400);
  assert.equal((await call('POST', '/loans', '{"bookId":"book-2"}')).status, 400);
  assert.equal((await call('POST', '/loans', JSON.stringify({ bookId: 'x'.repeat(20_000), memberId: 'm' }))).status, 400);
  assert.equal((await call('GET', '/loans/9')).status, 404);
  assert.equal((await call('GET', '/books')).status, 404);
});
