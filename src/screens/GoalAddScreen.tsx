/**
 * GoalAddScreen — a new goal, with its blanks still open.
 *
 * 2026-12-04 redesign ("two kinds of paper"): a goal is either a
 * NOTE you wrote yourself, or a PROMISE with a number and a date.
 * Goals prints two kinds of paper — a **sheet** for the note, a
 * **certificate** for the promise.
 *
 * So this screen asks which paper the user is writing, and then
 * shows THAT paper's form:
 *
 *   SHEET       the note, and the schedule of steps to tick off.
 *               No money anywhere — a step on a sheet is a thing to
 *               DO, not a thing to buy.
 *
 *   CERTIFICATE the promise: an amount, a deadline, and the
 *               milestones that make it up. Each milestone carries
 *               its own ৳, because a milestone is a PART of the
 *               promise.
 *
 * The kind is still DERIVED from the target — there is no stored
 * `kind` on the goal, and nothing to fall out of step with the
 * number. But the user no longer has to infer it: they say which
 * paper they are writing, and the screen holds them to it. Picking
 * CERTIFICATE means a target, and the target field is there;
 * picking SHEET means the target field is not there at all.
 *
 * A NOTE goal's steps have NO amount. The sheet carries no money:
 * a step on a sheet is a thing to DO, not a thing to buy. The ৳
 * belongs to the certificate, where the promise is money and the
 * milestones are its parts.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../domain/store';
import * as goals from '../domain/goals';
import { Button } from '../components/Button';
import { Field, OptionalDateInput } from '../components/Field';
import { isPositiveMoney } from '../lib/validation';

/** One row of the in-progress schedule. */
interface DraftStep {
  key: number;
  label: string;
  amount: string;
  /** The step's date — the "by…" on a sheet, the deadline on a
      certificate. It belongs to both papers. */
  dueDate: string;
}

/** The two kinds of paper the user can write on. */
type Kind = 'sheet' | 'certificate';

const KINDS: Array<{ id: Kind; name: string; sub: string; tone: string }> = [
  { id: 'sheet', name: 'Sheet', sub: 'A note with a checklist', tone: 'var(--info)' },
  { id: 'certificate', name: 'Certificate', sub: 'A promise with an amount', tone: 'var(--accent)' },
];

