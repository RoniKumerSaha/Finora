/**
 * TermSpan — the two dates that bound a holding.
 *
 * EVERY instrument in this app has a lifespan, and the app already
 * stores both ends of it: an investment knows the day the money went
 * in (`startDate`) and the day the bank pays it out (the maturity
 * date); a loan knows the day the money arrived and the day the last
 * installment falls due. But those two dates were scattered — the
 * maturity hid inside a note, the open date appeared nowhere at all.
 * So the reader had to piece a document's time together from fragments.
 *
 * THIS is the fragment, gathered. Two dates, ONE span: the open date
 * on the left, the mature date on the right, a rule between them.
 * The connector is the point — two labels side by side read as two
 * unrelated fields, but a left date, a line, and a right date read as
 * a JOURNEY, which is what a term is.
 *
 * It is a row of the document's own engraved fields, so it sits with
 * the money row rather than in a footnote: the money says how much,
 * this says over what period.
 *
 * A one-ended term (a flat IOU with only a due date, an investment
 * whose start date was never recorded) still renders — with the
 * missing end dimmed and the connector pointing into empty space.
 * A blank row would be worse than a half-filled one.
 */
import { fmtDate } from '../lib/format';

export interface TermSpanProps {
  /** ISO YYYY-MM-DD, or null when the date is unknown. */
  openDate?: string | null;
  /** ISO YYYY-MM-DD, or null when the date is unknown. */
  matureDate?: string | null;
  /** Label for the left date. */
  openLabel?: string;
  /** Label for the right date. */
  matureLabel?: string;
  /** True when the term has already run out. Dims the mature date. */
  matured?: boolean;
  className?: string;
}

export function TermSpan({
  openDate,
  matureDate,
  openLabel = 'Opened on',
  matureLabel = 'Matures on',
  matured = false,
  className = '',
}: TermSpanProps) {
  // Nothing at all to say — a term row with two unknown dates is a
  // rule with nothing under it.
  if (!openDate && !matureDate) return null;

  return (
    <div className={`cert-term ${className}`}>
      <div className={`cert-term__end${openDate ? '' : ' cert-term__end--empty'}`}>
        <div className="cert-term__k">{openLabel}</div>
        <div className="cert-term__v">{openDate ? fmtDate(openDate) : '—'}</div>
      </div>

      {/* The connector. A hairline that leans the eye from the open
          date to the mature date, so the two read as one span. */}
      <div className="cert-term__line" aria-hidden />

      <div
        className={`cert-term__end cert-term__end--right${
          !matureDate ? ' cert-term__end--empty' : ''
        }${matured ? ' cert-term__end--matured' : ''}`}
      >
        <div className="cert-term__k">{matureLabel}</div>
        <div className="cert-term__v">{matureDate ? fmtDate(matureDate) : '—'}</div>
      </div>
    </div>
  );
}
