/**
 * GoalsListScreen — a grid of goal BLUEPRINTS.
 *
 * 2026-12-03 redesign (variant 4, "the blueprint"): a goal is no
 * longer a receipt. A receipt proved a number; a blueprint is a
 * PLAN — a sheet you draw a schedule on and measure your progress
 * against.
 *
 * So the card is a drawing sheet: the title in the top-left, a
 * status stamp pressed in the corner, a measured SCALE of cells
 * (one per step, filled as steps close), the figure as a note on
 * the title block, and the headline figure — "3 of 7 closed" —
 * at the foot.
 *
 * The scale's unit is STEPS, not money. That single change is what
 * makes a goal without a ৳ on it a first-class goal rather than a
 * broken one.
 *
 * The card and the detail sheet are the same object at two
 * densities, so a goal reads the same whether you are scanning the
 * grid or reading one sheet closely.
 */
import { Link } from 'react-router-dom';
import { useStore } from '../domain/store';
import * as goals from '../domain/goals';
import type { Goal } from '../domain/types';
import { EmptyState, GoalsIllustration } from '../components/EmptyState';
import { fmtBDT } from '../lib/format';

/**
 * The sheet's STATUS.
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

export function GoalsListScreen() {
  const state = useStore(s => s.state);
  const gs = goals.list(state);

  return (
    <div className="goal-page">
      <div className="flex flex-wrap justify-between items-end gap-2">
        <div>
          <h1 className="heading h1-screen">Goals</h1>
          <div className="text-muted t-13 mt-1.5 tabular">
            {gs.length} {gs.length === 1 ? 'sheet' : 'sheets'}
          </div>
        </div>
        <Link
          to="/goals/add"
          className="btn-plate btn-plate--primary"
        >
          <span className="t-13 leading-none">+</span>
          <span>New sheet</span>
        </Link>
      </div>

      {gs.length === 0 ? (
        <section className="card">
          <EmptyState
            illustration={<GoalsIllustration />}
            title="Write down what you're doing"
            description="A goal is a sheet: a title, and a list of steps you tick off as you go. Add a figure only if it helps."
            cta={{ to: '/goals/add', label: '+ New sheet' }}
            learnMoreTopic="goals"
          />
        </section>
      ) : (
        <div className="goal-grid">
          {gs.map((g, i) => {
            const status = goalStatus(g);
            const tone = STATUS_COLOR[status];
            const { done, total } = goalCounts(g);
            const cells = scaleCells(g);
            const figure = goals.goalFigure(g);
            const sheetNo = String(i + 1).padStart(2, '0');

            return (
              <Link
                key={g.id}
                to={`/goals/${g.id}`}
                className="goal-sheet card-link card-link--doc flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                style={{ ['--tone' as string]: tone, ['--stamp' as string]: tone }}
                aria-label={`${g.name}. ${STATUS_STAMP[status]}. ${done} of ${total} steps closed.`}
              >
                {/* The clip — the sheet is a note pinned up, not a stub. */}
                <span className="goal-sheet__clip goal-card__clip" aria-hidden><i /></span>

                <div className="goal-card__head">
                  <div style={{ minWidth: 0 }}>
                    <div className="goal-card__title">{g.name}</div>
                    <div className="goal-card__serial">
                      Sheet {sheetNo}
                      {g.targetDate ? ` · due ${g.targetDate}` : ''}
                    </div>
                  </div>
                  <span className="goal-sheet__stamp">{STATUS_STAMP[status]}</span>
                </div>

                {/* The measured scale — one cell per step. */}
                <div className="goal-card__scale" aria-hidden>
                  {cells.map((on, n) => (
                    <i key={n} className={on ? 'is-on' : ''} />
                  ))}
                </div>

                {/* The figure — the sum of the sub-goal amounts. The
                    sheet stores no figure of its own, so this number
                    is always drawn from the schedule below it. A goal
                    without amounts says so and moves on. */}
                <div className="goal-card__fig">
                  <span className="goal-card__fig-k">Figure</span>
                  <span className={figure > 0 ? 'goal-card__fig-v' : 'goal-card__fig-v goal-card__fig-v--none'}>
                    {figure > 0 ? fmtBDT(figure) : 'None'}
                  </span>
                </div>

                {/* The headline — steps closed. This is the sheet's
                    primary number now, not money saved. */}
                <div className="goal-card__foot">
                  <span className="goal-card__count">
                    <b>{done}</b>
                    <span>of {total} closed</span>
                  </span>
                  <span className="goal-card__fig-k">Sheet {sheetNo}</span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
