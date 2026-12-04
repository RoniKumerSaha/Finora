/**
 * The DATE STAMP — one vocabulary, two screens.
 *
 * A cost on an event has a date, and that date is the most urgent
 * thing about it: overdue is red, soon is amber, done is green. The
 * detail sheet prints that date in a boxed stamp (the day over the
 * month), and the LIST CARD prints it as a plain date on the right
 * of the row.
 *
 * When the card's overdue date went red but stayed a bare date, the
 * two screens disagreed about how loud a fact was — the sheet shouted
 * "11 DAYS OVERDUE" in a red box while the card whispered "Nov 23"
 * in red type. A user reading the list could not tell an overdue
 * cost from a merely dated one at a glance.
 *
 * So the card now carries the SAME stamp, in a compact form, and the
 * judgement — which is the part that matters — is made in ONE place
 * so the two screens can never disagree about it.
 *
 * The stamp's PARTS are computed here; the sheet's version is
 * editable (it is a field — tapping it opens a date picker), and the
 * card's version is not (the card is a summary; changing a date
 * belongs on the sheet).
 */

/** How urgent a cost's date is. The tone decides the stamp's colour. */
export type EventStampTone = 'none' | 'plain' | 'soon' | 'past' | 'done' | 'aside';

/** The three facts a date stamp carries. */
export interface EventStampParts {
  /** The day of the month, zero-padded — "23". */
  day: string;
  /** The three-letter month — "NOV". Empty when there is no date. */
  month: string;
  /** The judgement, in words — "11 days overdue". */
  urgency: string;
  /** The colour the stamp wears. */
  tone: EventStampTone;
}

/** The month names the stamp prints, in order. */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Work out a cost's stamp from the row the ledger gave us.
 *
 * The order of the tests IS the order of the facts, from most to
 * least settled:
 *
 *   1. An ASIDE cost is set aside — it is kept but not counted.
 *   2. A SETTLED cost is paid — the money is done.
 *   3. An UNDATED cost has no date at all.
 *   4. A PAST date on an unpaid cost is OVERDUE — the one thing on
 *      the plan that needs the user now.
 *   5. A date today is due now.
 *   6. A date within a week is soon.
 *   7. Any other date is simply a date — plain, with a solid border.
 */
export function eventStampParts(row: {
  cat: { dueDate?: string };
  settled: boolean;
  aside: boolean;
  dueIn: number | null;
}): EventStampParts {
  const iso = row.cat.dueDate;
  if (!iso) {
    /* The stamp is a fixed width — "No date" does not fit inside it
       and used to run over the box's edge. The urgency line under
       the name already says "No due date", so the stamp shows a
       single dash and nothing is lost. */
    return { day: '—', month: '', urgency: 'No due date', tone: 'none' };
  }
  const d = new Date(iso + 'T00:00:00Z');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const month = MONTHS[d.getUTCMonth()];

  if (row.aside) return { day, month, urgency: 'Set aside', tone: 'aside' };
  if (row.settled) return { day, month, urgency: 'Paid in full', tone: 'done' };
  if (row.dueIn === null) return { day, month, urgency: 'No due date', tone: 'none' };
  if (row.dueIn < 0) {
    const n = Math.abs(row.dueIn);
    return { day, month, urgency: `${n} day${n === 1 ? '' : 's'} overdue`, tone: 'past' };
  }
  if (row.dueIn === 0) return { day, month, urgency: 'Due today', tone: 'soon' };
  if (row.dueIn <= 7) {
    return { day, month, urgency: `In ${row.dueIn} day${row.dueIn === 1 ? '' : 's'}`, tone: 'soon' };
  }
  /* A dated cost that is simply not near is PLAIN — a normal stamp
     with a solid border.

     It used to return the same tone as an undated cost, which wore
     the dashed "no date" box. So a wedding due next year looked
     exactly like a cost the user had never dated, and the two could
     only be told apart by reading the stamp itself. The dash now
     means what it says: no date. */
  return { day, month, urgency: `In ${row.dueIn} days`, tone: 'plain' };
}
