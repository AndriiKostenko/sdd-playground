import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { LoanError, type Loans } from './loans.ts';

const MAX_BODY_BYTES = 10_000;
const STATUS = { NOT_FOUND: 404, CONFLICT: 409 } as const;

class BadRequest extends Error {}

export function createApp(loans: Loans) {
  return createServer(async (request, response) => {
    try {
      await route(loans, request, response);
    } catch (error) {
      if (error instanceof LoanError) send(response, STATUS[error.code], { error: error.message });
      else if (error instanceof BadRequest) send(response, 400, { error: error.message });
      else {
        console.error(error);
        send(response, 500, { error: 'Internal error' });
      }
    }
  });
}

async function route(loans: Loans, request: IncomingMessage, response: ServerResponse) {
  const [path = ''] = (request.url ?? '').split('?');
  const [, resource, id, action, ...rest] = path.split('/');
  const known = resource === 'loans' && rest.length === 0;

  if (known && request.method === 'POST' && id === undefined) {
    const { bookId, memberId } = await readLoanRequest(request);
    return send(response, 201, loans.borrow(bookId, memberId));
  }
  if (known && request.method === 'GET' && id && action === undefined) return send(response, 200, loans.get(id));
  if (known && request.method === 'POST' && id && action === 'return') return send(response, 200, loans.giveBack(id));
  if (known && request.method === 'POST' && id && action === 'renew') return send(response, 200, loans.renew(id));
  send(response, 404, { error: 'Not found' });
}

async function readLoanRequest(request: IncomingMessage): Promise<{ bookId: string; memberId: string }> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new BadRequest('Body is too large');
    chunks.push(chunk);
  }
  let body: unknown;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new BadRequest('Body must be JSON');
  }
  const { bookId, memberId } = (body ?? {}) as Record<string, unknown>;
  if (typeof bookId !== 'string' || !bookId || typeof memberId !== 'string' || !memberId) {
    throw new BadRequest('bookId and memberId are required');
  }
  return { bookId, memberId };
}

function send(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
}
