/**
 * GoalsListScreen — a grid of goal PAPERS.
 *
 * 2026-12-04 redesign ("two kinds of paper"): a goal is either a
 * NOTE you wrote yourself, or a PROMISE with a number and a date.
 * So Goals prints two kinds of paper — a **sheet** for the note, a
 * **certificate** for the promise.
 *
 * The kind is NEVER chosen. It is read off the goal's `target` on
 * every render: a target makes it a certificate, no target makes it
 * a sheet. So this screen asks one question per goal and renders
 * the matching card. There is no kind to store and nothing to fall
 * out of step with the number.
 *
 * Two card types:
 *   · SHEET CARD — title, the measured scale of cells, and the
 *     first few steps. No ৳ anywhere, because a sheet has none.
 *   · CERTIFICATE CARD — the amount, the deadline, and the
 *     milestones, the way the app's other certificates do.
 *
 * You can tell them apart across the room, which is the whole
 * point: "save ৳100k" and "learn guitar" are not the same object
 * and should not look like it.
 *
 * The card and the detail sheet are the same object at two
 * densities, so a goal reads the same whether you are scanning the
 * grid or reading one paper closely.
 */
import { Link } from 'react-router-dom';
import { useStore } from '../domain/store';
import * as goals from '../domain/goals';
import type { Goal } from '../domain/types';
import { EmptyState, GoalsIllustration } from '../components/EmptyState';
import { fmtBDT, fmtDate } from '../lib/format';

/**
 * The paper's STATUS.
 *
 * Three states, and they are about the DOCUMENT, not the money:
 *   closed  → every step is ticked
 *   open   → still running
 *   late   → the due date has passed and work is still open
 */
export type GoalStatus = 'closed' | 'open' | 'late';

export const STATUS_STAMP: Record<GoalStatus, string> = {
  closed: 'Closed',
  open: 'Open',
  late: 'Late',
};

export const STATUS_COLOR: Record<GoalStatus, string> = {
  closed: 'var(--success)',
  open: 'var(--info)',
  late: 'var(--danger)',
};

/**
 * The status of a goal, decided by its steps, its closed mark and
 * its due date.
 *
 * "Late" is a statement about the PLAN, not about money: the due
 * date has passed and there are still steps open. A goal with no
 * steps is never closed — unless the user closed it by hand, which
 * is what `closedAt` records.
 */
export function goalStatus(goal: Goal, now: Date = new Date()): GoalStatus {
  const { done, total } = goalCounts(goal);
  if (total > 0 && done === total) return 'closed';
  if (goal.closedAt) return 'closed';
  if (goal.targetDate && now.getTime() > new Date(goal.targetDate).getTime() && total > done) {
    return 'late';
  }
  return 'open';
}

/** How many of the goal's steps are closed, and how many there are. */
export function goalCounts(goal: Goal): { done: number; total: number } {
  const steps = goal.steps ?? [];
  return { done: steps.filter(s => s.done).length, total: steps.length };
}

/**
 * The scale's cells — one per step, filled as steps close.
 *
 * A goal with no steps gets a single empty cell, so the scale never
 * collapses to nothing and the sheet always reads as a drawing.
 */
export function scaleCells(goal: Goal): boolean[] {
  const steps = goal.steps ?? [];
  if (steps.length === 0) return [false];
  return steps.map(s => !!s.done);
}

/**
 * The MILESTONES a card shows — the first few steps.
 *
 * The card shows the schedule, not just a count of it: a goal's
 * steps are its content, and three of them tell you what kind of
 * goal this is in a way that "3 of 7 closed" never will.
 */
export function previewSteps(goal: Goal, max = 5): Goal['steps'] {
  return (goal.steps ?? []).slice(0, max);
}

/**
 * The label the milestone carries on a certificate.
 *
 * A milestone's first column is a small word — "OPENED", "FIRST",
 * "BY MAR" — the way a ledger names its entries.
 *
 * A milestone with a DATE is named by its date: "BY MAR". A
 * milestone without one is named by its place in the ledger:
 * "OPENED" for the first (the account you opened to start),
 * "FIRST" for the second, and "NEXT" after that. Never a number —
 * "#3" reads like a list index, not like an entry in a ledger.
 */
