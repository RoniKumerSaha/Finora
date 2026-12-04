/**
 * GoalEditScreen — the paper, with its blanks open for rewriting.
 *
 * 2026-12-03: the goal detail screen grew an inline "edit" toggle,
 * but a paper you are rewriting deserves its own screen — the same
 * way the debt slip has its own edit page. This one is the goal's
 * edit page.
 *
 * 2026-12-04 ("two kinds of paper"): the goal is either a NOTE
 * (a sheet) or a PROMISE with a number and a date (a certificate).
 * This screen edits the TARGET too — and the kind of paper is read
 * off the `target`. So this screen carries the SAME kind picker as
 * the Add screen: picking one shows that paper's form, and the
 * target field is present only on a certificate.
 *
 * What it edits:
 *
 *   The DOCUMENT   the title, the body in your own words, the due
 *                  date and the optional target. These are the
 *                  paper's own fields — the words ON the paper.
 *
 *   The SCHEDULE   the steps, in place. You can retype a statement,
 *                  remove one, or add one. The tick state is NOT
 *                  editable here: closing a step is a statement
 *                  about what you have DONE, and that belongs on the
 *                  paper itself where you tick it.
 *
 * A NOTE goal's steps have NO amount — a sheet carries no money. The
 * ৳ belongs to the certificate.
 *
 * What it deliberately does not have: a progress bar. This page is
 * for changing the words, and a bar here invites the reader to think
 * the number is editable. It is not — progress comes from ticking
 * steps, not from typing.
 *
 * The screen is a paper with an EDITING stamp, the same object as
 * the detail page, so it reads identically whether you are reading
 * it or writing on it.
 */
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useStore } from '../domain/store';
import * as goals from '../domain/goals';
import { Button } from '../components/Button';
import { Field, OptionalDateInput } from '../components/Field';
import { useConfirm } from '../components/ConfirmDialog';
import { goalStatus, goalCounts, STATUS_COLOR } from './GoalsListScreen';
import { fmtDate } from '../lib/format';
import { isPositiveMoney } from '../lib/validation';

/** The two kinds of paper the user can write on. */
type Kind = 'sheet' | 'certificate';

