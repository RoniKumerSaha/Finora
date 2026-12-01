/**
 * MonthPlanScreen — the Month Planner, as ONE certificate.
 *
 * The month used to be a grid of jar tiles plus a separate
 * "Quick total" panel that owned a SECOND, ephemeral copy of the
 * income-minus-spending arithmetic. Income was typed in one place
 * and lived only in component state, so it reset on refresh; and
 * the `planned` field on `PlanCategory` was written as 0 at
 * creation and never edited, so the plan's own `saved` figure was
 * permanently zero.
 *
 * Now the month is a single SHEET of paper: numbered ledger rows,
 * a Total, an editable income field, and the Month Saving that
 * falls out of them. One card, one source of truth. The income
 * persists (it lives on `MonthPlan.plannedIncome`, which the store
 * already knows how to patch), and the saving is COMPUTED, never
 * typed.
 *
 * The two row verbs answer different questions:
 *   - the EYE says "keep this here, stop counting it" (reversible)
 *   - the ✕   says "remove it" (after a confirm)
 *
 * A field is added by TYPING ITS NAME — one plain text line, in
 * place. There are no templates and no emoji picker: the user names
 * the things they spend on, in their own words.
 *
 * Every money figure on the sheet — the row amounts, the Total, the
 * Month Saving — lands on ONE right edge. The eye and the ✕ are
 * positioned absolutely over that edge, and the row amount holds a
 * 64px right pad, so the figures never move when the controls
 * fade in.
 */
import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../domain/store';
import * as plans from '../domain/plans';
import { fmtBDT, clampNonNegative } from '../lib/format';
import { useConfirm } from '../components/ConfirmDialog';
import type { PlanCategory } from '../domain/types';

