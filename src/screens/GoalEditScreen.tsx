/**
 * GoalEditScreen — the sheet, with its blanks open for rewriting.
 *
 * 2026-12-03: the goal detail screen grew an inline "edit" toggle,
 * but a sheet you are rewriting deserves its own screen — the same
 * way the debt slip has its own edit page. This one is the goal's
 * edit page.
 *
 * What it edits:
 *
 *   The DOCUMENT   the title, the body in your own words, the due
 *                  date and the optional figure. These are the
 *                  sheet's own fields — the words ON the paper.
 *
 *   The SCHEDULE   the steps, in place. You can retype a statement,
 *                  remove one, or add one. The tick state is NOT
 *                  editable here: closing a step is a statement
 *                  about what you have DONE, and that belongs on the
 *                  sheet itself where you tick it.
 *
 * What it deliberately does not have: a progress bar. This page is
 * for changing the words, and a bar here invites the reader to think
 * the number is editable. It is not — progress comes from ticking
 * steps, not from typing.
 *
 * The screen is a sheet with an EDITING stamp, the same object as
 * the detail page, so the sheet reads identically whether you are
 * reading it or writing on it.
 */
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useStore } from '../domain/store';
import * as goals from '../domain/goals';
import { Button } from '../components/Button';
import { Field, DateInput } from '../components/Field';
import { useConfirm } from '../components/ConfirmDialog';
import { goalStatus, goalCounts, STATUS_COLOR } from './GoalsListScreen';
import { fmtDate } from '../lib/format';

