/**
 * GoalDetailScreen — one goal, read as a BLUEPRINT.
 *
 * 2026-12-03 redesign (variant 4, "the blueprint"): a goal is no
 * longer a receipt, it is a plan. The detail page is ONE sheet —
 * the same object you see in the grid, opened out to full width so
 * the schedule has room to breathe.
 *
 * Reading top to bottom:
 *
 *   head      the title, the serial line, the status stamp
 *   scale     a measured bar of cells, one per step
 *   legend    the headline figure — "3 of 7 closed"
 *   body      the document's prose, in the user's own words
 *   schedule  the steps, hung from a leader line, each ticked
 *   titleblock  the drawing-office corner grid: the days left
 *
 * The CHECKLIST is the primary content. Ticking a step is the
 * primary action, and it needs no modal and no form — the tick
 * IS the control.
 *
 * There is NO money on this sheet. No figure, no amount set aside,
 * no contributions — money is tracked in accounts and transactions,
 * and a goal that kept a second total would be a second,
 * contradictory ledger.
 *
 * Two modes:
 *   - View (default): read the sheet, tick steps, add steps.
 *   - Edit: a SEPARATE screen (`/goals/:id/edit`) — the sheet with
 *     its blanks open for rewriting.
 */
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useStore } from '../domain/store';
import * as goals from '../domain/goals';
import { goalStatus, goalCounts, scaleCells, STATUS_COLOR, STATUS_STAMP } from './GoalsListScreen';
import { fmtBDT, fmtDate } from '../lib/format';
import { Button } from '../components/Button';
import { useConfirm } from '../components/ConfirmDialog';