export function GoalAddScreen() {
  const navigate = useNavigate();
  const update = useStore(s => s.update);
  const showBanner = useStore(s => s.showBanner);

  // WHICH PAPER. The user says; the screen follows.
  const [kind, setKind] = useState<Kind>('sheet');

  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [target, setTarget] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [drafts, setDrafts] = useState<DraftStep[]>([{ key: 1, label: '', amount: '', dueDate: '' }]);
  const [nextKey, setNextKey] = useState(2);

  const willBeCert = kind === 'certificate';

  // Inline guard — a step's amount, if given, must be positive. An
  // EMPTY amount is valid: most milestones have none.
  const amountInvalid = drafts.some(d => d.amount.trim() !== '' && !isPositiveMoney(d.amount));

  // The target's own guard — on a CERTIFICATE it must be a positive
  // figure. A certificate without an amount is not a certificate.
  const targetInvalid = willBeCert && !isPositiveMoney(target);

  const writtenSteps = drafts.filter(d => d.label.trim());

  /**
   * Switching paper.
   *
   * The drafts are carried over, because the user's words are the
   * user's words whichever paper they end up on. But the AMOUNTS are
   * dropped when leaving a certificate: a sheet has no money, and
   * keeping a hidden ৳ on a sheet's step would be a number waiting
   * to reappear on the wrong paper.
   */
  function onPickKind(next: Kind) {
    if (next === kind) return;
    if (next === 'sheet') {
      setDrafts(prev => prev.map(d => ({ ...d, amount: '' })));
    } else {
      setTarget(prev => (prev.trim() ? prev : ''));
    }
    setKind(next);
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
    if (targetInvalid) {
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
      update(s => goals.add(s, {
        name,
        notes,
        // A SHEET carries no target at all — the field is not even
        // on its form. A CERTIFICATE always does.
        target: willBeCert ? Number(target) : undefined,
        targetDate: targetDate || undefined,
        steps: writtenSteps.map(d => ({
          label: d.label,
          amount: willBeCert && d.amount.trim() ? Number(d.amount) : undefined,
          dueDate: d.dueDate || undefined,
        })),
      }));
      navigate('/goals');
    } catch (err) {
      showBanner({ what: 'Could not create goal', why: (err as Error).message, fix: 'Try again.' });
    }
  }

  return (
    <form onSubmit={onSubmit} className="goal-page">
      <div>
        <button
          type="button"
          onClick={() => navigate('/goals')}
          className="text-muted t-13 hover:text-ink transition"
        >{'←'} Goals</button>
      </div>

      {/* ═══ THE PAPER, WITH ITS BLANKS OPEN ═══════════════════ */}
      <article
        className={willBeCert ? 'goal-cert goal-cert--detail' : 'goal-sheet goal-sheet--detail'}
        style={{
          ['--tone' as string]: willBeCert ? 'var(--accent)' : 'var(--info)',
          ['--wash' as string]: willBeCert ? 'var(--accent)' : 'var(--info)',
          ['--stamp' as string]: willBeCert ? 'var(--accent)' : 'var(--info)',
        }}
      >
        <div className="goal-sheet__head">
          <div style={{ minWidth: 0 }}>
            <div className="goal-sheet__serial">New goal</div>
            <h1 className="goal-sheet__title" style={{ marginTop: 6 }}>
              What are you doing?
            </h1>
          </div>
          <span className="goal-sheet__stamp">Draft</span>
        </div>

        {/* ═══ WHICH PAPER ═══════════════════════════════════════
            Two strips, the way the Investment screen picks its
            instrument. The chosen one takes its own tone, so the
            paper says what it is before the reader reads a word of
            it. */}
        <div className="goal-sheet__body" style={{ paddingTop: 20 }}>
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

        {/* ── The title. The one thing you always know. ── */}
        <div className="goal-sheet__body">
          <div className="flex flex-col gap-1.5">
            <label className="label" htmlFor="goal-title">Title</label>
            <input
              id="goal-title"
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder={willBeCert ? 'Emergency fund — 6 months' : 'Read 12 books this year'}
              autoFocus
              className="w-full bg-transparent border-0 border-b border-divider text-ink font-bold t-22 tracking-tight px-0 py-2 focus:outline-none focus:border-primary"
            />
          </div>
        </div>

        {/* ── The promise. CERTIFICATES ONLY.

            A sheet has no money, so it has no target field and no
            sentence about one. The field is simply not on the
            form — which is clearer than a field the user is told
            to leave alone. */}
        {willBeCert && (
          <div className="goal-sheet__body">
            <div className="flex flex-col gap-1.5">
              <label className="label" htmlFor="goal-target">Target</label>
              <input
                id="goal-target"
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

        {/* ── The plan, in your words. ── */}
        <div className="goal-sheet__body">
          <div className="flex flex-col gap-1.5">
            <label className="label" htmlFor="goal-notes">The plan, in your words (optional)</label>
            <textarea
              id="goal-notes"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              rows={3}
              placeholder="Why this matters, what you want to happen…"
              className="w-full bg-transparent border-0 border-b border-divider text-ink t-13 px-0 py-2 focus:outline-none focus:border-primary resize-y"
            />
          </div>
        </div>

        {/* ── The scale. It grows with the schedule.

            With no steps written yet there is nothing to measure,
            so the scale is not drawn at all — an empty bar with
            one grey cell reads as a broken widget, not as a
            blank. It appears the moment there is a row to
            measure. ── */}
        {writtenSteps.length > 0 && (
          <>
            <div className="goal-scale" aria-hidden>
              {writtenSteps.map((_, n) => (
                <i key={n} />
              ))}
            </div>
            <div className="goal-legend">
              <span className="goal-legend__k">{willBeCert ? 'Milestones' : 'Steps to close'}</span>
              <span className="goal-legend__v">
                0 <span>of {writtenSteps.length}</span>
              </span>
            </div>
          </>
        )}

        {/* ── The schedule. ── */}
        <div className="goal-sheet__sect">
          <span className="goal-sheet__sect-k">{willBeCert ? 'Milestones' : 'Schedule'}</span>
          <span className="goal-sheet__sect-n">Optional — add them later too</span>
        </div>

        <div className="goal-steps">
          {drafts.map(draft => (
            <div
              key={draft.key}
              className="goal-draft"
              style={willBeCert
                ? { gridTemplateColumns: 'minmax(0, 1fr) 108px 116px' }
                : { gridTemplateColumns: 'minmax(0, 1fr) 116px' }}
            >
              <input
                type="text"
                value={draft.label}
                onChange={e => setDrafts(prev => prev.map(d => d.key === draft.key ? { ...d, label: e.target.value } : d))}
                placeholder={willBeCert ? 'A part of the promise' : 'A thing you can tick off'}
                aria-label={`${willBeCert ? 'Milestone' : 'Step'} ${draft.key} statement`}
              />
              {/* The amount only exists on a CERTIFICATE. A sheet
                  carries no money, so a step on a sheet is a thing
                  to do, not a thing to buy.

                  The ৳ sits immediately left of the figure, the way
                  the Event Plan's line items read. */}
              {willBeCert && (
                <span className="goal-draft__amtbox">
                  <span className="goal-draft__cur" aria-hidden>৳</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={draft.amount}
                    onChange={e => setDrafts(prev => prev.map(d => d.key === draft.key ? { ...d, amount: e.target.value } : d))}
                    placeholder="amount"
                    aria-label={`Milestone ${draft.key} amount (optional)`}
                    className="goal-draft__amt"
                  />
                </span>
              )}
              {/* The BY — a step's date, on BOTH papers. */}
              <span className="goal-draft__date">
                <OptionalDateInput
                  value={draft.dueDate}
                  onChange={e => setDrafts(prev => prev.map(d => d.key === draft.key ? { ...d, dueDate: e.target.value } : d))}
                  aria-label={`${willBeCert ? 'Milestone' : 'Step'} ${draft.key} date (optional)`}
                />
              </span>
            </div>
          ))}
        </div>

        {/* "+ Add another step" belongs with the schedule, not down
            at the sheet's foot — it acts on the rows above it. */}
        <div className="goal-newstep" style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
          <div className="goal-newstep__actions">
            <Button
              variant="outlined-ghost"
              type="button"
              onClick={() => { setDrafts(prev => [...prev, { key: nextKey, label: '', amount: '', dueDate: '' }]); setNextKey(k => k + 1); }}
            >
              {willBeCert ? '+ Add another milestone' : '+ Add another step'}
            </Button>
          </div>
        </div>

        {/* ── The blank for the date. ── */}
        <div className="goal-sheet__editfields" style={{ paddingBottom: 4 }}>
          <Field label="Due date (optional)" hint="When the goal should be done by.">
            <OptionalDateInput value={targetDate} onChange={e => setTargetDate(e.target.value)} emptyLabel="by…" />
          </Field>
        </div>

        <div className="goal-sheet__foot">
          <Button variant="outlined-ghost" type="button" onClick={() => navigate('/goals')}>Cancel</Button>
          <Button variant="outlined-primary" type="submit" disabled={!name.trim() || amountInvalid || targetInvalid}>
            Create {willBeCert ? 'certificate' : 'sheet'}
          </Button>
        </div>
      </article>
    </form>
  );
}
