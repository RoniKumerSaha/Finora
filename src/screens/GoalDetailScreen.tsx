/**
 * GoalDetailScreen — one goal, read as one of TWO PAPERS.
 *
 * 2026-12-04 redesign ("two kinds of paper"): a goal is either a
 * NOTE you wrote yourself, or a PROMISE with a number and a date.
 * Goals prints two kinds of paper — a **sheet** for the note, a
 * **certificate** for the promise.
 *
 * The kind is NEVER chosen. It is read off the goal's `target` on
 * every render: a target makes it a certificate, no target makes it
 * a sheet. So this screen renders ONE of two papers, decided by
 * one field, and there is no kind to store.
 *
 * THE SHEET (a note):
 *   head      the title, the serial line, the status stamp
 *   scale     a measured bar of cells, one per step
 *   legend    the headline figure — "3 of 7 closed"
 *   body      the document's prose, in the user's own words
 *   schedule  the steps, hung from a leader line, each ticked
 *   titleblock the drawing-office corner grid
 *
 * THE CERTIFICATE (a promise):
 *   head      the title, the serial line, the seal
 *   face      THE PROMISE — how much, and by when
 *   note      a postscript under the face
 *   ledger    the steps, as milestones
 *   tally     "2 of 5 milestones closed · the promise stands"
 *
 * The CHECKLIST is the primary content on both. Ticking a step is
 * the primary action, and it needs no modal and no form — the tick
 * IS the control.
 *
 * A STEP IS EDITED WHERE IT IS READ. The statement and the date are
 * inputs on the row, not a pencil that opens somewhere else — the
 * same pattern the Event Plan's line items already use.
 *
 * There is no money on a SHEET: no figure, no amount, no ৳. A step
 * on a note goal is a thing to DO, not a thing to buy. The ৳
 * belongs to the certificate, where the promise is money and the
 * milestones are its parts.
 */
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useStore } from '../domain/store';
import * as goals from '../domain/goals';
import { goalStatus, goalCounts, scaleCells, STATUS_COLOR, STATUS_STAMP, sealFigure } from './GoalsListScreen';
import { fmtBDT, fmtDate } from '../lib/format';
import { Button } from '../components/Button';
import { OptionalDateInput } from '../components/Field';
import { useConfirm } from '../components/ConfirmDialog';