export function GoalDetailScreen() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const state = useStore(s => s.state);
  const update = useStore(s => s.update);
  const showBanner = useStore(s => s.showBanner);
  const { confirm, dialog } = useConfirm();
  const goal = goals.get(state, id!);

  // The new-step field.
  const [newStep, setNewStep] = useState('');
  const [newStepAmount, setNewStepAmount] = useState('');

  if (!goal) {
    return (
      <div className="text-muted">
        Goal not found.{' '}
        <button className="underline" onClick={() => navigate('/goals')}>Back to goals</button>
      </div>
    );
  }

  const goalId = goal.id;
  const steps = goal.steps ?? [];
  const status = goalStatus(goal);
  const tone = STATUS_COLOR[status];
  const { done, total } = goalCounts(goal);
  const cells = scaleCells(goal);

  // The sheet's figure — the sum of its steps' amounts. Derived, so
  // it can never drift out of step with the schedule.
  const figure = goals.goalFigure(goal);

  const daysLeft = goal.targetDate
    ? Math.ceil((new Date(goal.targetDate).getTime() - Date.now()) / 86400000)
    : null;

  function onToggleStep(stepId: string) {
    update(s => goals.toggleStep(s, goalId, stepId));
  }

  function onAddStep(e: React.FormEvent) {
    e.preventDefault();
    if (!newStep.trim()) {
      showBanner({ what: 'A step needs a statement', why: 'A blank row cannot be ticked off.', fix: 'Write what the step is.' });
      return;
    }
    const amount = Number(newStepAmount);
    update(s => goals.addStep(s, goalId, {
      label: newStep,
      amount: newStepAmount.trim() && amount > 0 ? amount : undefined,
    }));
    setNewStep('');
    setNewStepAmount('');
  }

  async function onRemoveStep(stepId: string, label: string) {
    const ok = await confirm({
      title: 'Remove this step?',
      body: `"${label}" will be removed from the schedule. This cannot be undone.`,
      confirmLabel: 'Remove step',
      danger: true,
    });
    if (!ok) return;
    update(s => goals.removeStep(s, goalId, stepId));
    showBanner({ kind: 'success', what: 'Step removed', why: 'The schedule has been updated.', fix: 'Add it back if that was a mistake.' });
  }

  /**
   * Close the sheet by hand.
   *
   * A checklist closes by ticking every box, but a goal written as
   * one sentence ("Renew my passport") has nothing to tick — and a
   * goal the user changed their mind about should be closable too.
   * Closing by hand is a deliberate act, so it asks first.
   */
  async function onCloseGoal() {
    const ok = await confirm({
      title: 'Mark this sheet done?',
      body: total > 0
        ? `The sheet will be stamped as closed. Your ${total} ${total === 1 ? 'step' : 'steps'} stay as they are — you can reopen the sheet later.`
        : 'The sheet will be stamped as closed, and you can reopen it later.',
      confirmLabel: 'Mark done',
    });
    if (!ok) return;
    update(s => goals.closeGoal(s, goalId));
    showBanner({
      kind: 'success',
      what: 'Sheet closed',
      why: 'It is stamped as done.',
      fix: 'Reopen it from the sheet if you change your mind.',
    });
  }

  /** Open a hand-closed sheet again. */
  function onReopenGoal() {
    update(s => goals.reopenGoal(s, goalId));
    showBanner({
      kind: 'success',
      what: 'Sheet reopened',
      why: 'It is open again.',
      fix: 'You can close it by hand whenever it is done.',
    });
  }

  async function onDelete() {
    const ok = await confirm({
      title: 'Delete this sheet?',
      body: `The sheet and its ${steps.length} ${steps.length === 1 ? 'step' : 'steps'} will be removed. This cannot be undone.`,
      confirmLabel: 'Delete sheet',
      danger: true,
    });
    if (!ok) return;
    update(s => goals.remove(s, goalId));
    showBanner({
      kind: 'success',
      what: 'Sheet deleted',
      why: 'The sheet and its schedule are gone.',
      fix: 'Your accounts and transactions were not touched.',
    });
    navigate('/goals');
  }

  return (
    <div className="goal-page">
      {/* Top-row back link — same arrow text-link used by every
          "planner" surface so goals and planners share one back
          affordance. */}
      <div>
        <button
          type="button"
          onClick={() => navigate('/goals')}
          className="text-muted t-13 hover:text-ink transition"
        >{'←'} Goals</button>
      </div>

      {/* ═══ THE SHEET ═══════════════════════════════════════ */}
      <article
        className="goal-sheet goal-sheet--detail"
        style={{ ['--tone' as string]: tone, ['--stamp' as string]: tone }}
      >
        {/* The clip — the sheet is a note pinned up, not a stub. */}
        <span className="goal-sheet__clip" aria-hidden><i /></span>

        <div className="goal-sheet__head">
          <div style={{ minWidth: 0 }}>
            <h1 className="goal-sheet__title">{goal.name}</h1>
            <div className="goal-sheet__serial">
              Opened {fmtDate(goal.createdAt)}
              {goal.targetDate ? ` · due ${fmtDate(goal.targetDate)}` : ''}
            </div>
          </div>
          <span className="goal-sheet__stamp">{STATUS_STAMP[status]}</span>
        </div>

        {/* The measured scale — one cell per step. */}
        <div className="goal-scale" aria-hidden>
          {cells.map((on, n) => (
            <i key={n} className={on ? 'is-on' : (!on && n === done ? 'is-current' : '')} />
          ))}
        </div>

        {/* The headline — steps closed. */}
        <div className="goal-legend">
          <span className="goal-legend__k">Steps closed</span>
          <span className="goal-legend__v">
            {done} <span>of {total}</span>
          </span>
        </div>

        {/* The body — the document's prose. */}
        {goal.notes && (
          <div className="goal-sheet__body">
            {goal.notes.split('\n').filter(p => p.trim()).map((p, n) => (
              <p key={n}>{p}</p>
            ))}
          </div>
        )}

        {/* ═══ THE SCHEDULE ════════════════════════════════ */}
            <div className="goal-sheet__sect">
              <span className="goal-sheet__sect-k">Schedule</span>
              <span className="goal-sheet__sect-n">
                {total === 0 ? 'Nothing to tick — close it by hand when it is done'
                  : total - done === 0 ? 'All closed'
                  : `${total - done} remaining`}
              </span>
            </div>

            <div className="goal-steps">
              {steps.map(step => (
                <div key={step.id} className={`goal-step${step.done ? ' is-done' : ''}`}>
                  <button
                    type="button"
                    className={`goal-tick${step.done ? ' is-on' : ''}`}
                    onClick={() => onToggleStep(step.id)}
                    role="checkbox"
                    aria-checked={step.done}
                    aria-label={`${step.done ? 'Untick' : 'Tick'}: ${step.label}`}
                  >
                    <svg viewBox="0 0 12 12" aria-hidden>
                      <path d="M2.5 6.2l2.4 2.4L9.5 3.6" />
                    </svg>
                  </button>

                  <span className="goal-step__t">
                    {step.label}
                    {step.note && <span className="goal-step__note">{step.note}</span>}
                    {step.done && step.doneAt && (
                      <span className="goal-step__note">Closed {fmtDate(step.doneAt)}</span>
                    )}
                  </span>

                  {step.amount != null ? (
                    <span className="goal-step__fig">{fmtBDT(step.amount)}</span>
                  ) : step.dueDate ? (
                    <span className="goal-step__due">by {fmtDate(step.dueDate)}</span>
                  ) : (
                    <span />
                  )}

                  <button
                    type="button"
                    className="goal-step__drop"
                    onClick={() => onRemoveStep(step.id, step.label)}
                    aria-label={`Remove step: ${step.label}`}
                    title="Remove step"
                  >
                    {'×'}
                  </button>
                </div>
              ))}

              {steps.length === 0 && (
                <div className="goal-sheet__body" style={{ padding: '4px 0 4px' }}>
                  <p>
                    Nothing on the schedule yet. Add the steps below — each one is a thing
                    you can tick off.
                  </p>
                </div>
              )}
            </div>

            {/* The add-a-step field. */}
            <form onSubmit={onAddStep}>
              <div className="goal-newstep">
                <input
                  type="text"
                  value={newStep}
                  onChange={e => setNewStep(e.target.value)}
                  placeholder="Add a step…"
                  aria-label="New step"
                />
                <input
                  type="number"
                  inputMode="decimal"
                  value={newStepAmount}
                  onChange={e => setNewStepAmount(e.target.value)}
                  placeholder="৳ amount"
                  aria-label="Step amount (optional)"
                />
                <div className="goal-newstep__actions">
                  <Button variant="outlined-ghost" type="button" onClick={() => { setNewStep(''); setNewStepAmount(''); }}>
                    Clear
                  </Button>
                  <Button variant="outlined-primary" type="submit" disabled={!newStep.trim()}>
                    Add step
                  </Button>
                </div>
              </div>
            </form>

            {/* ═══ THE TITLE BLOCK ══════════════════════════════ */}
        <div className="goal-titleblock">
          <div>
            <div className="goal-titleblock__k">Figure</div>
            <div className={figure > 0 ? 'goal-titleblock__v' : 'goal-titleblock__v goal-titleblock__v--none'}>
              {figure > 0 ? fmtBDT(figure) : 'None'}
            </div>
          </div>
          <div>
            <div className="goal-titleblock__k">Steps</div>
            <div className="goal-titleblock__v goal-titleblock__v--sm">
              {done} of {total} closed
            </div>
          </div>
          <div>
            <div className="goal-titleblock__k">Days left</div>
            <div className="goal-titleblock__v goal-titleblock__v--sm">
              {daysLeft == null ? '—' : daysLeft < 0 ? 'Past due' : daysLeft}
            </div>
          </div>
        </div>

        {/* ═══ THE ACTIONS ═════════════════════════════════════
            The band reads quiet-LEFT, primary-RIGHT: the quiet
            actions group together on the left, and the sheet's
            main command ("Mark done") is held at the far end. */}
        <div className="goal-sheet__foot">
          <Button variant="secondary" onClick={() => navigate(`/goals/${goalId}/edit`)}>Edit sheet</Button>

          {/* Close by hand. The escape hatch for a goal with no steps —
              and a way to close a goal whose steps you no longer need. */}
          {goal.closedAt ? (
            <Button variant="outlined-primary" onClick={onReopenGoal}>Reopen sheet</Button>
          ) : (
            <Button variant="outlined-primary" onClick={onCloseGoal}>Mark done</Button>
          )}
        </div>
      </article>

      {/* ═══ DANGER ═════════════════════════════════════════════ */}
      <section
        className="rounded-card p-6"
        style={{
          background: 'var(--danger-callout-bg)',
          border: '1px solid var(--danger)',
          boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--danger) 35%, transparent)',
        }}
      >
        <h2 className="heading h3-modal mb-2" style={{ color: 'var(--danger-title)' }}>Danger zone</h2>
        <p className="t-13 text-muted mb-4">
          Removes the sheet and its {steps.length} {steps.length === 1 ? 'step' : 'steps'}. Your accounts and transactions are not touched.
        </p>
        <Button variant="outlined-danger" onClick={onDelete}>Delete sheet</Button>
      </section>

      {dialog}
    </div>
  );
}