export function milestoneLabel(step: Goal['steps'][number], index: number): string {
  if (step.dueDate) {
    const d = new Date(step.dueDate);
    if (!Number.isNaN(d.getTime())) {
      return `By ${d.toLocaleDateString(undefined, { month: 'short' })}`;
    }
  }
  if (index === 0) return 'Opened';
  if (index === 1) return 'First';
  return 'Next';
}

/**
 * The certificate's SEAL — the SHAPE of the promise, not its status.
 *
 * A promise with an amount and a date does not need a second badge
 * saying OPEN; the deadline already says that. So the seal carries
 * the shape of the promise instead: how many months it runs for.
 *
 * NEVER the amount. The amount is the face's job — it is stated
 * once, in the big figure, where it cannot be missed. Putting it
 * in the seal as well would print the same number twice on one
 * sheet of paper, and the reader would have to work out which of
 * the two is the promise.
 *
 * A certificate with no deadline has no shape either, and says so:
 * "NO DATE". That is not a status — it is the truth that the promise
 * has no horizon yet. (It was once "OPEN", but "OPEN" is the STATUS
 * word, and a seal that said OPEN on a paper whose foot said LATE
 * put the same word in two meanings on one sheet of paper.)
 */
export function sealFigure(goal: Goal): { p: string; l: string } {
  const days = goal.targetDate
    ? Math.ceil((new Date(goal.targetDate).getTime() - Date.now()) / 86400000)
    : null;
  if (days != null && days > 0) {
    const months = Math.max(1, Math.round(days / 30));
    return { p: String(months), l: months === 1 ? 'MONTH' : 'MONTHS' };
  }
  return { p: '—', l: 'NO DATE' };
}