/** The save glyph — a tick. The app's one "keep this" mark. */
function SaveIcon() {
  return (
    <svg viewBox="0 0 12 12" fill="none" aria-hidden>
      <path d="M2 6 L5 9 L10 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The delete glyph — a cross. The app's one "throw this away" mark. */
function TrashIcon() {
  return (
    <svg viewBox="0 0 14 14" fill="none" aria-hidden>
      <path d="M3 3 L11 11 M11 3 L3 11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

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
  // A sheet's new step may carry a date from the moment it is
  // written, so the date is not a second trip back to the sheet.
  const [newStepDate, setNewStepDate] = useState('');

  // Which step is being edited. The row's verb swaps between delete
  // (at rest) and save (being edited) — the Event Plan's pattern.
  const [editingStepId, setEditingStepId] = useState<string | null>(null);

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
  const kind = goals.goalKind(goal);
  const isCert = kind === 'certificate';

  const daysLeft = goal.targetDate
    ? Math.ceil((new Date(goal.targetDate).getTime() - Date.now()) / 86400000)
    : null;

  function onToggleStep(stepId: string) {
    update(s => goals.toggleStep(s, goalId, stepId));
  }

  function onEditStep(stepId: string, patch: Parameters<typeof goals.editStep>[3]) {
    update(s => goals.editStep(s, goalId, stepId, patch));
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
      dueDate: newStepDate || undefined,
    }));
    setNewStep('');
    setNewStepAmount('');
    setNewStepDate('');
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
   * Close the paper by hand.
   *
   * A checklist closes by ticking every box, but a goal written as
   * one sentence ("Renew my passport") has nothing to tick — and a
   * goal the user changed their mind about should be closable too.
   * Closing by hand is a deliberate act, so it asks first.
   */
  async function onCloseGoal() {
    const ok = await confirm({
      title: isCert ? 'Mark this certificate done?' : 'Mark this sheet done?',
      body: total > 0
        ? `The paper will be stamped as closed. Your ${total} ${total === 1 ? 'step' : 'steps'} stay as they are — you can reopen it later.`
        : 'The paper will be stamped as closed, and you can reopen it later.',
      confirmLabel: 'Mark done',
    });
    if (!ok) return;
    update(s => goals.closeGoal(s, goalId));
    showBanner({
      kind: 'success',
      what: isCert ? 'Certificate closed' : 'Sheet closed',
      why: 'It is stamped as done.',
      fix: 'Reopen it if you change your mind.',
    });
  }

  /** Open a hand-closed paper again. */
  function onReopenGoal() {
    update(s => goals.reopenGoal(s, goalId));
    showBanner({
      kind: 'success',
      what: isCert ? 'Certificate reopened' : 'Sheet reopened',
      why: 'It is open again.',
      fix: 'You can close it by hand whenever it is done.',
    });
  }

  async function onDelete() {
    const ok = await confirm({
      title: isCert ? 'Delete this certificate?' : 'Delete this sheet?',
      body: `The paper and its ${steps.length} ${steps.length === 1 ? 'step' : 'steps'} will be removed. This cannot be undone.`,
      confirmLabel: isCert ? 'Delete certificate' : 'Delete sheet',
      danger: true,
    });
    if (!ok) return;
    update(s => goals.remove(s, goalId));
    showBanner({
      kind: 'success',
      what: isCert ? 'Certificate deleted' : 'Sheet deleted',
      why: 'The paper and its schedule are gone.',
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

      {isCert ? (
        /* ═══ THE CERTIFICATE ═══════════════════════════════════ */
        <article
          className={`goal-cert goal-cert--detail${status === 'late' ? ' goal-cert--late' : ''}`}
          style={{ ['--tone' as string]: tone, ['--wash' as string]: tone }}
        >
          <div className="goal-cert__head">
            <div style={{ minWidth: 0 }}>
              <h1 className="goal-cert__name">{goal.name}</h1>
              <div className="goal-cert__serial">
                Opened {fmtDate(goal.createdAt)}
              </div>
              {/* The STATUS, as text. The seal says what the promise
                  IS; this says where it stands. */}
              <div className="goal-cert__status" style={{ color: tone }}>
                {status === 'closed' ? 'Closed' : status === 'late' ? 'Late' : 'Open'}
              </div>
            </div>
            <div className="goal-cert__seal" aria-hidden>
              <span className="p">{sealFigure(goal).p}</span>
              <span className="l">{sealFigure(goal).l}</span>
            </div>
          </div>

          {/* THE FACE — how much, and by when. */}
          <div className="goal-cert__face">
            <div className="goal-cert__facek">The promise</div>
            <div className="goal-cert__amount">
              <small>৳</small>
              {goals.goalPromise(goal).toLocaleString('en-US')}
            </div>
            <div className="goal-cert__deadline">
              <div className="goal-cert__deadlinev">
                {goal.targetDate ? fmtDate(goal.targetDate) : '—'}
              </div>
              <div className="goal-cert__deadlinek">
                Deadline{daysLeft == null ? '' : ` · ${daysLeft < 0 ? 'passed' : `${daysLeft} days`}`}
              </div>
            </div>
          </div>

          {/* The note — a POSTSCRIPT here, not a body. On a sheet
              the note IS the body and it leads. */}
          {goal.notes && (
            <div className="goal-cert__note">
              {goal.notes.split('\n').filter(p => p.trim()).map((p, n) => (
                <p key={n}>{p}</p>
              ))}
            </div>
          )}

          {/* ═══ THE LEDGER ═════════════════════════════════════ */}
          <div className="goal-cert__ledger">
            <div className="goal-cert__ledgerhead">
              <span className="t">Milestones</span>
              <span className="n">
                {done} of {total} closed
              </span>
            </div>

            {steps.map(step => {
              const editing = editingStepId === step.id;
              return (
                <div
                  key={step.id}
                  className={[
                    'goal-cert__line',
                    step.done ? 'goal-cert__line--closed' : '',
                    editing ? 'goal-cert__line--editing' : '',
                  ].join(' ')}
                >
                  {/* THE TICK. A milestone is a part of the promise,
                      and a part can be delivered. Without this the
                      certificate could only ever be closed whole —
                      the ledger said "0 of 3 closed" and offered no
                      way to move that number. */}
                  <button
                    type="button"
                    className={`goal-tick goal-cert__tick${step.done ? ' is-on' : ''}`}
                    onClick={() => onToggleStep(step.id)}
                    role="checkbox"
                    aria-checked={step.done}
                    aria-label={`${step.done ? 'Untick' : 'Tick'}: ${step.label}`}
                    title={step.done ? 'Reopen this milestone' : 'Close this milestone'}
                  >
                    <svg viewBox="0 0 12 12" aria-hidden>
                      <path d="M2.5 6.2l2.4 2.4L9.5 3.6" />
                    </svg>
                  </button>

                  {/* THE STATEMENT — the same editable field the
                      sheet's step carries, in the same column. The
                      two papers read as one family: tick, statement,
                      date, amount.

                      The certificate's own "OPENED / BY NOV" label
                      column is GONE from the ledger. It said the
                      same thing the date column says, in a smaller
                      voice, and it stole the width the statement
                      needed. The label still lives on the card, where
                      it names the milestone without crowding it. */}
                  <input
                    className="goal-cert__ld goal-cert__ld--input"
                    value={step.label}
                    onChange={e => onEditStep(step.id, { label: e.target.value })}
                    onFocus={() => setEditingStepId(step.id)}
                    onBlur={() => setEditingStepId(null)}
                    aria-label={`Milestone: ${step.label}`}
                  />

                  {/* THE BY — the milestone's date, the same column
                      the sheet's step date sits in, so the two papers
                      read as one family. */}
                  <span className="goal-cert__datebox">
                    {editing ? (
                      <span className="goal-step__datepicker">
                        <OptionalDateInput
                          value={step.dueDate ?? ''}
                          onChange={e => onEditStep(step.id, { dueDate: e.target.value })}
                          onFocus={() => setEditingStepId(step.id)}
                          onBlur={() => setEditingStepId(null)}
                          aria-label={`By when for ${step.label}`}
                        />
                      </span>
                    ) : step.dueDate ? (
                      <button
                        type="button"
                        className="goal-step__date goal-step__date--figure"
                        onClick={() => setEditingStepId(step.id)}
                        title="Edit this milestone's date"
                        aria-label={`Edit the date for ${step.label}`}
                      >
                        by {fmtDate(step.dueDate)}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="goal-step__date goal-step__date--empty"
                        onClick={() => setEditingStepId(step.id)}
                        aria-label={`Set a date for ${step.label}`}
                        title="Set a date"
                      >
                        by…
                      </button>
                    )}
                  </span>

                  {/* THE AMOUNT.

                      AT REST it is a figure on the ledger — "৳
                      10,000", the way a certificate prints money.
                      BEING EDITED it is a field, because you cannot
                      type into a figure.

                      The at-rest figure is a BUTTON, so the row can
                      be reached from the amount side too. A plain
                      span would be a dead end: the user aims at the
                      ৳, clicks, and nothing happens — the field only
                      exists once the STATEMENT has been focused,
                      which means the one number on the certificate
                      that most needs fixing is the hardest one to
                      reach.

                      So the figure is a button that opens the row
                      for editing and puts the caret in the amount.

                      A milestone with no amount of its own shows a
                      dash, not a bare ৳ — the sign without a figure
                      is a promise of money that has not been made. */}
                  {editing ? (
                    <span className="goal-cert__amtbox">
                      <span className="goal-cert__cur" aria-hidden>৳</span>
                      <input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        className="goal-cert__la goal-cert__la--input"
                        value={step.amount == null ? '' : String(step.amount)}
                        onChange={e => {
                          const raw = e.target.value;
                          const n = Number(raw);
                          onEditStep(step.id, {
                            amount: raw.trim() && n > 0 ? n : undefined,
                          });
                        }}
                        onFocus={() => setEditingStepId(step.id)}
                        onBlur={() => setEditingStepId(null)}
                        aria-label={`Amount for ${step.label}`}
                      />
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="goal-cert__la goal-cert__la--figure"
                      onClick={() => setEditingStepId(step.id)}
                      title="Edit this milestone's amount"
                      aria-label={`Edit the amount for ${step.label}`}
                    >
                      {step.amount == null ? '—' : fmtBDT(step.amount)}
                    </button>
                  )}

                  {editing ? (
                    <button
                      type="button"
                      /* The mousedown is swallowed so the field does not
                         blur before the click lands — blurring would
                         drop the row out of edit mode and swap the
                         save for the delete mid-click. */
                      onMouseDown={e => e.preventDefault()}
                      onClick={() => setEditingStepId(null)}
                      aria-label={`Save milestone: ${step.label}`}
                      title="Save this milestone"
                      className="goal-cert__verb goal-cert__verb--save goal-cert__verb--on"
                    >
                      <SaveIcon />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onRemoveStep(step.id, step.label)}
                      aria-label={`Delete milestone: ${step.label}`}
                      title="Delete this milestone"
                      className="goal-cert__verb goal-cert__verb--del"
                    >
                      <TrashIcon />
                    </button>
                  )}
                </div>
              );
            })}

            {steps.length === 0 && (
              <div className="goal-cert__note" style={{ marginTop: 4 }}>
                <p>No milestones yet. Add them below — each one is a part of the promise.</p>
              </div>
            )}
          </div>

          {/* The tally — a quiet strip under the ledger. */}
          <div className="goal-cert__tally">
            <span className="goal-cert__pip" aria-hidden />
            <span>
              <b>{done}</b> of {total} milestones closed · the promise stands
            </span>
          </div>

          {/* The add-a-milestone field. */}
          <form onSubmit={onAddStep}>
            <div className="goal-newstep goal-newstep--cert">
              <input
                type="text"
                value={newStep}
                onChange={e => setNewStep(e.target.value)}
                placeholder="Add a milestone…"
                aria-label="New milestone"
              />
              {/* The ৳ column of the ADD row sits exactly where the
                  ledger's ৳ column sits, so a row being written
                  lands in the same column as the rows already
                  there. */}
              <span className="goal-cert__amtbox">
                <span className="goal-cert__cur" aria-hidden>৳</span>
                <input
                  type="number"
                  inputMode="decimal"
                  value={newStepAmount}
                  onChange={e => setNewStepAmount(e.target.value)}
                  placeholder="amount"
                  aria-label="Milestone amount (optional)"
                  className="goal-cert__la goal-cert__la--input"
                />
              </span>
              {/* The BY — the milestone's date, in the same column the
                  ledger's dates sit in. */}
              <span className="goal-cert__datebox">
                <OptionalDateInput
                  value={newStepDate}
                  onChange={e => setNewStepDate(e.target.value)}
                  aria-label="Date for the new milestone (optional)"
                />
              </span>
              <div className="goal-newstep__actions">
                <Button variant="outlined-ghost" type="button" onClick={() => { setNewStep(''); setNewStepAmount(''); setNewStepDate(''); }}>
                  Clear
                </Button>
                <Button variant="outlined-primary" type="submit" disabled={!newStep.trim()}>
                  Add milestone
                </Button>
              </div>
            </div>
          </form>

          {/* ═══ THE ACTIONS ═════════════════════════════════════
              The band reads quiet-LEFT, primary-RIGHT: the quiet
              actions group together on the left, and the paper's
              main command ("Mark done") is held at the far end. */}
          <div className="goal-sheet__foot">
            <Button variant="paper" onClick={() => navigate(`/goals/${goalId}/edit`)}>
              Edit certificate
            </Button>

            {goal.closedAt ? (
              <Button variant="outlined-primary" onClick={onReopenGoal}>Reopen certificate</Button>
            ) : (
              <Button variant="outlined-primary" onClick={onCloseGoal}>Mark done</Button>
            )}
          </div>
        </article>
      ) : (
        /* ═══ THE SHEET ═════════════════════════════════════════ */
        <article
          className="goal-sheet goal-sheet--detail"
          style={{ ['--tone' as string]: tone, ['--stamp' as string]: tone }}
        >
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

          {/* ═══ THE SCHEDULE ═══════════════════════════════════ */}
          <div className="goal-sheet__sect">
            <span className="goal-sheet__sect-k">Schedule</span>
            <span className="goal-sheet__sect-n">
              {total === 0 ? 'Nothing to tick — close it by hand when it is done'
                : total - done === 0 ? 'All closed'
                : `${total - done} remaining`}
            </span>
          </div>

          <div className="goal-steps">
            {steps.map(step => {
              const editing = editingStepId === step.id;
              return (
                <div
                  key={step.id}
                  className={[
                    'goal-step',
                    step.done ? 'is-done' : '',
                    editing ? 'goal-step--editing' : '',
                  ].join(' ')}
                >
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

                  {/* The statement is an editable field — the step is
                      fixed where it is READ, not on another screen. */}
                  <span className="goal-step__labelwrap">
                    <input
                      className="goal-step__label"
                      value={step.label}
                      onChange={e => onEditStep(step.id, { label: e.target.value })}
                      onFocus={() => setEditingStepId(step.id)}
                      onBlur={() => setEditingStepId(null)}
                      aria-label={`Statement of ${step.label}`}
                    />
                    {step.note && <span className="goal-step__note">{step.note}</span>}
                    {step.done && step.doneAt && (
                      <span className="goal-step__note">Closed {fmtDate(step.doneAt)}</span>
                    )}
                  </span>

                  {/* THE BY — the date, the same way the certificate's
                      milestone reads its amount.

                      AT REST it is a FIGURE — "by 4 Mar 2027" —
                      because a sheet prints its facts, it does not
                      show a form field for a date the reader has no
                      reason to type into.

                      BEING EDITED it is a DATE PICKER, because you
                      cannot type a date into a figure.

                      The at-rest figure is a BUTTON, so the row can
                      be reached from the date side too — the same
                      reasoning as the certificate's amount figure.
                      A plain span would be a dead end: the user
                      aims at the date, clicks, and nothing happens.

                      A step with no date shows a quiet "by…" — an
                      empty native date field would show its own
                      "11/11/0011", which reads as a date set in the
                      year one.

                      A NOTE goal's step has NO AMOUNT: the sheet
                      carries no money. */}
                  <span className="goal-step__datebox">
                    {editing ? (
                      <span className="goal-step__datepicker">
                        <OptionalDateInput
                          value={step.dueDate ?? ''}
                          onChange={e => onEditStep(step.id, { dueDate: e.target.value })}
                          onFocus={() => setEditingStepId(step.id)}
                          onBlur={() => setEditingStepId(null)}
                          aria-label={`By when for ${step.label}`}
                        />
                      </span>
                    ) : step.dueDate ? (
                      <button
                        type="button"
                        className="goal-step__date goal-step__date--figure"
                        onClick={() => setEditingStepId(step.id)}
                        title="Edit this step's date"
                        aria-label={`Edit the date for ${step.label}`}
                      >
                        by {fmtDate(step.dueDate)}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="goal-step__date goal-step__date--empty"
                        onClick={() => setEditingStepId(step.id)}
                        aria-label={`Set a date for ${step.label}`}
                        title="Set a date"
                      >
                        by…
                      </button>
                    )}
                  </span>

                  {editing ? (
                    <button
                      type="button"
                      onMouseDown={e => e.preventDefault()}
                      onClick={() => setEditingStepId(null)}
                      aria-label={`Save step: ${step.label}`}
                      title="Save this step"
                      className="goal-step__verb goal-step__verb--save goal-step__verb--on"
                    >
                      <SaveIcon />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onRemoveStep(step.id, step.label)}
                      aria-label={`Delete step: ${step.label}`}
                      title="Delete this step"
                      className="goal-step__verb goal-step__verb--del"
                    >
                      <TrashIcon />
                    </button>
                  )}
                </div>
              );
            })}

            {steps.length === 0 && (
              <div className="goal-sheet__body" style={{ padding: '4px 0 4px' }}>
                <p>
                  Nothing on the schedule yet. Add the steps below — each one is a thing
                  you can tick off.
                </p>
              </div>
            )}
          </div>

          {/* The add-a-step field.

              A step is born with its date if the user writes one here.
              Otherwise the date is a second trip: write the step, then
              reach into the row and set the date. The DATE PICKER sits
              in this row for the same reason the amount sits in the
              certificate's add-row — a row being written lands in the
              same columns as the rows already on the paper. */}
          <form onSubmit={onAddStep}>
            <div className="goal-newstep goal-newstep--sheet">
              <input
                type="text"
                value={newStep}
                onChange={e => setNewStep(e.target.value)}
                placeholder="Add a step…"
                aria-label="New step"
              />
              <span className="goal-newstep__date">
                <OptionalDateInput
                  value={newStepDate}
                  onChange={e => setNewStepDate(e.target.value)}
                  aria-label="Date for the new step (optional)"
                />
              </span>
              <div className="goal-newstep__actions">
                <Button variant="outlined-ghost" type="button" onClick={() => { setNewStep(''); setNewStepAmount(''); setNewStepDate(''); }}>
                  Clear
                </Button>
                <Button variant="outlined-primary" type="submit" disabled={!newStep.trim()}>
                  Add step
                </Button>
              </div>
            </div>
          </form>

          {/* ═══ THE TITLE BLOCK ══════════════════════════════════
              Three facts in the corner. No "Figure" cell — a sheet
              has no money, and a title block with a "None" in it is
              a lie of omission. */}
          <div className="goal-titleblock">
            <div>
              <div className="goal-titleblock__k">Due</div>
              <div className="goal-titleblock__v">
                {goal.targetDate ? fmtDate(goal.targetDate) : '—'}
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
            <Button variant="paper" onClick={() => navigate(`/goals/${goalId}/edit`)}>Edit sheet</Button>

            {/* Close by hand. The escape hatch for a goal with no steps —
                and a way to close a goal whose steps you no longer need. */}
            {goal.closedAt ? (
              <Button variant="outlined-primary" onClick={onReopenGoal}>Reopen sheet</Button>
            ) : (
              <Button variant="outlined-primary" onClick={onCloseGoal}>Mark done</Button>
            )}
          </div>
        </article>
      )}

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
          Removes the {isCert ? 'certificate' : 'sheet'} and its {steps.length} {steps.length === 1 ? 'step' : 'steps'}. Your accounts and transactions are not touched.
        </p>
        <Button variant="outlined-danger" onClick={onDelete}>
          Delete {isCert ? 'certificate' : 'sheet'}
        </Button>
      </section>

      {dialog}
    </div>
  );
}
