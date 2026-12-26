export const LOAN_DAYS = 14;
export const MAX_RENEWALS = 2;

export type Loan = {
  id: string;
  bookId: string;
  memberId: string;
  dueAt: Date;
  returnedAt: Date | null;
  renewedAt: Date[];
  renewalsLeft: number;
};

/** A loan as it is kept. `renewalsLeft` depends on the time, so it is calculated for each answer. */
type StoredLoan = Omit<Loan, 'renewalsLeft'>;

export class LoanError extends Error {
  readonly code: 'NOT_FOUND' | 'CONFLICT';

  constructor(code: 'NOT_FOUND' | 'CONFLICT', message: string) {
    super(message);
    this.code = code;
  }
}

/** The rules for loans. Keeps them in memory. `now` can be replaced in tests. */
export function createLoans(now: () => Date = () => new Date()) {
  const loans = new Map<string, StoredLoan>();

  function find(id: string): StoredLoan {
    const loan = loans.get(id);
    if (!loan) throw new LoanError('NOT_FOUND', 'Loan not found');
    return loan;
  }

  function get(id: string): Loan {
    return answer(find(id), now());
  }

  function borrow(bookId: string, memberId: string): Loan {
    const taken = [...loans.values()].some((loan) => loan.bookId === bookId && !loan.returnedAt);
    if (taken) throw new LoanError('CONFLICT', 'Book is already on loan');
    const time = now();
    const loan: StoredLoan = {
      id: String(loans.size + 1),
      bookId,
      memberId,
      dueAt: addDays(time, LOAN_DAYS),
      returnedAt: null,
      renewedAt: [],
    };
    loans.set(loan.id, loan);
    return answer(loan, time);
  }

  function giveBack(id: string): Loan {
    const loan = find(id);
    if (loan.returnedAt) throw new LoanError('CONFLICT', 'Loan is already returned');
    const time = now();
    loan.returnedAt = time;
    return answer(loan, time);
  }

  function renew(id: string): Loan {
    const loan = find(id);
    const time = now();
    if (loan.returnedAt) throw new LoanError('CONFLICT', 'Loan is already returned');
    if (isOverdue(loan, time)) throw new LoanError('CONFLICT', 'Loan is overdue');
    if (loan.renewedAt.length >= MAX_RENEWALS) throw new LoanError('CONFLICT', 'Renewal limit is reached');
    loan.dueAt = addDays(loan.dueAt, LOAN_DAYS);
    loan.renewedAt.push(time);
    return answer(loan, time);
  }

  return { get, borrow, giveBack, renew };
}

export type Loans = ReturnType<typeof createLoans>;

/** A copy of the loan as it is at `time`. */
function answer(loan: StoredLoan, time: Date): Loan {
  const closed = loan.returnedAt !== null || isOverdue(loan, time);
  return { ...loan, renewedAt: [...loan.renewedAt], renewalsLeft: closed ? 0 : MAX_RENEWALS - loan.renewedAt.length };
}

function isOverdue(loan: StoredLoan, time: Date): boolean {
  return time.getTime() > loan.dueAt.getTime();
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}
