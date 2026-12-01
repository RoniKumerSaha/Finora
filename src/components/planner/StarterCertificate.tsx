/**
 * StarterCertificate — the empty state for the two PLANNERS.
 *
 * The Investment Planner and the Loan Calculator are siblings: both
 * are sandboxes where you model a future flow of money before any of
 * it happens. Their empty states used to be two different plain cards
 * — a heading + three kit cards on one side, a heading + one button
 * on the other — so the two screens read as unrelated surfaces.
 *
 * This component is ONE empty state that both screens mount, so the
 * two planners are identical in shape and differ only in the words.
 *
 * IT IS MINIMAL ON PURPOSE.
 *
 * The empty state went through three shapes. It started as a plain
 * card, then became a full certificate — serial number, PLANNED
 * stamp, a ledger of starter kits, and a closing block that summed
 * those kits to "Committed ৳ 2,10,000 · At maturity ৳ 2,32,165".
 *
 * That was wrong in two directions at once. The figures were a
 * portfolio of three plans the user had never made, so the board
 * read as though they had. And a certificate with a serial and a
 * stamp is a RECORD — it attests that something exists, which is
 * precisely the wrong claim for an empty board.
 *
 * So all of that went. What is left is the one thing an empty state
 * has to do: say what this screen is for, and offer the verb that
 * starts it. Nothing else. The kits, the sample EMI, the totals —
 * all of it was decoration that competed with the single button the
 * user actually came to press.
 */
import type { ReactNode } from 'react';

export function StarterCertificate({
  title,
  lead,
  action,
}: {
  /** The heading — what this screen is for. */
  title: string;
  /** One plain sentence under the heading. */
  lead: string;
  /** The verb that starts the work. */
  action: ReactNode;
}) {
  return (
    <div className="inv-cert inv-cert--starter">
      <div className="inv-cert__head">
        <div className="min-w-0">
          <div className="inv-cert__name">{title}</div>
          <div className="inv-cert__serial inv-cert__serial--blank">
            Nothing here yet
          </div>
        </div>
      </div>

      <p className="inv-cert__lead">{lead}</p>

      <div className="inv-cert__action">{action}</div>
    </div>
  );
}