const KINDS: Array<{ id: Kind; name: string; sub: string; tone: string }> = [
  { id: 'sheet', name: 'Sheet', sub: 'A note with a checklist', tone: 'var(--info)' },
  { id: 'certificate', name: 'Certificate', sub: 'A promise with an amount', tone: 'var(--accent)' },
];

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
  const [target, setTarget] = useState(goal?.target != null ? String(goal.target) : '');
  const [targetDate, setTargetDate] = useState(goal?.targetDate ?? '');

  // WHICH PAPER. The kind the goal is ALREADY printed on — a target
  // makes it a certificate, no target makes it a sheet. The picker
  // starts on that kind and can move it.
  const [kind, setKind] = useState<Kind>(goal?.target != null && goal.target > 0 ? 'certificate' : 'sheet');

  // The schedule — a local copy, edited as text. The saved version
  // is not touched until Save.
  const [steps, setSteps] = useState<Array<{ id: string; label: string; done: boolean; amount?: number; dueDate?: string }>>(
    (goal?.steps ?? []).map(s => ({ id: s.id, label: s.label, done: s.done, amount: s.amount, dueDate: s.dueDate })),
  );
  const [newStep, setNewStep] = useState('');
  // The new row's date and amount, so a step can be born with both
  // — the same way the paper's own add row works.
  const [newStepDate, setNewStepDate] = useState('');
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
  const status = goalStatus(goal);
  const tone = STATUS_COLOR[status];
  const { done, total } = goalCounts(goal);

  // THE KIND, as the user has it. The target field follows it: it
  // is present on a certificate and absent on a sheet.
  const willBeCert = kind === 'certificate';

  // Inline guard — a step's amount, if given, must be positive.
  const amountInvalid = steps.some(s => s.amount != null && s.amount <= 0);

  /**
   * Switching paper.
   *
   * The words are the user's words whichever paper they end up on,
   * so the schedule is carried over. But the AMOUNTS are dropped
   * when leaving a certificate: a sheet carries no money, and a
   * hidden ৳ on a sheet's step would be a number waiting to
   * reappear on the wrong paper.
   */
  function onPickKind(next: Kind) {
    if (next === kind) return;
    if (next === 'sheet') {
      setSteps(prev => prev.map(s => ({ ...s, amount: undefined })));
      setTarget('');
    } else {
      setTarget(prev => (prev.trim() ? prev : ''));
    }
    setKind(next);
  }

  /** Replace one step's label in the local copy. */
  function editStepLabel(stepId: string, label: string) {
    setSteps(prev => prev.map(s => (s.id === stepId ? { ...s, label } : s)));
  }

  /** Replace one step's amount in the local copy. */
  function editStepAmount(stepId: string, amount: string) {
    setSteps(prev => prev.map(s => (s.id === stepId ? { ...s, amount: amount.trim() ? Number(amount) : undefined } : s)));
  }

  /** Replace one step's date in the local copy. */
  function editStepDate(stepId: string, dueDate: string) {
    setSteps(prev => prev.map(s => (s.id === stepId ? { ...s, dueDate: dueDate || undefined } : s)));
  }

  /** Drop a step from the local copy. */
  function dropStep(stepId: string) {
    setSteps(prev => prev.filter(s => s.id !== stepId));
  }

  /** Append a new, unticked step to the local copy. */
  function pushStep() {
    if (!newStep.trim()) return;
    const amount = Number(newStepAmount);
    setSteps(prev => [
      ...prev,
      {
        id: `new-${prev.length}-${prev.map(s => s.id).join('').length}`,
        label: newStep.trim(),
        done: false,
        amount: willBeCert && newStepAmount.trim() && amount > 0 ? amount : undefined,
        dueDate: newStepDate || undefined,
      },
    ]);
    setNewStep('');
    setNewStepAmount('');
    setNewStepDate('');
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      showBanner({
        what: 'Title is required',
        why: 'A goal without a title cannot be found again.',
        fix: 'Enter a title (e.g. "Save for a laptop").',
      });
      return;
    }
    if (willBeCert && !isPositiveMoney(target)) {
      showBanner({
        what: 'The target must be greater than zero',
        why: 'A certificate promises a figure, and zero is not one.',
        fix: 'Enter a positive number, or switch to a sheet.',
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
      // The document fields first — including the target, which is
      // what decides the kind of paper this goal is printed on.
      update(s => goals.update(s, goalId, {
        name: name.trim(),
        notes: notes.trim() || undefined,
        // A SHEET carries no target at all — the field is not even on
        // its form. A CERTIFICATE always does.
        target: willBeCert ? Number(target) : undefined,
        targetDate: targetDate || undefined,
      }));

      // Then the schedule. The steps are edited through the step
      // operations, so a step is never half-edited: a retyped step
      // is edited IN PLACE — keeping its id and its tick state — and
      // a dropped step is a remove.
      update(s => {
        let next = s;
        const live = goals.get(next, goalId);
        if (!live) return next;

        // Remove every step the user dropped.
        const kept = new Set(steps.map(s => s.id));
        for (const liveStep of live.steps ?? []) {
          if (!kept.has(liveStep.id)) {
            next = goals.removeStep(next, goalId, liveStep.id);
          }
        }

        // Add back anything new, and edit in place anything whose
        // wording, amount or date changed. Editing in place keeps the
        // step's id and its tick — a step the user already ticked
        // must not silently reopen because they retyped it.
        //
        // A SHEET carries no money, so a sheet's steps carry no
        // amount — whatever the draft holds, the saved step has none.
        // A step's DATE, though, belongs to both papers: it is the
        // "by…" on a sheet and the deadline on a certificate.
        for (const draft of steps) {
          const amount = willBeCert ? draft.amount : undefined;
          if (draft.id.startsWith('new-')) {
            next = goals.addStep(next, goalId, { label: draft.label, amount, dueDate: draft.dueDate });
            continue;
          }
          const liveStep = (goals.get(next, goalId)?.steps ?? []).find(s => s.id === draft.id);
          if (!liveStep) continue;
          if (
            liveStep.label !== draft.label
            || (liveStep.amount ?? undefined) !== (amount ?? undefined)
            || (liveStep.dueDate ?? undefined) !== (draft.dueDate ?? undefined)
          ) {
            next = goals.editStep(next, goalId, draft.id, {
              label: draft.label,
              amount,
              dueDate: draft.dueDate,
            });
          }
        }
        return next;
      });

      showBanner({
        kind: 'success',
        what: 'Goal updated',
        why: 'Your changes are saved.',
        fix: 'Tick the steps you have done on the goal itself.',
      });
      navigate(`/goals/${goalId}`);
    } catch (err) {
      showBanner({ what: 'Could not update goal', why: (err as Error).message, fix: 'Try again.' });
    }
  }

  async function onDelete() {
    const ok = await confirm({
      title: willBeCert ? 'Delete this certificate?' : 'Delete this sheet?',
      body: `The paper and its ${total} ${total === 1 ? 'step' : 'steps'} will be removed. This cannot be undone.`,
      confirmLabel: willBeCert ? 'Delete certificate' : 'Delete sheet',
      danger: true,
    });
    if (!ok) return;
    update(s => goals.remove(s, goalId));
    showBanner({
      kind: 'success',
      what: willBeCert ? 'Certificate deleted' : 'Sheet deleted',
      why: 'The paper and its schedule are gone.',
      fix: 'Your accounts and transactions were not touched.',
    });
    navigate('/goals');
  }

  return (
    <div className="goal-page">
      {/* The back-link goes to the PAPER, not the list — the user came
          here from the paper to change it. */}
      <div>
        <Link to={`/goals/${goal.id}`} className="text-muted t-13 hover:text-ink transition">
          {'←'} {goal.name}
        </Link>
      </div>

      {/* ═══ THE PAPER, UNDER AN EDITING STAMP ═══════════════ */}
      <article className="goal-sheet goal-sheet--detail" style={{ ['--tone' as string]: tone, ['--stamp' as string]: tone }}>
        <div className="goal-sheet__head">
          <div style={{ minWidth: 0 }}>
            <div className="goal-sheet__serial">
              Editing · opened {fmtDate(goal.createdAt)}
            </div>
            <h1 className="goal-sheet__title" style={{ marginTop: 6 }}>
              Change the goal
            </h1>
          </div>
          <span className="goal-sheet__stamp">Editing</span>
        </div>

        <form onSubmit={onSubmit}>
          {/* ── WHICH PAPER. The same strip the Add screen uses, so
              the two agree on what a sheet and a certificate are. ── */}
          <div className="goal-sheet__body" style={{ paddingTop: 18 }}>
            <div className="flex flex-col gap-1.5">
              <span className="label">What kind of goal is this?</span>
              <div className="typepick typepick--goal" role="radiogroup" aria-label="Kind of goal">
                {KINDS.map(k => (
                  <button
                    key={k.id}
                    type="button"
                    role="radio"
                    aria-checked={kind === k.id}
                    className="typeopt"
                    style={{ ['--tone' as string]: k.tone }}
                    onClick={() => onPickKind(k.id)}
                  >
                    <span className="tt">{k.name}</span>
                    <span className="ts">{k.sub}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* ── The document. ── */}
          <div className="goal-sheet__sect">
            <span className="goal-sheet__sect-k">The document</span>
            <span className="goal-sheet__sect-n">The words on the paper</span>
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

          {/* ── The target. CERTIFICATES ONLY.

              A sheet has no money, so it has no target field and no
              sentence about one. The field is simply not on the
              form — which is clearer than a field the user is told
              to leave alone. */}
          {willBeCert && (
            <div className="goal-sheet__body">
              <div className="flex flex-col gap-1.5">
                <label className="label" htmlFor="goal-edit-target">Target</label>
                <input
                  id="goal-edit-target"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  value={target}
                  onChange={e => setTarget(e.target.value)}
                  placeholder="৳ 300,000"
                  className="w-full bg-transparent border-0 border-b border-divider text-ink t-13 px-0 py-2 focus:outline-none focus:border-primary tabular"
                />
                <p className="t-10 text-muted-2 leading-relaxed">
                  The figure you are <b className="text-ink">promising</b>. The app states it — it does
                  not track what you have put away.
                </p>
              </div>
            </div>
          )}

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
            <span className="goal-sheet__sect-k">{willBeCert ? 'Milestones' : 'Schedule'}</span>
            <span className="goal-sheet__sect-n">
              {done} of {total} closed — tick them on the paper
            </span>
          </div>

          <div className="goal-steps">
            {steps.map((draft, n) => (
              <div
                key={draft.id}
                className="goal-draft"
                style={willBeCert
                  ? { gridTemplateColumns: 'minmax(0, 1fr) 108px 116px auto' }
                  : { gridTemplateColumns: 'minmax(0, 1fr) 116px auto' }}
              >
                <input
                  type="text"
                  value={draft.label}
                  onChange={e => editStepLabel(draft.id, e.target.value)}
                  placeholder={`${willBeCert ? 'Milestone' : 'Step'} ${n + 1}`}
                  aria-label={`${willBeCert ? 'Milestone' : 'Step'} ${n + 1} statement`}
                />
                {/* The amount only exists on a CERTIFICATE. A sheet
                    carries no money.

                    The ৳ sits IMMEDIATELY left of the figure, the way
                    the Event Plan's line items read — ৳30,000, not
                    ৳      30,000. A bare number in a column of bare
                    numbers is a number with no unit, and the unit is
                    the whole point of a certificate. */}
                {willBeCert && (
                  <span className="goal-draft__amtbox">
                    <span className="goal-draft__cur" aria-hidden>৳</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      value={draft.amount ?? ''}
                      onChange={e => editStepAmount(draft.id, e.target.value)}
                      placeholder="amount"
                      aria-label={`Milestone ${n + 1} amount (optional)`}
                      className="goal-draft__amt"
                    />
                  </span>
                )}
                {/* The BY — a step's date, on BOTH papers. It is the
                    "by…" on a sheet and the deadline on a
                    certificate, so it belongs here on either. */}
                <span className="goal-draft__date">
                  <OptionalDateInput
                    value={draft.dueDate ?? ''}
                    onChange={e => editStepDate(draft.id, e.target.value)}
                    aria-label={`${willBeCert ? 'Milestone' : 'Step'} ${n + 1} date (optional)`}
                  />
                </span>
                <button
                  type="button"
                  className="goal-step__verb goal-step__verb--del goal-step__verb--on"
                  onClick={() => dropStep(draft.id)}
                  aria-label={`Remove ${willBeCert ? 'milestone' : 'step'} ${n + 1}`}
                  title={`Remove ${willBeCert ? 'milestone' : 'step'}`}
                >
                  {'×'}
                </button>
              </div>
            ))}

            {steps.length === 0 && (
              <div className="goal-sheet__body" style={{ paddingBottom: 4 }}>
                <p>No steps on the paper. Add one below, or leave it empty — a goal can be a title on its own.</p>
              </div>
            )}
          </div>

          {/* The add row carries the SAME columns as the rows above
              it — statement, amount, date. A step written here can
              be born with its ৳ and its date, so it does not have to
              be filled in afterwards. */}
          <div
            className="goal-newstep"
            style={willBeCert
              ? { gridTemplateColumns: 'minmax(0, 1fr) 108px 116px' }
              : { gridTemplateColumns: 'minmax(0, 1fr) 116px' }}
          >
            <input
              type="text"
              value={newStep}
              onChange={e => setNewStep(e.target.value)}
              placeholder={willBeCert ? 'Add a milestone…' : 'Add a step…'}
              aria-label={willBeCert ? 'New milestone' : 'New step'}
            />
            {willBeCert && (
              <span className="goal-draft__amtbox">
                <span className="goal-draft__cur" aria-hidden>৳</span>
                <input
                  type="number"
                  inputMode="decimal"
                  value={newStepAmount}
                  onChange={e => setNewStepAmount(e.target.value)}
                  placeholder="amount"
                  aria-label="New milestone amount (optional)"
                  className="goal-draft__amt"
                />
              </span>
            )}
            <span className="goal-draft__date">
              <OptionalDateInput
                value={newStepDate}
                onChange={e => setNewStepDate(e.target.value)}
                aria-label="New step date (optional)"
              />
            </span>
            <div className="goal-newstep__actions">
              <Button variant="outlined-ghost" type="button" onClick={pushStep} disabled={!newStep.trim()}>
                {willBeCert ? 'Add milestone' : 'Add step'}
              </Button>
            </div>
          </div>

          {/* ── The title block: the due date. ── */}
          <div className="goal-sheet__sect">
            <span className="goal-sheet__sect-k">Title block</span>
            <span className="goal-sheet__sect-n">The notes in the corner</span>
          </div>

          <div className="goal-sheet__editfields" style={{ paddingBottom: 4 }}>
            <Field label="Due date (optional)" hint="When the goal should be done by.">
              <OptionalDateInput value={targetDate} onChange={e => setTargetDate(e.target.value)} emptyLabel="by…" />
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
          Removes the paper and its {total} {total === 1 ? 'step' : 'steps'}. Your accounts and transactions are not touched.
        </p>
        <Button variant="outlined-danger" onClick={onDelete}>
          Delete {willBeCert ? 'certificate' : 'sheet'}
        </Button>
      </section>

      {dialog}
    </div>
  );
}
