export const LOAN_DAYS = 14;

export type Loan = {
  id: string;
  bookId: string;
  memberId: string;
  dueAt: Date;
  returnedAt: Date | null;
};

export class LoanError extends Error {
  readonly code: 'NOT_FOUND' | 'CONFLICT';

  constructor(code: 'NOT_FOUND' | 'CONFLICT', message: string) {
    super(message);
    this.code = code;
  }
}

/** The rules for loans. Keeps them in memory. `now` can be replaced in tests. */
export function createLoans(now: () => Date = () => new Date()) {
  const loans = new Map<string, Loan>();

  function get(id: string): Loan {
    const loan = loans.get(id);
    if (!loan) throw new LoanError('NOT_FOUND', 'Loan not found');
    return loan;
  }

  function borrow(bookId: string, memberId: string): Loan {
    const taken = [...loans.values()].some((loan) => loan.bookId === bookId && !loan.returnedAt);
    if (taken) throw new LoanError('CONFLICT', 'Book is already on loan');
    const loan: Loan = { id: String(loans.size + 1), bookId, memberId, dueAt: addDays(now(), LOAN_DAYS), returnedAt: null };
    loans.set(loan.id, loan);
    return loan;
  }

  function giveBack(id: string): Loan {
    const loan = get(id);
    if (loan.returnedAt) throw new LoanError('CONFLICT', 'Loan is already returned');
    loan.returnedAt = now();
    return loan;
  }

  return { get, borrow, giveBack };
}

export type Loans = ReturnType<typeof createLoans>;

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}