export function MonthPlanScreen() {
  const navigate = useNavigate();
  const state = useStore(s => s.state);
  const addCategory = useStore(s => s.addMonthCategory);
  const updateCategory = useStore(s => s.updateMonthCategory);
  const removeCategory = useStore(s => s.removeMonthCategory);
  const patchMonthPlan = useStore(s => s.patchMonthPlan);

  // Always edits the current calendar month — the screen no longer
  // surfaces a month selector, so there is only ever one active plan.
  const activeKey = plans.monthKey();
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);
  // The Add Field row is an inline text line, not a modal — so the
  // only state it needs is "is it open".
  const [addingField, setAddingField] = useState(false);
  // The row whose AMOUNT is being typed. Only one at a time — the
  // amount is edited in place, so a second editor would have
  // nowhere to live.
  const [editingAmtId, setEditingAmtId] = useState<string | null>(null);
  const { confirm, dialog: confirmDialog } = useConfirm();

  const plan = plans.ensureMonthPlan(state, activeKey);
  const summary = plans.summariseMonthLedger(plan);

  const selectedCat = selectedCatId
    ? plan.categories.find(c => c.id === selectedCatId) ?? null
    : null;

  const monthLabel = plans.monthLabel(activeKey);

  return (
    <div className="flex flex-col gap-5 max-w-3xl w-full">
      {/* Top-row back link — same arrow text-link used by GoalDetail
          and EventPlanDetail so every "planner" / "goal" surface
          across the app shares one back affordance. */}
      <div>
        <button
          type="button"
          onClick={() => navigate('/plan')}
          className="text-muted t-13 hover:text-ink transition"
        >{'\u2190'} Plans</button>
      </div>

      <div className="flex items-end justify-between gap-3 flex-wrap">
        <h1 className="heading h1-screen">Plan my month</h1>
        {/* The month chip — the sheet's own subject. The planner
            always edits the current month, so this names it rather
            than offering a switcher. */}
        <div
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-pill border border-border bg-surface-2 t-12 font-semibold text-ink whitespace-nowrap"
        >
          <span
            aria-hidden
            className="w-1.5 h-1.5 rounded-full"
            style={{ background: 'var(--accent)' }}
          />
          {monthLabel}
        </div>
      </div>

      {/* ═══ THE SHEET ═══════════════════════════════════════════ */}
      <section className="month-cert" aria-label={`Month plan for ${monthLabel}`}>
        <div className="month-cert__head">
          <div className="min-w-0">
            <div className="month-cert__name">{monthLabel}</div>
            <div className="month-cert__serial">
              NO. MP-{activeKey} · MONTH PLAN
            </div>
          </div>
          <div className="month-cert__actions">
            <span className="debt-cert__stamp debt-cert__stamp--planned">Planned</span>
          </div>
        </div>

        {/* ---- The ledger ---- */}
        <div className="month-cert__ledger" style={{ marginTop: 14 }}>
          {plan.categories.length === 0 ? (
            <div className="month-cert__empty">
              Nothing planned yet — add a field below to start the month.
            </div>
          ) : (
            plan.categories.map((cat, i) => (
              <LedgerRow
                key={cat.id}
                cat={cat}
                index={i + 1}
                editing={editingAmtId === cat.id}
                onEditStart={() => setEditingAmtId(cat.id)}
                onEditEnd={() => setEditingAmtId(null)}
                onCommitAmount={n => updateCategory(activeKey, cat.id, { budget: n })}
                onOpen={() => setSelectedCatId(cat.id)}
                onToggleAside={() => {
                  updateCategory(activeKey, cat.id, { aside: !cat.aside });
                }}
                onRemove={async () => {
                  // Confirm before discarding the item — pure scratch,
                  // but a tap in the wrong place shouldn't lose work.
                  const ok = await confirm({
                    title: `Delete “${cat.name}”?`,
                    body: 'This item will be removed from this month\u2019s plan.',
                    dangerText: 'The budget value for this item is removed.',
                    confirmLabel: 'Delete',
                    danger: true,
                  });
                  if (!ok) return;
                  removeCategory(activeKey, cat.id);
                  if (selectedCatId === cat.id) setSelectedCatId(null);
                }}
              />
            ))
          )}
        </div>

        {/* ---- Add Field ----
            No templates, no emoji picker, no modal. The user types
            a name and the field appears — one text line, in place,
            right where it will live on the sheet. */}
        {addingField ? (
          <AddFieldInput
            onCommit={(name, amount) => {
              addCategory(activeKey, {
                emoji: '',
                name,
                budget: amount,
                planned: 0,
                tone: plans.PLAN_TONES[plan.categories.length % plans.PLAN_TONES.length],
              });
              setAddingField(false);
            }}
            onCancel={() => setAddingField(false)}
          />
        ) : (
          <button
            type="button"
            onClick={() => setAddingField(true)}
            className="month-cert__add"
          >
            <span className="month-cert__add-plus" aria-hidden>
              <svg viewBox="0 0 14 14" fill="none">
                <path d="M7 1.5 V12.5 M1.5 7 H12.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            </span>
            <span className="min-w-0 flex items-baseline gap-2 flex-wrap">
              <span className="month-cert__add-t">Add Field</span>
              <span className="month-cert__add-s">— type a name, one per line</span>
            </span>
          </button>
        )}

        {/* ---- The TOTAL ---- */}
        <div className="month-cert__total month-cert__edge">
          <span className="month-cert__rule-k">Total</span>
          <span className="month-cert__rule-n">
            {summary.countedCount > 0 ? fmtBDT(summary.counted) : '—'}
          </span>
        </div>

        {/* ---- The INCOME ---- */}
        <div className="month-cert__income">
          <span className="month-cert__rule-k">Salary / Income</span>
          <IncomeField
            value={summary.income}
            onCommit={n => patchMonthPlan(activeKey, { plannedIncome: n })}
          />
        </div>

        {/* ---- The SAVING ----
            The saving is what the income LEAVES BEHIND after the
            counted cost. When the cost runs past the income the
            sheet says MONTH DEBT and shows the shortfall — the same
            `Math.max(0, …)` arithmetic the app has always used, so
            the saving is never negative.

            It is the CLIMAX of the sheet: the number the user came
            for. It sits in its own tinted block at the foot, so it
            reads as the answer rather than as another row of the
            arithmetic. */}
        <div
          className={[
            'month-cert__saving',
            summary.deficit ? 'month-cert__saving--deficit' : '',
          ].join(' ')}
        >
          <span className="month-cert__saving-k">
            <span className="month-cert__rule-k">
              {summary.deficit ? 'Month debt' : 'Month saving'}
            </span>
          </span>
          <span className={[
            'month-cert__saving-n',
            summary.deficit ? 'month-cert__saving-n--deficit' : '',
          ].join(' ')}>
            {summary.deficit ? fmtBDT(summary.shortfall) : fmtBDT(summary.saved)}
          </span>
        </div>
      </section>

      {selectedCat && (
        <JarEditorModal
          cat={selectedCat}
          onUpdate={patch => updateCategory(activeKey, selectedCat.id, patch)}
          onClose={() => setSelectedCatId(null)}
        />
      )}

      <div className="t-12 text-muted text-center">
        ⓘ Tap a name to edit it in a pop-up, or tap an amount to type it here. Changes save automatically.
      </div>
      {confirmDialog}
    </div>
  );
}

