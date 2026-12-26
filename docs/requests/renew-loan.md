# Request: renew a loan

From the library's staff.

Members ask us to extend a loan because they haven't finished the book. Today we return the book and lend it again by hand.

We need:

- A member can renew a loan through the API. The loan is then due 14 days after its current due date.
- A returned loan can't be renewed.
- An overdue loan can't be renewed. The member has to return the book.
- There must be a limit on how many times one loan can be renewed.
- We must be able to see when each renewal happened, because members sometimes dispute due dates.

Nice to have: the answer shows how many renewals are left.

Not needed now: reservations, reminders and fines.