export function GoalEditScreen() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const state = useStore(s => s.state);
  const update = useStore(s => s.update);
  const showBanner = useStore(s => s.showBanner);
  const { confirm, dialog } = useConfirm();
  const goal = goals.get(state, id!);

  // The document fields.
  const [name, setName] = useState(goal?.name ?? '');
  const [notes, setNotes] = useState(goal?.notes ?? '');
  const [targetDate, setTargetDate] = useState(goal?.targetDate ?? '');

  // The schedule — a local copy, edited as text. The saved version
  // is not touched until Save.
  const [steps, setSteps] = useState<Array<{ id: string; label: string; done: boolean; amount?: number }>>(
    (goal?.steps ?? []).map(s => ({ id: s.id, label: s.label, done: s.done, amount: s.amount })),
  );
  const [newStep, setNewStep] = useState('');

  if (!goal) {
    return (
      <div className="text-muted">
        Goal not found.{' '}
        <button className="underline" onClick={() => navigate('/goals')}>Back to goals</button>
      </div>
    );
  }

  const goalId = goal.id;
  const status = goalStatus(goal);
  const tone = STATUS_COLOR[status];
  const { done, total } = goalCounts(goal);

  // Inline guard — a step's amount, if given, must be positive.
  const amountInvalid = steps.some(s => s.amount != null && s.amount <= 0);

  /** Replace one step's label in the local copy. */
  function editStepLabel(stepId: string, label: string) {
    setSteps(prev => prev.map(s => (s.id === stepId ? { ...s, label } : s)));
  }

  /** Replace one step's amount in the local copy. */
  function editStepAmount(stepId: string, amount: string) {
    setSteps(prev => prev.map(s => (s.id === stepId ? { ...s, amount: amount.trim() ? Number(amount) : undefined } : s)));
  }

  /** Drop a step from the local copy. */
  function dropStep(stepId: string) {
    setSteps(prev => prev.filter(s => s.id !== stepId));
  }

  /** Append a new, unticked step to the local copy. */
  function pushStep() {
    if (!newStep.trim()) return;
    setSteps(prev => [
      ...prev,
      { id: `new-${prev.length}-${prev.map(s => s.id).join('').length}`, label: newStep.trim(), done: false },
    ]);
    setNewStep('');
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      showBanner({
        what: 'Title is required',
        why: 'A sheet without a title cannot be found again.',
        fix: 'Enter a title (e.g. "Save for a laptop").',
      });
      return;
    }
    if (amountInvalid) {
      showBanner({
        what: 'Amounts must be greater than zero',
        why: 'Zero or negative amounts make no sense.',
        fix: 'Enter a positive number, or clear the field.',
      });
      return;
    }

    try {
      // The document fields first.
      update(s => goals.update(s, goalId, {
        name: name.trim(),
        notes: notes.trim() || undefined,
        targetDate: targetDate || undefined,
      }));

      // Then the schedule. The steps are edited through the step
      // operations, so a step is never half-edited: a retitled step
      // is a remove-and-add, and a dropped step is a remove.
      update(s => {
        let next = s;
        const live = goals.get(next, goalId);
        if (!live) return next;

        // Remove every step the user dropped, and every step whose
        // label or amount they changed.
        const kept = new Set(steps.map(s => s.id));
        for (const liveStep of live.steps ?? []) {
          if (!kept.has(liveStep.id)) {
            next = goals.removeStep(next, goalId, liveStep.id);
          }
        }

        // Add back anything new, and re-add any step whose label or
        // amount changed. The tick state is preserved by carrying
        // `done` across — a step the user already ticked must not
        // silently reopen because they retyped its wording.
        for (const draft of steps) {
          if (draft.id.startsWith('new-')) {
            next = goals.addStep(next, goalId, { label: draft.label, amount: draft.amount });
            continue;
          }
          const liveStep = (goals.get(next, goalId)?.steps ?? []).find(s => s.id === draft.id);
          if (!liveStep) continue;
          if (liveStep.label !== draft.label || (liveStep.amount ?? undefined) !== (draft.amount ?? undefined)) {
            next = goals.removeStep(next, goalId, liveStep.id);
            next = goals.addStep(next, goalId, { label: draft.label, amount: draft.amount });
            // Re-apply the tick, since a fresh step starts unticked.
            if (draft.done) {
              const added = (goals.get(next, goalId)?.steps ?? []).slice(-1)[0];
              if (added) next = goals.toggleStep(next, goalId, added.id);
            }
          }
        }
        return next;
      });

      showBanner({
        kind: 'success',
        what: 'Sheet updated',
        why: 'Your changes are saved.',
        fix: 'Tick the steps you have done on the sheet itself.',
      });
      navigate(`/goals/${goalId}`);
    } catch (err) {
      showBanner({ what: 'Could not update sheet', why: (err as Error).message, fix: 'Try again.' });
    }
  }

  async function onDelete() {
    const ok = await confirm({
      title: 'Delete this sheet?',
      body: `The sheet and its ${total} ${total === 1 ? 'step' : 'steps'} will be removed. This cannot be undone.`,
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
      {/* The back-link goes to the SHEET, not the list — the user came
          here from the sheet to change it. */}
      <div>
        <Link to={`/goals/${goal.id}`} className="text-muted t-13 hover:text-ink transition">
          {'←'} {goal.name}
        </Link>
      </div>

      {/* ═══ THE SHEET, UNDER AN EDITING STAMP ═══════════════ */}
      <article className="goal-sheet goal-sheet--detail" style={{ ['--tone' as string]: tone, ['--stamp' as string]: tone }}>
        {/* The clip — the sheet is a note pinned up, not a stub. */}
        <span className="goal-sheet__clip" aria-hidden><i /></span>

        <div className="goal-sheet__head">
          <div style={{ minWidth: 0 }}>
            <div className="goal-sheet__serial">
              Editing · opened {fmtDate(goal.createdAt)}
            </div>
            <h1 className="goal-sheet__title" style={{ marginTop: 6 }}>
              Change the sheet
            </h1>
          </div>
          <span className="goal-sheet__stamp">Editing</span>
        </div>

        <form onSubmit={onSubmit}>
          {/* ── The document. ── */}
          <div className="goal-sheet__sect">
            <span className="goal-sheet__sect-k">The document</span>
            <span className="goal-sheet__sect-n">The words on the sheet</span>
          </div>

          <div className="goal-sheet__body" style={{ paddingTop: 18 }}>
            <div className="flex flex-col gap-1.5">
              <label className="label" htmlFor="goal-edit-title">Title</label>
              <input
                id="goal-edit-title"
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Read 12 books this year"
                autoFocus
                className="w-full bg-transparent border-0 border-b border-divider text-ink font-bold t-22 tracking-tight px-0 py-2 focus:outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="goal-sheet__body">
            <div className="flex flex-col gap-1.5">
              <label className="label" htmlFor="goal-edit-notes">The plan, in your words (optional)</label>
              <textarea
                id="goal-edit-notes"
                value={notes}
                onChange={e => setNotes(e.target.value)}
                rows={4}
                placeholder="Why this matters, what you want to happen…"
                className="w-full bg-transparent border-0 border-b border-divider text-ink t-13 px-0 py-2 focus:outline-none focus:border-primary resize-y"
              />
            </div>
          </div>

          {/* ── The schedule. ── */}
          <div className="goal-sheet__sect">
            <span className="goal-sheet__sect-k">Schedule</span>
            <span className="goal-sheet__sect-n">
              {done} of {total} closed — tick them on the sheet
            </span>
          </div>

          <div className="goal-steps">
            {steps.map((draft, n) => (
              <div key={draft.id} className="goal-step" style={{ gridTemplateColumns: 'minmax(0, 1fr) 108px auto' }}>
                <input
                  type="text"
                  value={draft.label}
                  onChange={e => editStepLabel(draft.id, e.target.value)}
                  placeholder={`Step ${n + 1}`}
                  aria-label={`Step ${n + 1} statement`}
                  className="w-full bg-transparent border-0 border-b border-divider text-ink t-13 px-0 py-1 focus:outline-none focus:border-primary"
                />
                <input
                  type="number"
                  inputMode="decimal"
                  value={draft.amount ?? ''}
                  onChange={e => editStepAmount(draft.id, e.target.value)}
                  placeholder="৳ amount"
                  aria-label={`Step ${n + 1} amount (optional)`}
                  className="w-full bg-transparent border-0 border-b border-divider text-muted t-12 text-right px-0 py-1 focus:outline-none focus:border-primary tabular"
                />
                <button
                  type="button"
                  className="goal-step__drop"
                  onClick={() => dropStep(draft.id)}
                  aria-label={`Remove step ${n + 1}`}
                  title="Remove step"
                >
                  {'×'}
                </button>
              </div>
            ))}

            {steps.length === 0 && (
              <div className="goal-sheet__body" style={{ paddingBottom: 4 }}>
                <p>No steps on the sheet. Add one below, or leave it empty — a goal can be a title on its own.</p>
              </div>
            )}
          </div>

          <div className="goal-newstep" style={{ gridTemplateColumns: 'minmax(0, 1fr) auto' }}>
            <input
              type="text"
              value={newStep}
              onChange={e => setNewStep(e.target.value)}
              placeholder="Add a step…"
              aria-label="New step"
            />
            <div className="goal-newstep__actions">
              <Button variant="outlined-ghost" type="button" onClick={pushStep} disabled={!newStep.trim()}>
                Add step
              </Button>
            </div>
          </div>

          {/* ── The title block: the due date. ── */}
          <div className="goal-sheet__sect">
            <span className="goal-sheet__sect-k">Title block</span>
            <span className="goal-sheet__sect-n">The notes in the corner</span>
          </div>

          <div className="goal-sheet__editfields" style={{ paddingBottom: 4 }}>
            <Field label="Due date (optional)" hint="When the plan should be done by.">
              <DateInput type="date" value={targetDate} onChange={e => setTargetDate(e.target.value)} />
            </Field>
          </div>

          <div className="goal-sheet__foot">
            <Button variant="outlined-ghost" type="button" onClick={() => navigate(`/goals/${goal.id}`)}>Cancel</Button>
            <Button variant="outlined-primary" type="submit" disabled={!name.trim() || amountInvalid}>
              Save changes
            </Button>
          </div>
        </form>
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
          Removes the sheet and its {total} {total === 1 ? 'step' : 'steps'}. Your accounts and transactions are not touched.
        </p>
        <Button variant="outlined-danger" onClick={onDelete}>Delete sheet</Button>
      </section>

      {dialog}
    </div>
  );
}