/* ── The Add Field line ────────────────────────────────────────────── */

/**
 * The inline line that names a new field AND its amount.
 *
 * One line, in place, where the field will land: the name on the
 * left, the amount on the right, in the same place the committed
 * figure will sit. Enter commits both, Escape cancels. A blank name
 * commits nothing — the line just closes again.
 *
 * The amount is optional — a field with no budget yet is a field
 * the user has named but not costed, which is a normal way to start
 * a month.
 */
function AddFieldInput({
  onCommit,
  onCancel,
}: {
  onCommit: (name: string, amount: number) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const nameRef = useRef<HTMLInputElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  useEffect(() => { nameRef.current?.focus(); }, []);

  function commit() {
    const trimmed = name.trim();
    if (!trimmed) { onCancel(); return; }
    onCommit(trimmed, clampNonNegative(amount));
  }

  // The row closes when the pointer leaves it — NOT when one of
  // its own inputs loses focus. Blurring the name to click the
  // amount is a normal move, not a decision to finish, so the
  // amount input must not commit on blur.
  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      if (rowRef.current && !rowRef.current.contains(e.target as Node)) commit();
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, amount]);

  return (
    <div className="month-cert__add month-cert__add--open" ref={rowRef}>
      <span className="month-cert__add-plus" aria-hidden>
        <svg viewBox="0 0 14 14" fill="none">
          <path d="M7 1.5 V12.5 M1.5 7 H12.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </span>
      <input
        ref={nameRef}
        type="text"
        value={name}
        onChange={e => setName(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commit();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            onCancel();
          }
        }}
        placeholder="Name this field…"
        aria-label="New field name"
        className="month-cert__add-input"
      />
      <span className="month-cert__add-amtbox">
        <span className="month-cert__add-sep" aria-hidden>৳</span>
        <input
          ref={amountRef}
          type="number"
          inputMode="decimal"
          min={0}
          value={amount}
          onChange={e => setAmount(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              onCancel();
            }
          }}
          placeholder="0"
          aria-label="New field amount"
          className="month-cert__add-amt"
        />
      </span>
      {/* The SAVE and the DISCARD — the row's two endings. The
          save commits the field; the ✕ throws the draft away.
          Both are quiet outlines, so they read as verbs on the
          row rather than as furniture. */}
      <button
        type="button"
        onClick={commit}
        aria-label="Save this field"
        title="Add this field"
        className="month-cert__add-save"
      >
        <svg viewBox="0 0 12 12" fill="none" aria-hidden>
          <path d="M2 6 L5 9 L10 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <button
        type="button"
        onClick={onCancel}
        aria-label="Discard this field"
        title="Discard"
        className="month-cert__add-x"
      >
        <svg viewBox="0 0 14 14" fill="none" aria-hidden>
          <path d="M3 3 L11 11 M11 3 L3 11" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

