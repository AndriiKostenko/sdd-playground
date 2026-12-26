import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { createLoans } from '../src/loans.ts';
import { createApp } from '../src/server.ts';

const app = createApp(createLoans(() => new Date('2026-01-01T10:00:00Z')));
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

test('bad requests and unknown paths', async () => {
  assert.equal((await call('POST', '/loans', '{')).status, 400);
  assert.equal((await call('POST', '/loans', '{"bookId":"book-2"}')).status, 400);
  assert.equal((await call('POST', '/loans', JSON.stringify({ bookId: 'x'.repeat(20_000), memberId: 'm' }))).status, 400);
  assert.equal((await call('GET', '/loans/9')).status, 404);
  assert.equal((await call('GET', '/books')).status, 404);
});
