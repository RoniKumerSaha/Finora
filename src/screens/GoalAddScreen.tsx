/**
 * GoalAddScreen — a new sheet, with its blanks still open.
 *
 * 2026-12-03 redesign (variant 4, "the blueprint"): this screen used
 * to be a financial slip — the target amount was the headline, the
 * name and date were blanks beneath it, and the clause at the foot
 * did the monthly arithmetic. That was the right screen for a
 * savings goal and the wrong screen for a document.
 *
 * A goal is now a PLAN, so the sheet is drawn the way the app draws
 * every other goal: the title at the top, the measured scale
 * beneath it, and the schedule. The blanks are OPEN — the user is
 * writing onto the sheet, and the sheet shows what it will look
 * like as they write.
 *
 * Two rules the screen follows:
 *
 *   1. **The title is the headline.** It is the one thing you always
 *      know when you open the screen — you know WHAT you want to do
 *      — so it gets the biggest type on the page.
 *
 *   2. **The figure is optional.** Most goals have no ৳ on them at
 *      all ("Read 12 books this year"), so the figure is a blank you
 *      may leave empty. It is NOT the headline, and the screen never
 *      insists on it.
 *
 * The steps can be written up front or added later on the sheet
 * itself — both are first-class, so the screen takes whichever the
 * user has to hand and does not nag about the other.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../domain/store';
import * as goals from '../domain/goals';
import { Button } from '../components/Button';
import { Field, DateInput } from '../components/Field';
import { isPositiveMoney } from '../lib/validation';
import { fmtBDT } from '../lib/format';

/** One row of the in-progress schedule. */
interface DraftStep {
  key: number;
  label: string;
  amount: string;
}

export function GoalAddScreen() {
  const navigate = useNavigate();
  const update = useStore(s => s.update);
  const showBanner = useStore(s => s.showBanner);

  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [drafts, setDrafts] = useState<DraftStep[]>([{ key: 1, label: '', amount: '' }]);
  const [nextKey, setNextKey] = useState(2);

  // Inline guard — a step's amount, if given, must be positive. An
  // EMPTY amount is valid: most steps have none.
  const amountInvalid = drafts.some(d => d.amount.trim() !== '' && !isPositiveMoney(d.amount));

  const writtenSteps = drafts.filter(d => d.label.trim());

  // The sheet's figure — the sum of its steps' amounts. Derived from
  // the schedule as it is written, so the user sees the number grow
  // while they type.
  const figure = writtenSteps.reduce((sum, d) => {
    const n = Number(d.amount);
    return sum + (d.amount.trim() && n > 0 ? n : 0);
  }, 0);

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
      update(s => goals.add(s, {
        name,
        notes,
        targetDate: targetDate || undefined,
        steps: writtenSteps.map(d => ({
          label: d.label,
          amount: d.amount.trim() ? Number(d.amount) : undefined,
        })),
      }));
      navigate('/goals');
    } catch (err) {
      showBanner({ what: 'Could not create sheet', why: (err as Error).message, fix: 'Try again.' });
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

      {/* ═══ THE SHEET, WITH ITS BLANKS OPEN ═══════════════════ */}
      <article className="goal-sheet goal-sheet--detail" style={{ ['--tone' as string]: 'var(--info)' }}>
        {/* The clip — the sheet is a note pinned up, not a stub. */}
        <span className="goal-sheet__clip" aria-hidden><i /></span>

        <div className="goal-sheet__head">
          <div style={{ minWidth: 0 }}>
            <div className="goal-sheet__serial">New sheet</div>
            <h1 className="goal-sheet__title" style={{ marginTop: 6 }}>
              What are you doing?
            </h1>
          </div>
          <span className="goal-sheet__stamp">Draft</span>
        </div>

        {/* ── The title. The one thing you always know. ── */}
        <div className="goal-sheet__body" style={{ paddingTop: 20 }}>
          <div className="flex flex-col gap-1.5">
            <label className="label" htmlFor="goal-title">Title</label>
            <input
              id="goal-title"
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Read 12 books this year"
              autoFocus
              className="w-full bg-transparent border-0 border-b border-divider text-ink font-bold t-22 tracking-tight px-0 py-2 focus:outline-none focus:border-primary"
            />
          </div>
        </div>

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

        {/* ── The scale. It grows with the schedule. ── */}
        <div className="goal-scale" aria-hidden>
          {(writtenSteps.length > 0 ? writtenSteps : [{ key: 0 }]).map((_, n) => (
            <i key={n} />
          ))}
        </div>
        <div className="goal-legend">
          <span className="goal-legend__k">Steps to close</span>
          <span className="goal-legend__v">
            0 <span>of {writtenSteps.length}</span>
          </span>
        </div>

        {/* ── The schedule. ── */}
        <div className="goal-sheet__sect">
          <span className="goal-sheet__sect-k">Schedule</span>
          <span className="goal-sheet__sect-n">Optional — add them later too</span>
        </div>

        <div className="goal-steps">
          {drafts.map(draft => (
            <div key={draft.key} className="goal-step" style={{ gridTemplateColumns: 'minmax(0, 1fr) 108px' }}>
              <input
                type="text"
                value={draft.label}
                onChange={e => setDrafts(prev => prev.map(d => d.key === draft.key ? { ...d, label: e.target.value } : d))}
                placeholder="A thing you can tick off"
                aria-label={`Step ${draft.key} statement`}
                className="w-full bg-transparent border-0 border-b border-divider text-ink t-13 px-0 py-1 focus:outline-none focus:border-primary"
              />
              <input
                type="number"
                inputMode="decimal"
                value={draft.amount}
                onChange={e => setDrafts(prev => prev.map(d => d.key === draft.key ? { ...d, amount: e.target.value } : d))}
                placeholder="৳ amount"
                aria-label={`Step ${draft.key} amount (optional)`}
                className="w-full bg-transparent border-0 border-b border-divider text-muted t-12 text-right px-0 py-1 focus:outline-none focus:border-primary tabular"
              />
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
              onClick={() => { setDrafts(prev => [...prev, { key: nextKey, label: '', amount: '' }]); setNextKey(k => k + 1); }}
            >
              + Add another step
            </Button>
          </div>
        </div>

        {/* ── The title block: the figure, the date. ── */}
        <div className="goal-titleblock" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
          <div>
            <div className="goal-titleblock__k">Figure</div>
            <div className={figure > 0 ? 'goal-titleblock__v' : 'goal-titleblock__v goal-titleblock__v--none'}>
              {figure > 0 ? fmtBDT(figure) : 'None'}
            </div>
          </div>
          <div>
            <div className="goal-titleblock__k">Due</div>
            <div className="goal-titleblock__v goal-titleblock__v--sm">
              {targetDate || 'No date'}
            </div>
          </div>
          <div>
            <div className="goal-titleblock__k">Steps</div>
            <div className="goal-titleblock__v">{writtenSteps.length}</div>
          </div>
        </div>

        {/* ── The blank for the date. ── */}
        <div className="goal-sheet__editfields" style={{ paddingBottom: 4 }}>
          <Field label="Due date (optional)" hint="When the plan should be done by.">
            <DateInput type="date" value={targetDate} onChange={e => setTargetDate(e.target.value)} />
          </Field>
        </div>

        <div className="goal-sheet__foot">
          <Button variant="outlined-ghost" type="button" onClick={() => navigate('/goals')}>Cancel</Button>
          <Button variant="outlined-primary" type="submit" disabled={!name.trim() || amountInvalid}>
            Create sheet
          </Button>
        </div>
      </article>
    </form>
  );
}