/* ── The income field ──────────────────────────────────────────────── */

/**
 * The income the user types for the month.
 *
 * A local string draft while typing, committed on Enter or on blur,
 * and clamped at 0 — so a half-typed "8500" never lands in the
 * store as 85, and a stray "-" never becomes a negative income.
 *
 * It is drawn as a DOCUMENT FIELD, not a web form input: the
 * currency sign, the figure, and a hairline UNDER them. Every
 * other thing on the sheet is a document, and a rounded bordered
 * box was the one object on the page that did not belong.
 *
 * The placeholder is a dash, not a zero. A zero income is not a
 * fact about the month — it is the absence of one — and the sheet
 * should not print a figure it does not have.
 *
 * THE FIGURE IS PRINTED, NOT TYPED. At rest the field shows the
 * number the way every other figure on the sheet shows it —
 * grouped, with its separators — because this is a document, and a
 * document prints `85,000`, not `85000`. While the user is actually
 * typing it shows the raw digits, because a separator in the
 * middle of a number being typed is a thing to fight with.
 *
 * That is why the input is `type="text"`: a number input cannot
 * show a thousands separator at all, so it could only ever print
 * raw digits and look unlike the rest of the sheet.
 */
function IncomeField({ value, onCommit }: { value: number; onCommit: (n: number) => void }) {
  const [draft, setDraft] = useState(value > 0 ? String(value) : '');
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!editing) setDraft(value > 0 ? String(value) : '');
  }, [value, editing]);

  // The field is exactly as wide as the figure it holds, so the
  // rule under it is a line under the NUMBER and not a line across
  // the sheet.
  //
  // It is measured, not counted. A `ch`-based width guessed wrong:
  // the currency sign is proportional, tabular figures are not one
  // `ch` wide, and the result was an underline that ran past the
  // digits it was supposed to underline.
  //
  // So the INPUT's own content is measured: a hidden span carries
  // the same characters in the same type, and the field is set to
  // that width. The span and the input share one class, so their
  // metrics cannot drift apart.
  const [width, setWidth] = useState<number | undefined>(undefined);
  const sizerRef = useRef<HTMLSpanElement>(null);

  // What the field SHOWS. At rest that is the printed figure with
  // its separators; while the user types it is the raw digits.
  const shown = editing
    ? draft
    : (value > 0 ? Math.round(value).toLocaleString('en-IN', { maximumFractionDigits: 0 }) : '');

  useEffect(() => {
    const el = sizerRef.current;
    if (!el) return;
    setWidth(el.getBoundingClientRect().width);
  }, [shown]);

  function commit() {
    const n = clampNonNegative(draft);
    setDraft(n > 0 ? String(n) : '');
    if (n !== value) onCommit(n);
  }

  function beginEdit() {
    // Type into the RAW digits, never into the printed figure — a
    // cursor landing in the middle of "85,000" is a trap.
    setDraft(value > 0 ? String(Math.round(value)) : '');
    setEditing(true);
  }

  function endEdit() {
    commit();
    setEditing(false);
  }

  return (
    <span className="month-cert__incomebox">
      {/* The currency mark rides WITH the figure, not with the label.
          It names the unit the number is in, and every other figure
          on this sheet prints it in front of the digits — the Total,
          the rows, the saving. The income row is the one place a
          number is typed rather than printed, and it should read the
          same way. */}
      <span className="month-cert__income-cur" aria-hidden>৳</span>
      {/* The hidden twin that does the measuring. */}
      <span ref={sizerRef} className="month-cert__income-sizer" aria-hidden>
        {shown || '—'}
      </span>
      <input
        type="text"
        inputMode="numeric"
        value={shown}
        onFocus={beginEdit}
        onChange={e => setDraft(e.target.value.replace(/[^0-9]/g, ''))}
        onKeyDown={e => {
          if (e.key === 'Enter') {
            e.preventDefault();
            endEdit();
            (e.target as HTMLInputElement).blur();
          }
        }}
        onBlur={endEdit}
        placeholder="—"
        aria-label="Monthly income"
        className="month-cert__income-input"
        style={width !== undefined ? { width: `${width}px` } : undefined}
      />
    </span>
  );
}