/** The tick glyph — the sheet's own square tick. */
function TickIcon() {
  return (
    <svg viewBox="0 0 10 10" fill="none" aria-hidden>
      <path
        d="M1.5 5.2 L4 7.6 L8.5 2.6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function GoalsListScreen() {
  const state = useStore(s => s.state);
  const gs = goals.list(state);

  const sheets = gs.filter(g => goals.goalKind(g) === 'sheet');
  const certs = gs.filter(g => goals.goalKind(g) === 'certificate');

  return (
    <div className="goal-page">
      <div className="flex flex-wrap justify-between items-end gap-2">
        <div>
          <h1 className="heading h1-screen">Goals</h1>
          <div className="text-muted t-13 mt-1.5 tabular">
            {sheets.length} {sheets.length === 1 ? 'sheet' : 'sheets'}
            {certs.length > 0 && ` · ${certs.length} ${certs.length === 1 ? 'certificate' : 'certificates'}`}
          </div>
        </div>
        <Link
          to="/goals/add"
          className="btn-plate btn-plate--primary"
        >
          <span className="t-13 leading-none">+</span>
          <span>New goal</span>
        </Link>
      </div>

      {gs.length === 0 ? (
        <section className="card">
          <EmptyState
            illustration={<GoalsIllustration />}
            title="Write down what you're doing"
            description="A goal is a note with a checklist under it, or a promise with an amount and a deadline. You pick which paper you are writing."
            cta={{ to: '/goals/add', label: '+ New goal' }}
            learnMoreTopic="goals"
            learnMoreLabel="How the two kinds of goal work"
          />
        </section>
      ) : (
        <div className="goal-grid">
          {gs.map(g => {
            const status = goalStatus(g);
            const tone = STATUS_COLOR[status];
            const { done, total } = goalCounts(g);
            const kind = goals.goalKind(g);

            return (
              <Link
                key={g.id}
                to={`/goals/${g.id}`}
                className={[
                  kind === 'certificate'
                    ? 'goal-cert card-link card-link--doc flex flex-col'
                    : 'goal-sheet card-link card-link--doc flex flex-col',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
                ].join(' ')}
                style={{ ['--tone' as string]: tone, ['--stamp' as string]: tone }}
                aria-label={`${g.name}. ${kind === 'certificate' ? 'Certificate' : 'Sheet'}. ${STATUS_STAMP[status]}. ${done} of ${total} steps closed.`}
              >
                {kind === 'certificate'
                  ? <CertificateCard goal={g} status={status} done={done} total={total} />
                  : <SheetCard goal={g} status={status} done={done} total={total} />}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * THE SHEET CARD — a note goal.
 *
 * The scale AND the first few steps. No ৳ anywhere: the sheet has
 * no money, so a card with a figure on it would be claiming
 * something the sheet never said.
 *
 * NO CLIP. The clip belongs to the sheet — it says "a note pinned
 * to a board", and the sheet is the whole document. On a grid card
 * it was hardware doing nothing.
 */
function SheetCard({
  goal,
  status,
  done,
  total,
}: {
  goal: Goal;
  status: GoalStatus;
  done: number;
  total: number;
}) {
  const cells = scaleCells(goal);
  const steps = previewSteps(goal);

  return (
    <>
      <div className="goal-card__head">
        <div style={{ minWidth: 0 }}>
          <div className="goal-card__title">{goal.name}</div>
          {goal.targetDate && (
            <div className="goal-card__serial">
              Due {fmtDate(goal.targetDate)}
            </div>
          )}
        </div>
        <span className="goal-sheet__stamp">{STATUS_STAMP[status]}</span>
      </div>

      {/* The measured scale — one cell per step. */}
      <div className="goal-card__scale" aria-hidden>
        {cells.map((on, n) => (
          <i key={n} className={on ? 'is-on' : ''} />
        ))}
      </div>

      {/* The first few steps — the card shows the schedule, not
          just a count of it. */}
      {steps.length > 0 && (
        <div className="goal-card__steps">
          {steps.map(step => (
            <div key={step.id} className={`goal-card__step${step.done ? ' is-done' : ''}`}>
              <span className={`goal-card__tick${step.done ? ' is-on' : ''}`} aria-hidden>
                {step.done && <TickIcon />}
              </span>
              <span className="goal-card__stepn">{step.label}</span>
            </div>
          ))}
          {total > steps.length && (
            <div className="goal-card__more">+{total - steps.length} more</div>
          )}
        </div>
      )}

      {/* The headline — steps closed. This is the sheet's primary
          number, not money saved. */}
      <div className="goal-card__foot">
        <span className="goal-card__count">
          <b>{done}</b>
          <span>of {total} closed</span>
        </span>
      </div>
    </>
  );
}

/**
 * THE CERTIFICATE CARD — a money goal.
 *
 * The amount and the deadline on the face, the milestones beneath,
 * the edge cut through like the app's other certificates.
 */
function CertificateCard({
  goal,
  status,
  done,
  total,
}: {
  goal: Goal;
  status: GoalStatus;
  done: number;
  total: number;
}) {
  const promise = goals.goalPromise(goal);
  const steps = previewSteps(goal, 3);
  const seal = sealFigure(goal);

  return (
    <>
      <div className="goal-cert__head">
        <div style={{ minWidth: 0 }}>
          <div className="goal-cert__name">{goal.name}</div>
          {goal.createdAt && (
            <div className="goal-cert__serial">
              Opened {fmtDate(goal.createdAt)}
            </div>
          )}
        </div>
        <div className="goal-cert__seal" aria-hidden>
          <span className="p">{seal.p}</span>
          <span className="l">{seal.l}</span>
        </div>
      </div>

      <div className="goal-certcard__figure">
        <div className="goal-certcard__amount">
          <small>৳</small>
          {promise.toLocaleString('en-US')}
        </div>
        <div className="goal-certcard__dead">
          <span className="goal-certcard__deadv">
            {goal.targetDate ? fmtDate(goal.targetDate) : '—'}
          </span>
          <span className="goal-certcard__deadk">Deadline</span>
        </div>
      </div>

      {steps.length > 0 && (
        <div className="goal-certcard__ledger">
          {steps.map((step, n) => (
            <div
              key={step.id}
              className={`goal-certcard__line${step.done ? ' goal-certcard__line--closed' : ''}`}
            >
              <span className="goal-certcard__lk">{milestoneLabel(step, n)}</span>
              <span className="goal-certcard__ld">{step.label}</span>
              <span className="goal-certcard__la">
                {step.amount != null ? fmtBDT(step.amount) : '—'}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="goal-certcard__foot">
        <span className="goal-certcard__count">
          <b>{done}</b> of {total} milestones
        </span>
        <span className="goal-certcard__count goal-certcard__status" style={{ color: STATUS_COLOR[status] }}>
          {STATUS_STAMP[status].toUpperCase()}
        </span>
      </div>
    </>
  );
}