/* ── A ledger row ──────────────────────────────────────────────────── */

function LedgerRow({
  cat,
  index,
  editing,
  onEditStart,
  onEditEnd,
  onCommitAmount,
  onOpen,
  onToggleAside,
  onRemove,
}: {
  cat: PlanCategory;
  index: number;
  editing: boolean;
  onEditStart: () => void;
  onEditEnd: () => void;
  onCommitAmount: (n: number) => void;
  onOpen: () => void;
  onToggleAside: () => void;
  onRemove: () => void;
}) {
  const budget = Number(cat.budget) || 0;
  const aside = !!cat.aside;

  // The row's tone — the number's circle takes the category's own
  // colour, falling back to the planner's rotation.
  const tone = cat.tone ?? plans.PLAN_TONES[(index - 1) % plans.PLAN_TONES.length];

  return (
    <div
      className={`month-cert__row${aside ? ' month-cert__row--aside' : ''}`}
      style={{ ['--tone' as string]: `var(--${tone})` }}
    >
      <span className="month-cert__no" aria-hidden>{index}</span>

      <div className="min-w-0">
        <button
          type="button"
          onClick={onOpen}
          className="month-cert__name"
          title={`Edit ${cat.name}`}
        >
          {cat.emoji ? `${cat.emoji} ` : ''}{cat.name}
        </button>
        <div className="month-cert__sub">
          {aside ? 'Set aside · not counted' : (cat.group ?? '')}
        </div>
      </div>

      {/* The amount cell. The figure and the editor share ONE
          wrapper so they sit on the same right edge — the wrapper
          reserves the buttons' footprint, and the editor simply
          takes that space back while it is open. */}
      <span className="month-cert__amtcell">
        {editing ? (
          <AmountEditor
            value={budget}
            onCommit={onCommitAmount}
            onCancel={onEditEnd}
          />
        ) : (
          <button
            type="button"
            onClick={onEditStart}
            className="month-cert__amt"
            aria-label={`Budget for ${cat.name}`}
            title="Tap to edit the amount"
          >
            {fmtBDT(budget)}
          </button>
        )}
      </span>

      {/* The two row verbs, in a fixed order: EYE, ✕.

          The amount itself opens the editor, so there is no separate
          edit button — the figure IS the affordance, and the row
          stays quiet until the user reaches for it. */}

      {/* The EYE — "keep this here, stop counting it". It stays lit
          on a set-aside row, because that is the row you most need
          to be able to bring back. */}
      <button
        type="button"
        onClick={onToggleAside}
        aria-pressed={aside}
        aria-label={aside ? `Count ${cat.name} again` : `Set aside ${cat.name}`}
        title={aside ? 'Count this again' : 'Set aside — keep it, don’t count it'}
        className="month-cert__eye"
      >
        <svg viewBox="0 0 16 16" fill="none" aria-hidden>
          <path d="M1.5 8 C1.5 8 4 3.5 8 3.5 C12 3.5 14.5 8 14.5 8 C14.5 8 12 12.5 8 12.5 C4 12.5 1.5 8 1.5 8 Z" />
          <circle cx="8" cy="8" r="2" />
        </svg>
      </button>

      {/* The ✕ — "remove it". */}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Delete ${cat.name}`}
        title="Delete this field"
        className="month-cert__x"
      >
        <svg viewBox="0 0 14 14" fill="none" aria-hidden>
          <path d="M3 3 L11 11 M11 3 L3 11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

/**
 * The inline amount editor that replaces a row's figure while it is
 * being typed. The same draft-then-commit discipline as the income
 * field: a half-typed number never reaches the store.
 *
 * It commits on Enter, on Escape (cancels), and when the pointer
 * leaves the row — NOT on blur, because blurring the input to
 * reach the eye or the ✕ is a move, not a decision to finish.
 */
function AmountEditor({
  value,
  onCommit,
  onCancel,
}: {
  value: number;
  onCommit: (n: number) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(value > 0 ? String(value) : '');
  const ref = useRef<HTMLInputElement>(null);
  const wrapRef = useRef<HTMLSpanElement>(null);
  useEffect(() => { ref.current?.focus(); ref.current?.select(); }, []);

  function commit() {
    onCommit(clampNonNegative(draft));
    onCancel();
  }

  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) commit();
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  return (
    <span ref={wrapRef} className="block">
      <input
        ref={ref}
        type="number"
        inputMode="decimal"
        min={0}
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commit();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            onCancel();
          }
        }}
        aria-label="Budget amount"
        className="month-cert__amt-input"
      />
    </span>
  );
}

/* ── Modal item editor ────────────────────────────────────────────── */

function JarEditorModal({ cat, onUpdate, onClose }: {
  cat: PlanCategory;
  onUpdate: (patch: Partial<PlanCategory>) => void;
  onClose: () => void;
}) {
  // The budget is a LOCAL DRAFT until Save.
  //
  // It used to write straight through to the store on every
  // keystroke, which made "Discard" a lie: the moment you typed,
  // the figure was already saved, so discarding it only meant
  // writing the old number back. Now nothing reaches the store
  // until Save — Discard simply closes, and the sheet behind is
  // exactly as it was.
  //
  // Zero renders as an empty draft (the placeholder takes over) so
  // the field doesn't pre-place "0" when the user means "not set".
  const [budgetText, setBudgetText] = useState(cat.budget > 0 ? String(cat.budget) : '');
  // Re-seed the draft when the modal opens for a different item.
  useEffect(() => {
    setBudgetText(cat.budget > 0 ? String(cat.budget) : '');
  }, [cat.id]);

  const amountRef = useRef<HTMLInputElement>(null);
  useEffect(() => { amountRef.current?.focus(); amountRef.current?.select(); }, []);

  function save() {
    onUpdate({ budget: clampNonNegative(budgetText) });
    onClose();
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-editor-title"
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 cursor-default"
        style={{
          background: 'var(--overlay)',
          backdropFilter: 'blur(8px)',
          animation: 'backdrop-fade-in 180ms ease-out both',
        }}
      />
      {/* The editor is a FRAGMENT OF THE SHEET, not a separate card:
          same paper, same type scale, one field. */}
      <div className="month-cert__editor">
        {/* The head — the field's name, and nothing else. */}
        <div className="month-cert__editor-head">
          <h3 id="item-editor-title" className="month-cert__editor-name">
            {cat.name}
          </h3>
        </div>

        {/* The budget — the one thing this editor edits. */}
        <div className="month-cert__editor-field">
          <label className="month-cert__rule-k" htmlFor="month-cert-editor-amount">
            Budget
          </label>
          <div className="month-cert__editor-amountbox">
            <span className="month-cert__editor-cur" aria-hidden>৳</span>
            <input
              id="month-cert-editor-amount"
              ref={amountRef}
              type="number"
              inputMode="decimal"
              min={0}
              value={budgetText}
              placeholder="0"
              aria-label="Budget amount"
              className="month-cert__editor-input"
              onChange={e => setBudgetText(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') { e.preventDefault(); save(); }
              }}
            />
          </div>
        </div>

        {/* The foot — Discard and Save, side by side. Discard throws
            the draft away and closes; Save keeps it and closes. */}
        <div className="month-cert__editor-foot">
          <button
            type="button"
            onClick={onClose}
            className="month-cert__editor-act"
          >
            Discard
          </button>
          <button
            type="button"
            onClick={save}
            className="month-cert__editor-act month-cert__editor-act--primary"
          >
            Save
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
