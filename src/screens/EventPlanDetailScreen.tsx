/**
 * EventPlanDetailScreen — one event, as a travel ticket.
 *
 * Visual target: scratchpad/demo-event-2-postcard.html (the Postcard),
 * ported to the app's own document family.
 *
 * THE IDEA
 * An event is a journey you take once, so the sheet is a TRAVEL
 * TICKET: a card with a perforated stub torn off along the right
 * edge.
 *
 *   · The BODY is the itinerary — the costs, in date order, each
 *     with its date stamped like a corner mark on a docket.
 *   · The STUB is the money — the total, what is still to pay, and
 *     the one closing sentence, printed where a ticket prints its
 *     fare. Tear it off and you have the receipt.
 *   · The countdown is a PUNCHED HOLE: one hole per day, the last
 *     one lit. A countdown you can count with your eyes.
 *
 * Two rules the whole sheet obeys:
 *
 *   1. EVERY MONEY FIGURE LANDS ON ONE RIGHT EDGE. The row verbs
 *      float OVER that edge, so they can never push the numbers
 *      sideways.
 *   2. NOTHING IS TYPED TWICE. The dates, the urgency, the totals,
 *      the "next up" flag — all derived. The user only ever types a
 *      number or a name; everything else is computed from the store.
 *
 * 2026-12-01: the old screen had a two-column layout — a Timeline
 * rail on the left and a stack of category cards on the right. The
 * timeline repeated what the cards already said (each category's
 * date appeared twice), and the cards buried the one number the
 * user came for: what is still to pay. One sheet, one right edge,
 * one answer.
 */
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useNavigate } from 'react-router-dom';
import { useStore } from '../domain/store';
import * as plans from '../domain/plans';
import { fmtBDT, fmtDate, fmtDateShort, clampNonNegative } from '../lib/format';
import { eventToneStyle, eventKindLabel, eventTone } from '../lib/eventTone';
import { Button } from '../components/Button';
import { Field, Input, DateInput } from '../components/Field';
import { EventTypePicker } from '../components/EventTypePicker';
import { useConfirm } from '../components/ConfirmDialog';
import { EmojiPicker } from '../components/planner/EmojiPicker';
import { PresetEventCategories } from '../components/planner/PresetEventCategories';
import { categorySpent } from '../domain/plans';
import { uid } from '../domain/ids';
import type { EventTone, PlanCategory, PlanItem } from '../domain/types';

type EventCategory = PlanCategory & { items: PlanItem[]; dueDate?: string };

/* ── Icons ─────────────────────────────────────────────────────────── */

function EyeIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden>
      <path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" />
      <circle cx="8" cy="8" r="2.1" />
    </svg>
  );
}

function CrossIcon() {
  return (
    <svg viewBox="0 0 14 14" aria-hidden>
      <path d="M3 3 L11 11 M11 3 L3 11" strokeWidth="2" />
    </svg>
  );
}

function CaretIcon() {
  return (
    <svg viewBox="0 0 12 12" aria-hidden>
      <path d="M4 2 L8 6 L4 10" />
    </svg>
  );
}

function TickIcon() {
  return (
    <svg viewBox="0 0 12 12" aria-hidden>
      <path d="M2 6 L4.6 8.6 L10 3.2" />
    </svg>
  );
}

/**
 * The plus glyph.
 *
 * The Month Planner's "Add Field" row draws the same mark at the
 * same weight (`MonthPlanScreen.tsx:306`), so "add one more of
 * these" looks the same on both sheets.
 */
function PlusIcon() {
  return (
    <svg viewBox="0 0 14 14" aria-hidden>
      <path d="M7 1.5 V12.5 M1.5 7 H12.5" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * The save glyph — a tick.
 *
 * The Month Planner's ledger rows already end in a tick-and-cross
 * pair (`MonthPlanScreen.tsx:361` and `:604`), and the event sheet's
 * own row verbs are the eye and the ✕. Using the SAME pair here
 * means the app has one vocabulary for "keep this" and "throw this
 * away", learned once on the plan sheet and reused on the event
 * sheet without the user having to work it out again.
 */
function SaveIcon() {
  return (
    <svg viewBox="0 0 12 12" fill="none" aria-hidden>
      <path d="M2 6 L5 9 L10 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * The delete glyph — a cross.
 *
 * The Month Planner's row ✕ (`:604`), the event sheet's row ✕, and
 * this one are the same shape at the same weight, so "this goes
 * away" looks the same everywhere it appears.
 */
function TrashIcon() {
  return (
    <svg viewBox="0 0 14 14" fill="none" aria-hidden>
      <path d="M3 3 L11 11 M11 3 L3 11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/* ── The serial number ────────────────────────────────────────────── */

/**
 * The ticket's serial — "EV-2026-03". Built from the event's date
 * so it reads like a ticket number rather than a database id. The
 * plan's own id is deliberately NOT shown: it's an implementation
 * detail, and the sheet already prints the date in two places.
 */
function eventSerial(eventDate: string): string {
  const y = eventDate.slice(0, 4);
  const m = eventDate.slice(5, 7);
  return `EV-${y}-${m}`;
}

/* ── The date stamp's parts ───────────────────────────────────────── */

/**
 * The date stamp is a CORNER STAMP — the day over the month, both
 * computed, never typed. `tone` carries the urgency so the stamp's
 * own border and ink can change with it.
 *
 * The urgency phrase lives under the row's name, not in the stamp —
 * the stamp is a date; the phrase is a judgement.
 */
interface StampParts {
  day: string;
  month: string;
  urgency: string;
  tone: 'none' | 'plain' | 'soon' | 'past' | 'done' | 'aside';
}

function stampParts(row: plans.EventLedgerRow): StampParts {
  const iso = row.cat.dueDate;
  if (!iso) {
    /* The stamp is 58px wide — "No date" does not fit inside it and
       used to run over the box's edge. The urgency line under the
       name already says "No due date", so the stamp shows a single
       dash and nothing is lost. */
    return { day: '—', month: '', urgency: 'No due date', tone: 'none' };
  }
  const d = new Date(iso + 'T00:00:00Z');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = months[d.getUTCMonth()];

  if (row.aside) return { day, month, urgency: 'Set aside', tone: 'aside' };
  if (row.settled) return { day, month, urgency: 'Paid in full', tone: 'done' };
  if (row.dueIn === null) return { day, month, urgency: 'No due date', tone: 'none' };
  if (row.dueIn < 0) {
    const n = Math.abs(row.dueIn);
    return { day, month, urgency: `${n} day${n === 1 ? '' : 's'} overdue`, tone: 'past' };
  }
  if (row.dueIn === 0) return { day, month, urgency: 'Due today', tone: 'soon' };
  if (row.dueIn <= 7) {
    return { day, month, urgency: `In ${row.dueIn} day${row.dueIn === 1 ? '' : 's'}`, tone: 'soon' };
  }
  /* A dated cost that is simply not near is PLAIN — a normal stamp
     with a solid border.

     It used to return the same tone as an undated cost, which wore
     the dashed "no date" box. So a wedding due next year looked
     exactly like a cost the user had never dated, and the two could
     only be told apart by reading the stamp itself. The dash now
     means what it says: no date. */
  return { day, month, urgency: `In ${row.dueIn} days`, tone: 'plain' };
}

/* ── The date stamp, editable ─────────────────────────────────────── */

/**
 * The date stamp is a FIELD, not a printed mark.
 *
 * It used to be a `<span>` — the date was whatever the user had set
 * when they created the cost, and the only way to change it was to
 * open the category modal, where the due date sat in a three-column
 * grid next to "Budget" and "Spent". That made the most urgent thing
 * on the row — WHEN — the hardest thing to reach, and it meant a plan
 * could not be re-dated without a detour into a dialog.
 *
 * So the stamp itself opens a date picker. The stamp keeps its
 * printed look — the day over the month, the urgency colour — and a
 * native date input sits invisibly ON TOP of it, so the OS picker
 * appears exactly where the user tapped.
 *
 * The native input is transparent and unstyled, but it is a REAL
 * input: it gives the platform picker, keyboard and accessibility
 * for free, which a hand-rolled calendar would have to re-invent.
 */
function DateStampEditor({
  dueDate,
  parts,
  catName,
  onChange,
}: {
  dueDate: string | undefined;
  parts: StampParts;
  catName: string;
  onChange: (next: string | undefined) => void;
}) {
  /* The input keeps a draft so the user can clear the date without
     the field snapping back to the old value on the next render. */
  const [draft, setDraft] = useState(dueDate ?? '');
  useEffect(() => { setDraft(dueDate ?? ''); }, [dueDate]);

  return (
    <span
      className={[
        'event-datestamp',
        parts.tone === 'soon' ? 'event-datestamp--soon'
          : parts.tone === 'past' ? 'event-datestamp--past'
          : parts.tone === 'done' ? 'event-datestamp--done'
          : parts.tone === 'none' ? 'event-datestamp--none' : '',
      ].join(' ')}
    >
      <span className="event-datestamp__d">{parts.day}</span>
      <span className="event-datestamp__m">{parts.month}</span>

      {/* The picker. It covers the stamp exactly, so tapping the day
          or the month opens the calendar — the whole stamp is the
          target, not a little icon the user has to find. */}
      <input
        type="date"
        value={draft}
        aria-label={`Due date for ${catName}`}
        title="Change the due date"
        onChange={e => {
          setDraft(e.target.value);
          onChange(e.target.value || undefined);
        }}
        onClick={e => {
          /* Safari and Firefox render a native date field's picker
             only when the visible text is clicked. The stamp is a
             stack of spans drawn OVER the input, so a click would
             land on the stamp and never reach the field. Forwarding
             the click to the input makes the picker open on every
             platform. */
          const el = e.currentTarget;
          if (typeof el.showPicker === 'function') {
            try { el.showPicker(); } catch { /* the browser declined — the field still focuses */ }
          }
        }}
        className="event-datestamp__pick"
      />
    </span>
  );
}

/* ── The screen ────────────────────────────────────────────────────── */

export function EventPlanDetailScreen() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const state = useStore(s => s.state);
  const addCategory = useStore(s => s.addEventCategory);
  const updateEvent = useStore(s => s.updateEventPlan);
  const seedEventForType = useStore(s => s.seedEventForType);
  const updateCategory = useStore(s => s.updateEventCategory);
  const removeCategory = useStore(s => s.removeEventCategory);
  const setAside = useStore(s => s.setEventCategoryAside);
  const addItem = useStore(s => s.addEventItem);
  const updateItem = useStore(s => s.updateEventItem);
  const removeItem = useStore(s => s.removeEventItem);
  const showBanner = useStore(s => s.showBanner);
  const showToast = useStore(s => s.showToast);

  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);
  const [newCatDraft, setNewCatDraft] = useState<{ emoji: string; name: string; dueDate: string } | null>(null);
  const [editingEvent, setEditingEvent] = useState(false);
  const [openRows, setOpenRows] = useState<Record<string, boolean>>({});
  const { confirm, dialog: confirmDialog } = useConfirm();

  const plan = id ? plans.getEventPlan(state, id) : undefined;

  if (!plan) {
    return (
      <div className="flex flex-col gap-4">
        <button onClick={() => navigate('/plan/event')} className="text-muted t-13 hover:text-ink w-fit">← Back to events</button>
        <div className="card text-center text-muted py-10">Event not found.</div>
      </div>
    );
  }

  // Captured into a local so the closures below (which run after the
  // narrowing above) keep the narrowed type.
  const ev = plan;
  const ledger = useMemo(() => plans.summariseEventLedger(ev), [ev]);
  const daysToGo = ledger.daysToEvent;

  /* The rows, in DATE ORDER. Dated rows first (soonest first),
     undated last — the itinerary reads forward in time, and a row
     with no date has nowhere to sit in the sequence. */
  const rows = useMemo(() => {
    const dated = ledger.rows.filter(r => r.dueIn !== null);
    const undated = ledger.rows.filter(r => r.dueIn === null);
    dated.sort((a, b) => (a.cat.dueDate ?? '').localeCompare(b.cat.dueDate ?? ''));
    return [...dated, ...undated];
  }, [ledger.rows]);

  /* Which costs are open.

     The map holds ONLY the rows the user has touched — a row that is
     absent is shut. That way a new cost added later starts shut,
     whatever the bulk toggle was doing a moment ago. */
  const openCount = rows.filter(r => openRows[r.cat.id]).length;
  const allOpen = rows.length > 0 && openCount === rows.length;

  function setAllOpen(next: boolean) {
    const map: Record<string, boolean> = {};
    if (next) for (const r of rows) map[r.cat.id] = true;
    setOpenRows(map);
  }

  function startNewCategory() {
    setNewCatDraft({ emoji: '🏨', name: '', dueDate: '' });
    setSelectedCatId(null);
  }

  function commitNewCategory() {
    if (!newCatDraft || !newCatDraft.name.trim()) {
      showBanner({ what: 'Name the category', why: 'A category without a name is impossible to track.', fix: 'Type a name (e.g. "Hotel") then save.' });
      return;
    }
    if (!id) return;
    // Always seed one default line item so the user can immediately
    // check it off to mark paid. They can rename / re-amount / delete
    // it inside the editor.
    const defaultItem: PlanItem = { id: uid(), label: 'Main cost', amount: 0, done: false };
    addCategory(id, {
      emoji: newCatDraft.emoji,
      name: newCatDraft.name.trim(),
      budget: 0,
      planned: 0,
      dueDate: newCatDraft.dueDate || undefined,
      tone: plans.PLAN_TONES[(ev.categories.length ?? 0) % plans.PLAN_TONES.length],
    }, [defaultItem]);
    setNewCatDraft(null);
  }

  async function removeRow(cat: EventCategory) {
    const ok = await confirm({
      title: `Delete ${cat.name}?`,
      body: 'The category and every line item inside it will be removed from this event.',
      dangerText: 'This can’t be undone — any amounts you typed are lost.',
      confirmLabel: 'Delete category',
      danger: true,
    });
    if (!ok) return;
    removeCategory(ev.id, cat.id);
    setSelectedCatId(null);
  }

  const selectedCat = selectedCatId
    ? ev.categories.find(c => c.id === selectedCatId) ?? null
    : null;

  const serial = eventSerial(ev.eventDate);

  return (
    <div className="flex flex-col gap-5 max-w-6xl w-full">
      {/* Top-row back link — same arrow text-link used by GoalDetail
          so every "planner" / "goal" surface across the app shares
          one back affordance. */}
      <div>
        <button
          type="button"
          onClick={() => navigate('/plan/event')}
          className="text-muted t-13 hover:text-ink transition"
        >{'\u2190'} Events</button>
      </div>

      {/* ═══════════════════════════════════════════════════════════
          THE TICKET
          ═══════════════════════════════════════════════════════════ */}
      <div className="event-ticket" style={eventToneStyle(ev.type, ev.emoji, ev.name)}>
        {/* ── The body — the itinerary ─────────────────────────── */}
        <div className="event-ticket__body">
          <div className="event-ticket__head">
            <div style={{ minWidth: 0 }}>
              {/* The ticket's own stamp on the right says what KIND
                  of occasion this is (Wedding, Trip, Party) and what
                  state the day is in (Today). The list card carries
                  the same occasion stamp, so a card and the ticket it
                  opens are stamped the same way. */}
              <div className="event-ticket__name">{ev.name}</div>
              <div className="event-ticket__serial">Ticket No. {serial}</div>
              <div className="event-ticket__when">
                {fmtDate(ev.eventDate)} · {ev.emoji || '📅'}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="event-ticket__stamp event-ticket__stamp--open">
                {/* The stamp names the KIND of occasion — the same
                    word the list card carries, so a card and the
                    ticket it opens are stamped the same way. It used
                    to read "Boarding" / "Landed", which is a travel
                    metaphor — and this planner also does weddings,
                    Eids and project launches.

                    The stamp carries the occasion's tone whatever the
                    date says. It used to lose its colour once the
                    day had passed, so a wedding that was over wore a
                    grey stamp — but the ticket is still a wedding
                    ticket, and the plan still belongs to that
                    occasion.

                    "Today" still marks the day itself. */}
                {daysToGo === 0 ? 'Today' : eventKindLabel(ev.type, ev.emoji, ev.name)}
              </div>
              <button
                type="button"
                onClick={() => setEditingEvent(true)}
                aria-label="Edit event details"
                title="Edit event details"
                className="w-9 h-9 rounded-full inline-flex items-center justify-center text-muted hover:text-ink hover:bg-surface-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 shrink-0"
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
                  <path d="M2 12 L2 10 L10 2 L12 4 L4 12 Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                  <path d="M8.5 3.5 L10.5 5.5" stroke="currentColor" strokeWidth="1.5" />
                </svg>
              </button>
            </div>
          </div>

          {/* ── The itinerary ─────────────────────────────────── */}
          <div className="event-itin">
            {rows.length === 0 && (
              <div className="t-12 text-muted" style={{ fontSize: 'var(--r-12)' }}>
                No costs yet — add one below, or pick a preset kit.
              </div>
            )}

            {/* The bulk toggle — open every cost's breakdown, or close
                them all.

                Each row has its own caret, and a plan with eight
                costs means eight taps to see the whole sheet and
                eight more to put it away. One control does it in one
                press.

                It says what it WILL do, not what has happened: the
                label follows the state — "Expand all" when some rows
                are shut, "Collapse all" when they are open. A toggle
                that named its own past ("Expanded!") would leave the
                user guessing whether the next press opens or closes.

                It only appears once there is something to expand. */}
            {rows.length > 1 && (
              <div className="event-bulk">
                <button
                  type="button"
                  onClick={() => setAllOpen(!allOpen)}
                  className="event-bulk__btn"
                  aria-pressed={allOpen}
                >
                  {allOpen ? 'Collapse all' : 'Expand all'}
                </button>
              </div>
            )}

            {rows.map(row => (
              <ItineraryRow
                key={row.cat.id}
                row={row}
                isNext={ledger.next?.cat.id === row.cat.id}
                open={!!openRows[row.cat.id]}
                onToggleOpen={() => setOpenRows(o => ({ ...o, [row.cat.id]: !o[row.cat.id] }))}
                onOpenEditor={() => { setSelectedCatId(row.cat.id); setNewCatDraft(null); }}
                onToggleAside={() => setAside(ev.id, row.cat.id, !row.aside)}
                onRemove={() => removeRow(row.cat as EventCategory)}
                onEditDueDate={next => {
                  updateCategory(ev.id, row.cat.id, { dueDate: next });
                }}
                onToggleItem={itemId => {
                  const item = row.cat.items.find(i => i.id === itemId);
                  if (!item) return;
                  updateItem(ev.id, row.cat.id, itemId, { done: !item.done });
                }}
                onEditItemAmount={(itemId, amount) => {
                  updateItem(ev.id, row.cat.id, itemId, { amount });
                }}
                onEditItemLabel={(itemId, label) => {
                  updateItem(ev.id, row.cat.id, itemId, { label });
                }}
                onAddItem={item => addItem(ev.id, row.cat.id, item)}
                onSaveItem={itemId => {
                  /* The save commits the edit. The fields already
                     write through on every keystroke, so by the time
                     the save is pressed the store holds the truth —
                     the button is the user's EXPLICIT confirmation
                     that they are done with this line, and it is
                     where the confirmation lands. */
                  const item = row.cat.items.find(i => i.id === itemId);
                  if (!item) return;
                  showToast({
                    kind: 'success',
                    what: `Saved “${item.label || 'sub-item'}”`,
                  });
                }}
                onRemoveItem={itemId => {
                  const item = row.cat.items.find(i => i.id === itemId);
                  if (!item) return;
                  removeItem(ev.id, row.cat.id, itemId);
                  showToast({
                    kind: 'success',
                    what: `Deleted “${item.label || 'sub-item'}”`,
                  });
                }}
              />
            ))}

            {newCatDraft ? (
              <NewCategoryCard
                draft={newCatDraft}
                onChange={setNewCatDraft}
                onSave={commitNewCategory}
                onCancel={() => setNewCatDraft(null)}
              />
            ) : (
              <button type="button" onClick={startNewCategory} className="event-add">
                <span className="event-add__plus"><PlusIcon /></span>
                <span className="event-add__t">Add a cost</span>
              </button>
            )}
          </div>

          {/* Preset categories panel — kit-aware starter library. It
              sits UNDER the ticket because it is a starting tool, not
              a working surface: the ticket is where the user plans,
              the presets are where the user begins. */}
          <div className="mt-5">
            <PresetEventCategories plan={plan} />
          </div>
        </div>

        {/* ── The stub — the money, torn off along the perforation ─ */}
        <div className="event-ticket__stub">
          <div className="event-punch">
            <div className="event-punch__k">
              {daysToGo >= 0 ? 'Days to go' : 'Days past'}
            </div>
            <div className={[
              'event-punch__n',
              daysToGo > 0 && daysToGo <= 7 ? 'event-punch__n--soon'
                : daysToGo > 0 ? '' : daysToGo === 0 ? 'event-punch__n--now' : 'event-punch__n--past',
            ].join(' ')}
            >
              {/* The figure. It is wrapped so the number and the unit
                  are two real boxes — a bare text node in a flex row
                  is an anonymous item, which cannot be measured and
                  cannot be given a width of its own. */}
              <span className="event-punch__v">
                {daysToGo === 0 ? 'Today' : Math.abs(daysToGo)}
              </span>
              {/* The unit rides WITH the figure.

                  It used to be a separate line under the number, and
                  the label above already said "Days to go" — so the
                  stub said "Days to go", then a bare "9", then "Days
                  to go" again. Three statements for one fact, and the
                  number sat alone in the middle of it.

                  The unit now sits beside the figure, so the label
                  above names the block and the figure carries its
                  own measure. Nothing is said twice. */}
              {daysToGo !== 0 && (
                <span className="event-punch__u">
                  {daysToGo > 0 ? 'days' : 'days past'}
                </span>
              )}
            </div>
          </div>

          <div className="event-stubmoney">
            <div className="event-stubrow">
              <span className="event-stubrow__k">Total</span>
              <span className="event-stubrow__n">{fmtBDT(ledger.total)}</span>
            </div>
            <div className="event-stubrow">
              <span className="event-stubrow__k">Paid</span>
              <span className="event-stubrow__n">{fmtBDT(ledger.paid)}</span>
            </div>
            <div className="event-stubrow event-stubrow--big">
              <span className="event-stubrow__k">Still to pay</span>
              <span className="event-stubrow__n">{fmtBDT(ledger.left)}</span>
            </div>
          </div>

          {/* The stub is as tall as the body beside it, and the stub's
              own content is shorter. The spare height is parked HERE,
              under the last line, so it reads as the tail of a torn
              ticket — and not as a hole punched through the middle of
              the stub, which is where it used to fall. */}
          <div className="event-stubtail" aria-hidden />
        </div>
      </div>

      {selectedCat && (
        <CategoryEditorModal
          cat={selectedCat}
          onUpdate={patch => updateCategory(ev.id, selectedCat.id, patch)}
          onRemove={() => removeRow(selectedCat)}
          onAddItem={item => addItem(ev.id, selectedCat.id, item)}
          onUpdateItem={(itemId, patch) => updateItem(ev.id, selectedCat.id, itemId, patch)}
          onRemoveItem={itemId => removeItem(ev.id, selectedCat.id, itemId)}
          onClose={() => setSelectedCatId(null)}
        />
      )}

      {editingEvent && (
        <EditEventModal
          initialDate={ev.eventDate}
          initialType={eventTone(ev.type, ev.emoji, ev.name)}
          onCommit={({ eventDate, type }) => {
            // Only write what actually changed — the modal's Save
            // button is disabled when nothing has.
            const patch: { eventDate?: string; type?: EventTone } = {};
            if (eventDate !== ev.eventDate) patch.eventDate = eventDate;
            if (type !== eventTone(ev.type, ev.emoji, ev.name)) patch.type = type;
            if (Object.keys(patch).length) updateEvent(ev.id, patch);
            // Changing the kind of an EMPTY event fills it with that
            // kind's starter list — pick WEDDING, get the wedding
            // categories. An event the user has already filled in is
            // theirs, and stays as it is.
            if (patch.type) seedEventForType(ev.id, patch.type);
            setEditingEvent(false);
          }}
          onCancel={() => setEditingEvent(false)}
        />
      )}
      {confirmDialog}
    </div>
  );
}

/* ── The closing sentence ─────────────────────────────────────────── */

/* ── One itinerary row ────────────────────────────────────────────── */

function ItineraryRow({
  row,
  isNext,
  open,
  onToggleOpen,
  onOpenEditor,
  onToggleAside,
  onRemove,
  onEditDueDate,
  onToggleItem,
  onEditItemAmount,
  onEditItemLabel,
  onAddItem,
  onSaveItem,
  onRemoveItem,
}: {
  row: plans.EventLedgerRow;
  isNext: boolean;
  open: boolean;
  onToggleOpen: () => void;
  onOpenEditor: () => void;
  onToggleAside: () => void;
  onRemove: () => void;
  onEditDueDate: (next: string | undefined) => void;
  onToggleItem: (itemId: string) => void;
  onEditItemAmount: (itemId: string, amount: number) => void;
  onEditItemLabel: (itemId: string, label: string) => void;
  onAddItem: (item: { label: string; amount: number; done: boolean }) => void;
  onSaveItem: (itemId: string) => void;
  onRemoveItem: (itemId: string) => void;
}) {
  const cat = row.cat as EventCategory;
  const parts = stampParts(row);

  /* Which sub-item is being EDITED.

     A sub-item has two states, and they must not be confused:

       - AT REST it shows only the DELETE, and that only while the
         pointer is on it. The line is a finished thing; the only
         thing you might want to do to a finished line is throw it
         away.
       - BEING EDITED it shows only the SAVE. While the user is
         changing the name or the amount, the one thing they want
         is to commit, and a DELETE button sitting next to the
         cursor while they type is a trap.

     So the verbs SWAP rather than stack: editing shows the save and
     hides the delete, and leaving the field shows the delete again.
     One verb at a time, and never the dangerous one while the user
     is mid-keystroke. */
  const [editingItemId, setEditingItemId] = useState<string | null>(null);

  /* What this cost is anchored at — its budget when the user set
     one, its line items when they didn't. The row's "of ৳ X" and
     the domain's Total both use this, so the sheet adds up. */
  const anchor = row.budget > 0 ? row.budget : row.spent;

  /* The figure. A settled row says "Paid" instead of a number — the
     money is done, so a taka figure would be noise. An aside row
     keeps its cost, struck through: the user set it aside, they
     didn't delete it. */
  let figClass = 'event-row__fig';
  let figText: string;
  if (row.aside) {
    figClass += ' event-row__fig--aside';
    figText = fmtBDT(anchor);
  } else if (row.settled) {
    figClass += ' event-row__fig--paid';
    figText = 'Paid';
  } else {
    figText = fmtBDT(row.left);
  }

  const stampClass = [
    'event-row__stamp',
    parts.tone === 'soon' ? 'event-row__stamp--soon'
      : parts.tone === 'past' ? 'event-row__stamp--past'
      : parts.tone === 'done' ? 'event-row__stamp--done' : '',
  ].join(' ');

  /* The row's colour comes from its URGENCY — an overdue cost is
     red, one due soon is amber, a settled one is green. The hover
     bar and the stamp's swell borrow it, so the row says how it
     stands the moment the pointer arrives. */
  const rowTone =
    parts.tone === 'soon' ? 'var(--warn)'
      : parts.tone === 'past' ? 'var(--danger)'
      : parts.tone === 'done' ? 'var(--success)'
      : parts.tone === 'aside' ? 'var(--muted-2)'
      : 'var(--primary)';

  return (
    <div
      className={[
        'event-row',
        row.aside ? 'event-row--aside' : '',
        open ? 'event-row--open' : '',
      ].join(' ')}
      style={{ ['--row-tone' as string]: rowTone }}
    >
      {/* The HEADLINE — everything that belongs to the cost itself.

          The line items live in their own block BELOW this, so the
          caret and the two verbs (which float over the row's right
          edge) stay anchored to the headline and do not drift down
          into the items when the row opens. */}
      <div className="event-row__line">
        {/* The caret that opens the line items. It has its own
            column, clear of the date stamp.

            EVERY row carries one — even a cost with no items yet.
            It used to appear only when a cost already had line
            items, which made the first sub-item impossible to add
            from the sheet: there was no caret to open, so the only
            route was the category modal. A row that can hold
            sub-items must always be able to open them. */}
        <button
          type="button"
          onClick={onToggleOpen}
          aria-expanded={open}
          aria-label={`${open ? 'Hide' : 'Show'} line items for ${cat.name}`}
          className="event-caret"
        >
          <CaretIcon />
        </button>

        {/* The DATE STAMP — a corner stamp, the one thing that says
            when. It is also a field: tap it and the OS date picker
            opens right there, so the date can be changed from the
            place the user is reading it. */}
        <DateStampEditor
          dueDate={cat.dueDate}
          parts={parts}
          catName={cat.name}
          onChange={next => onEditDueDate(next)}
        />

        <div className="event-row__main">
          <div className="event-row__head">
            <button
              type="button"
              onClick={onOpenEditor}
              className="event-row__name"
              style={{ textAlign: 'left', background: 'none', border: 0, padding: 0, cursor: 'pointer' }}
              title={`Edit ${cat.name}`}
            >
              {/* The emoji gets a FIXED gutter so the name's text
                  always starts at the same x. The line item below
                  lines its label up with that text, and a
                  proportional emoji would otherwise push it a
                  different amount on every row. */}
              <span className="event-row__emoji" aria-hidden>{cat.emoji}</span>
              <span className="event-row__label">{cat.name}</span>
            </button>
            {isNext && <span className="event-nextflag">Next up</span>}
          </div>
          <span className={stampClass}>{parts.urgency}</span>
        </div>

        <div className="event-row__figbox">
          <span className={figClass}>{figText}</span>
          <span className="event-row__of">of {fmtBDT(anchor)}</span>
        </div>

        {/* The two verbs. They float OVER the row's right edge, so
            they cannot push the figures sideways. The eye is
            reversible — "keep it, don't count it" — and the ✕ drops
            it outright. */}
        <button
          type="button"
          onClick={onToggleAside}
          aria-pressed={row.aside}
          aria-label={row.aside ? `Count ${cat.name} again` : `Set aside ${cat.name}`}
          title={row.aside ? 'Count this again' : 'Keep it, don’t count it'}
          className="event-verb event-verb--eye"
        >
          <EyeIcon />
        </button>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${cat.name}`}
          title="Remove this cost"
          className="event-verb event-verb--x"
        >
          <CrossIcon />
        </button>
      </div>

      {/* The line items — the pours into this cost. They sit BELOW
          the headline, indented under the name, and their amounts
          land on the same right edge as the row's own figures.

          The block renders even for a cost with NO items yet — it
          holds the composer that creates the first one. */}
      <div className="event-items" hidden={!open}>
        {cat.items.map(it => {
          const editing = editingItemId === it.id;
          return (
          <div key={it.id} className={[
            'event-item',
            it.done ? 'event-item--paid' : '',
            editing ? 'event-item--editing' : '',
          ].join(' ')}>
            <button
              type="button"
              onClick={() => onToggleItem(it.id)}
              aria-pressed={it.done}
              aria-label={`Mark ${it.label || 'this payment'} as ${it.done ? 'unpaid' : 'paid'}`}
              className={['event-tick', it.done ? 'event-tick--on' : ''].join(' ')}
            >
              <TickIcon />
            </button>
            {/* The LABEL is editable too.

                A sub-item's name is something the user types, and
                until now they could only type it in the category
                modal — the inline row showed the name as frozen
                text. Editing it in place means the whole
                breakdown (name, amount, paid) is writable from the
                place the user is reading it. The field looks like
                the rest of the row until it is focused, then it
                takes the app's "being typed" styling. */}
            <input
              value={it.label}
              onChange={e => onEditItemLabel(it.id, e.target.value)}
              placeholder="Payment"
              aria-label={`Name of ${it.label || 'this payment'}`}
              onFocus={() => setEditingItemId(it.id)}
              onBlur={() => setEditingItemId(null)}
              className="event-item__input event-item__label"
            />
            {/* The amount is EDITABLE right here.

                It used to be a dead figure — the user could only
                set a line's cost by opening the category editor,
                which made the inline line items a read-only
                summary of something they could not change where
                they were reading it. The field keeps the sheet's
                one right edge: it is right-aligned inside the
                amount column, and the column ends on the row's
                figure edge. */}
            <span className="event-item__amtbox">
              <span className="event-item__cur" aria-hidden>৳</span>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                className="event-item__amt"
                value={it.amount === 0 ? '' : String(it.amount)}
                placeholder="0"
                aria-label={`Amount for ${it.label || 'this payment'}`}
                onChange={e => {
                  const raw = e.target.value;
                  onEditItemAmount(it.id, clampNonNegative(raw));
                }}
                onFocus={() => setEditingItemId(it.id)}
                onBlur={() => setEditingItemId(null)}
              />
            </span>
            {/* The verbs on the sub-item. They SWAP rather than
                stack:

                  · AT REST — only the DELETE, and only while the
                    pointer is on the line. The line is a finished
                    thing; the only thing you might want to do to a
                    finished line is throw it away.
                  · BEING EDITED — only the SAVE. While the user is
                    changing the name or the amount, the one thing
                    they want is to commit. A DELETE button sitting
                    under the cursor mid-keystroke is a trap.

                One verb at a time, and never the dangerous one while
                the user is typing. */}
            {editing ? (
              <button
                type="button"
                /* The mousedown is swallowed so the field does not
                   blur before the click lands — blurring would drop
                   the row out of edit mode and swap the save for
                   the delete mid-click. */
                onMouseDown={e => e.preventDefault()}
                onClick={() => { onSaveItem(it.id); setEditingItemId(null); }}
                aria-label={`Save ${it.label || 'this payment'}`}
                title="Save this sub-item"
                className="event-item__verb event-item__verb--save event-item__verb--on"
              >
                <SaveIcon />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onRemoveItem(it.id)}
                aria-label={`Delete ${it.label || 'this payment'}`}
                title="Delete this sub-item"
                className="event-item__verb event-item__verb--del"
              >
                <TrashIcon />
              </button>
            )}
          </div>
          );
        })}

        {/* The ADD composer — the way a sub-item gets made without
            leaving the sheet.

            It used to live only in the category modal, so adding a
            second line to a cost meant opening the cost, typing in
            a different panel, and closing it again — four steps to
            do one thing, and the place the user was looking (the
            itinerary) had no affordance for it at all. The composer
            here sits under the items it adds to, in the same
            indent, so the thing you are reading and the place you
            write are the same place. */}
        <AddLineItemRow onAdd={onAddItem} />
      </div>
    </div>
  );
}

/* ── The inline sub-item composer ──────────────────────────────────── */

/**
 * The row that adds a sub-item to a cost.
 *
 * It is a blank line at the foot of the items list, waiting to be
 * written on: two fields — the name and the amount — and ONE verb,
 * a tick that commits them.
 *
 * The tick is the Month Planner's own (`MonthPlanScreen.tsx:362`),
 * so the composer ends the way every other row on the sheet ends.
 * It used to carry a lone "+" in the tick's place, which made it
 * the one row whose ending was spelled differently.
 *
 * The composer shows NO delete. It is not a finished line, so there
 * is nothing to throw away — and a ✕ beside a half-typed line is a
 * trap, because the ✕ means "throw this away" everywhere else on
 * the sheet.
 *
 * EITHER FIELD IS ENOUGH to save. A line can be a promise ("Deposit")
 * before its number is known, and it can be a number before the
 * user has named it. Forcing one before the other would stop the
 * user recording the line at all. A line saved with no name shows
 * as "Payment", the same as the sheet's other unnamed lines.
 */
function AddLineItemRow({ onAdd }: {
  onAdd: (item: { label: string; amount: number; done: boolean }) => void;
}) {
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');

  /* EITHER field fills the composer. A name with no amount is a
     promise; an amount with no name is a number waiting for its
     label. Both are worth keeping. */
  const canCommit = label.trim().length > 0 || clampNonNegative(amount) > 0;

  function commit() {
    if (!canCommit) return;
    onAdd({
      label: label.trim(),
      amount: clampNonNegative(amount),
      done: false,
    });
    // Clear the fields so the next line can be typed straight away —
    // a composer that keeps the last line's text invites a
    // duplicate.
    setLabel('');
    setAmount('');
  }

  return (
    <div className="event-item event-item--add">
      {/* The row's first cell is EMPTY, exactly as the items' first
          cell holds a tick. The composer is the next LINE, and it
          does not yet exist — so it has no tick yet either. Its
          verbs sit at the far right, where every other line keeps
          them. */}
      <span className="event-item__spacer" aria-hidden />
      <input
        value={label}
        onChange={e => setLabel(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
        placeholder="Add a sub-item — e.g. Deposit, Transport"
        aria-label="New sub-item name"
        className="event-item__input"
      />
      <span className="event-item__amtbox">
        <span className="event-item__cur" aria-hidden>৳</span>
        <input
          type="number"
          inputMode="decimal"
          min={0}
          value={amount}
          onChange={e => setAmount(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
          placeholder="0"
          aria-label="New sub-item amount"
          className="event-item__amt"
        />
      </span>
      {/* The SAVE — a tick, and it appears ONCE THERE IS SOMETHING TO
          SAVE: a name, an amount, or both.

          It was previously always on screen but greyed out until a
          name was typed. That put a dead control in the row and
          made the composer look like it had a button it would not
          press. A verb that is not ready is not a verb — it should
          not be there.

          The composer shows ONLY this one. It is not a finished
          line, so there is nothing to throw away — and a ✕ beside a
          half-typed line is a trap, because the ✕ means "throw this
          away" everywhere else on the sheet.

          It is never hover-gated: the composer is a row the user is
          already working in, and a save button that appears only
          under the pointer is a button they cannot find on a touch
          screen. */}
      {canCommit && (
        <button
          type="button"
          onClick={commit}
          aria-label="Save this sub-item"
          title="Add this sub-item (Enter)"
          className="event-item__verb event-item__verb--save event-item__verb--on event-item__verb--ready"
        >
          <SaveIcon />
        </button>
      )}
    </div>
  );
}

/* ── The new-cost composer ────────────────────────────────────────── */

function NewCategoryCard({ draft, onChange, onSave, onCancel }: {
  draft: { emoji: string; name: string; dueDate: string };
  onChange: (next: { emoji: string; name: string; dueDate: string }) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="card flex flex-col gap-3 mt-3">
      <div className="flex items-center gap-2">
        <EmojiPicker value={draft.emoji} onChange={emoji => onChange({ ...draft, emoji })} />
        <Input
          value={draft.name}
          onChange={e => onChange({ ...draft, name: e.target.value })}
          placeholder="Cost name — e.g. Venue"
          autoFocus
        />
      </div>
      <Field label="Due date (optional)">
        <DateInput type="date" value={draft.dueDate} onChange={e => onChange({ ...draft, dueDate: e.target.value })} />
      </Field>
      <div className="flex gap-2 justify-end">
        <Button variant="outlined-primary" onClick={onSave}>Add cost</Button>
        <Button variant="outlined-ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  );
}

/* ── Modal category editor ───────────────────────────────────────── */

function CategoryEditorModal({ cat, onUpdate, onRemove, onAddItem, onUpdateItem, onRemoveItem, onClose }: {
  cat: EventCategory;
  onUpdate: (patch: Partial<EventCategory>) => void;
  onRemove: () => void;
  onAddItem: (item: { label: string; amount: number; done: boolean }) => void;
  onUpdateItem: (id: string, patch: { label?: string; amount?: number; done?: boolean }) => void;
  onRemoveItem: (id: string) => void;
  onClose: () => void;
}) {
  // Local string drafts so the field can be empty mid-edit; we only
  // commit a non-negative number to the store. Without this, every
  // backspace re-renders the input with "0" stuck in it.
  //
  // A zero value is rendered as an empty draft (placeholder takes
  // over) — pre-placing "0" makes the field look like it has a value
  // when the user actually intends "no budget set". Empty still
  // commits as 0 via the onChange handler below.
  const [newLabel, setNewLabel] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [budgetText, setBudgetText] = useState(cat.budget > 0 ? String(cat.budget) : '');
  // Re-seed drafts when the modal opens for a different category.
  useEffect(() => {
    setBudgetText(cat.budget > 0 ? String(cat.budget) : '');
    setNewLabel('');
    setNewAmount('');
  }, [cat.id]);

  const spent = categorySpent(cat);
  const budget = Number(cat.budget) || 0;
  const paid = cat.items.filter(i => i.done).length;

  // Commit whatever's in the new-line composer row. Used by the `+`
  // button, Enter on either composer input, AND the modal's "Done"
  // button (so a typed-but-not-clicked line item is flushed before
  // the modal closes — losing typed text on Done was the bug).
  // Returns true if a row was actually committed (so callers can
  // decide whether to swallow the next action).
  function commitNewItem(): boolean {
    const label = newLabel.trim();
    if (!label) return false;
    onAddItem({ label, amount: clampNonNegative(newAmount), done: false });
    setNewLabel('');
    setNewAmount('');
    return true;
  }

  // Done flushes any pending composer text first, then closes. This
  // means the user can type a label + amount and click Done without
  // having to find the tiny `+` button — the row saves itself.
  function handleDone() {
    commitNewItem();
    onClose();
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cat-editor-title"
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
      <div
        className="relative rounded-card w-[560px] max-w-full shadow-modal"
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          boxShadow: 'var(--shadow-modal), var(--card-inset)',
          padding: '28px',
          animation: 'modal-pop-in 180ms ease-out both',
        }}
      >
        {/* Close button — top right, always present. */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 w-8 h-8 rounded-full inline-flex items-center justify-center text-muted hover:text-ink hover:bg-surface-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
            <path d="M2 2 L12 12 M12 2 L2 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>

        <div className="flex items-start justify-between gap-3 mb-2 pr-8">
          <div>
            <h3 id="cat-editor-title" className="heading h3-modal m-0 flex items-center gap-2">
              <span className="t-18 leading-none" aria-hidden>{cat.emoji}</span>
              {cat.name}
            </h3>
            <div className="text-muted t-12 mt-1">
              Budget · spent (sum of line items) · due date.
            </div>
          </div>
          <span
            className="t-10 font-bold uppercase tracking-narrow px-2 py-[3px] rounded-pill whitespace-nowrap inline-flex items-center gap-1.5 border"
            style={{
              borderColor: budget > 0 ? 'var(--primary)' : 'var(--muted)',
              color: budget > 0 ? 'var(--primary)' : 'var(--muted)',
            }}
            title={budget > 0 ? 'Budget set' : 'No budget set'}
          >
            <span aria-hidden className="w-1.5 h-1.5 rounded-full" style={{ background: 'currentColor' }} />
            {budget > 0 ? 'Budget set' : 'No budget'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <Field label="Budget">
            <Input
              type="number"
              inputMode="decimal"
              min={0}
              value={budgetText}
              placeholder="Enter budget"
              onChange={e => {
                const raw = e.target.value;
                setBudgetText(raw);
                const n = clampNonNegative(raw);
                if (raw !== '' && raw !== '-') onUpdate({ budget: n });
                else if (raw === '') onUpdate({ budget: 0 });
              }}
            />
          </Field>
          <Field label="Spent">
            <Input
              value={fmtBDT(spent)}
              readOnly
              tabIndex={-1}
              aria-readonly="true"
              title="Spent = sum of all line items. Add or edit line items below to change this total."
            />
          </Field>
          <Field label="Due date">
            <DateInput
              type="date"
              value={cat.dueDate ?? ''}
              onChange={e => onUpdate({ dueDate: e.target.value || undefined })}
            />
          </Field>
        </div>

        <div className="pt-3 mt-1 border-t border-border">
          <div className="flex justify-between items-center mb-2">
            <h3 className="label">Line items</h3>
            <div className="t-11 text-muted">{paid} of {cat.items.length} done</div>
          </div>
          {/* Empty-amount hint banner. Originally fired only for the
              "Main cost" seed from custom-category creation, but the
              Event Planner now seeds preset categories with their own
              defaultItemLabel too ("Entry tickets", "Per-plate cost", …
              all start at amount 0). Widen the trigger so any single
              untouched line item gets the prompt — the user has no
              other way to discover that the amount field is editable. */}
          {cat.items.length === 1
            && cat.items[0].amount === 0
            && !cat.items[0].done && (
            <div className="t-12 text-muted mb-2 flex items-center gap-2">
              <span
                aria-hidden
                className="w-1.5 h-1.5 rounded-full"
                style={{ background: 'var(--primary)' }}
              />
              Tap the amount field to set the cost for this category.
            </div>
          )}
          <div className="flex flex-col">
            {cat.items.map((it) => {
              // An amount of 0 with !done marks a row the user hasn't
              // filled in yet — show the "Set cost" placeholder so they
              // know the field is editable. Originally this fired only
              // for the literal "Main cost" label, but the Event
              // Planner now seeds categories with preset-specific labels
              // ("Entry tickets", "Per-plate cost", …) that are also
              // untouched. Use amount/done as the signal so it works for
              // every empty row, not just the first one.
              const isSeeded = it.amount === 0 && !it.done;
              return (
                <div key={it.id} className="grid grid-cols-[20px_1fr_100px_36px] gap-2 items-center py-2 border-t border-border">
                  <input
                    type="checkbox"
                    checked={it.done}
                    onChange={e => onUpdateItem(it.id, { done: e.target.checked })}
                    className="w-4 h-4 accent-primary cursor-pointer"
                  />
                  <input
                    value={it.label}
                    onChange={e => onUpdateItem(it.id, { label: e.target.value })}
                    // t-13 matches the composer's label input so
                    // both rows read at the same size — without it,
                    // the row label inherits the Field default and
                    // reads visually bigger than "Add a line —" below.
                    className={[
                      'bg-transparent border-0 py-1 t-13 focus:outline-none focus:text-primary',
                      it.done ? 'text-muted line-through' : 'text-ink',
                    ].join(' ')}
                    style={{ textDecorationColor: 'var(--border)' }}
                  />
                  <LineItemAmount value={it.amount} onChange={n => onUpdateItem(it.id, { amount: n })} emptyHint={isSeeded} />
                  {/* Remove row — proper icon button (not a bare × glyph)
                      so the affordance reads as actionable, with a soft
                      danger hover bg instead of just a colour swap.
                      Track widened from 28px to 36px to fit the surface
                      and visually match the ✓ button on the composer
                      row below.

                      The GLYPH is the Month Planner's ✕ (`MonthPlanScreen.tsx:604`),
                      the same cross the sheet's own rows use — one
                      shape for "this goes away", everywhere. */}
                  <button
                    type="button"
                    onClick={() => onRemoveItem(it.id)}
                    title={`Remove “${it.label || 'this line'}”`}
                    aria-label={`Remove line item ${it.label || ''}`}
                    className="w-9 h-9 rounded-full inline-flex items-center justify-center text-muted hover:text-danger hover:bg-danger/10 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/30"
                  >
                    <TrashIcon />
                  </button>
                </div>
              );
            })}
            <div className="grid grid-cols-[20px_1fr_100px_36px] gap-2 items-center py-2 border-t border-border">
              <div />
              <input
                value={newLabel}
                onChange={e => setNewLabel(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commitNewItem(); } }}
                placeholder="Add a line — e.g. Deposit, Tickets"
                className="bg-transparent border-0 border-b border-dashed border-border py-1 t-13 text-muted placeholder:text-muted focus:outline-none focus:text-ink focus:border-primary"
              />
              <input
                type="number"
                inputMode="decimal"
                min={0}
                value={newAmount}
                onChange={e => setNewAmount(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commitNewItem(); } }}
                placeholder="Amount"
                className="text-right bg-transparent border-0 border-b border-dashed border-border py-1 t-13 text-muted placeholder:italic placeholder:opacity-70 focus:outline-none focus:text-ink focus:border-primary tabular"
              />
              <button
                type="button"
                onClick={commitNewItem}
                disabled={!newLabel.trim()}
                // Minimalist commit control — a hairline tick icon that
                // sits in line with the row. Same 36×36 footprint as
                // the per-row remove (×) button so the two controls
                // read as a matched pair. At rest it's a muted
                // outline (no fill, no border, no shadow); on hover
                // /focus the colour steps to primary so the affordance
                // becomes findable, but it never grows or fills.
                // Disabled keeps the muted tone — the icon stays
                // visible, just clearly inactive.
                className="w-9 h-9 inline-flex items-center justify-center rounded-sm text-muted hover:text-primary active:text-primary transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:text-muted focus-visible:outline-none focus-visible:text-primary"
                aria-label="Add line item"
                title="Add line item (Enter)"
              >
                {/* The Month Planner's tick (`MonthPlanScreen.tsx:362`),
                    the same mark the sheet's save verb uses. */}
                <SaveIcon />
              </button>
            </div>
          </div>
        </div>

        {/* Primary action row — only the safe actions. */}
        <div className="flex justify-end gap-2 mt-5">
          <Button variant="primary" onClick={handleDone}>Done</Button>
        </div>

        {/* Danger zone — visually separated so users don't hit Remove by accident. */}
        <div
          className="mt-4 pt-3 flex justify-between items-center t-12"
          style={{
            borderTop: '1px dashed var(--border)',
          }}
        >
          <span className="text-muted">Done with this category?</span>
          <Button variant="ghost" className="text-danger hover:text-danger" onClick={onRemove}>Delete category</Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function LineItemAmount({
  value,
  onChange,
  emptyHint,
  placeholderText = 'Enter cost',
}: {
  value: number;
  onChange: (n: number) => void;
  /** True for the auto-seeded line that hasn't been filled in yet —
   *  switches the field to a placeholder-driven style so it reads as
   *  "tap to set" instead of "this costs 0". */
  emptyHint?: boolean;
  /** Custom placeholder for the empty-state. Default "Enter cost".
   *  Italicised + weight-reduced via the `placeholder:italic
   *  placeholder:font-normal` classes below so it can never be read
   *  as a static row label. */
  placeholderText?: string;
}) {
  // The field has two responsibilities: stay editable (so the user can
  // backspace without the value snapping back) and stay committed
  // (every keystroke lands in the store). Two state pieces:
  //
  //   `draft`   — what's in the input right now (string, can be empty)
  //   `lastCommitted` — the value that was last pushed to the store;
  //                   used to detect when the parent has new data for us
  //                   (e.g. an external mutation) so we can resync.
  //
  // The seed case (emptyHint + value 0) renders as empty so the
  // placeholder shows. Clearing the field commits 0.
  const [draft, setDraft] = useState(() => {
    if (emptyHint && (value === 0 || value == null)) return '';
    return value > 0 ? String(value) : '';
  });
  const [lastCommitted, setLastCommitted] = useState(() => clampNonNegative(draft));
  // If the parent's `value` changes for any reason (another store
  // mutation, opening the modal for a different category) and our local
  // draft isn't mid-edit, resync the draft so we display the truth.
  useEffect(() => {
    if (value !== lastCommitted && document.activeElement?.tagName !== 'INPUT') {
      setDraft(emptyHint && value === 0 ? '' : value > 0 ? String(value) : '');
      setLastCommitted(value);
    }
  }, [value, lastCommitted, emptyHint]);

  const showPlaceholder = emptyHint && (value === 0 || value == null) && draft === '';

  function commit(raw: string) {
    const n = clampNonNegative(raw);
    setLastCommitted(n);
    onChange(n);
  }

  return (
    <input
      type="number"
      inputMode="decimal"
      min={0}
      value={draft}
      onChange={e => {
        const raw = e.target.value;
        setDraft(raw);
        if (raw !== '' && raw !== '-') commit(raw);
        else if (raw === '') commit('');
      }}
      onBlur={() => {
        // Final flush: if the user typed digits but never moved focus
        // before clicking the modal's Done button, the input's last
        // onChange already pushed the value. This is a no-op safety
        // net that ensures the store reflects the field's text even
        // if a keystroke raced the blur.
        if (clampNonNegative(draft) !== lastCommitted) commit(draft);
      }}
      placeholder={emptyHint ? placeholderText : undefined}
      // Placeholder styling MUST be visibly different from a real
      // value or users will read it as static row content. Italic +
      // reduced font-weight + lower opacity is enough to break the
      // visual equivalence and read as "instruction" not "data".
      // `t-13` (14px) matches the new-line composer's amount input
      // exactly — without it, the LineItemAmount inherits the Field's
      // default 16px and the seeded "Enter cost" placeholder reads
      // visually larger than the composer row's "Amount" beside it,
      // making the column feel uneven.
      className={[
        'text-right bg-transparent border-0 py-1 t-13 font-semibold tabular focus:outline-none focus:text-primary',
        'placeholder:italic placeholder:font-normal placeholder:opacity-70',
        showPlaceholder ? 'text-muted placeholder:text-muted' : '',
      ].join(' ')}
      title={emptyHint ? 'Tap to enter the cost' : undefined}
    />
  );
}

/* ── Edit-event modal ────────────────────────────────────────────── */

/**
 * Pencil-icon pop-up for the event title's "Edit event details".
 * Lets the user change the date and the KIND of occasion; commits on
 * Save.
 *
 * The event-level budget used to live here too, but it's no longer a
 * free-form input — the budget derives from `Σ category.budget` (see
 * `summariseEventPlan`). To bump the total, the user edits a category's
 * budget inline.
 *
 * The type strip opens on the event's own answer — its stored type,
 * or the name's guess when it has none — so it is a place to CORRECT
 * the stamp, never a second opinion the user has to hunt for.
 *
 * Pure presentational — the parent owns the store.
 */
function EditEventModal({
  initialDate,
  initialType,
  onCommit,
  onCancel,
}: {
  initialDate: string;
  initialType: EventTone;
  onCommit: (next: { eventDate: string; type: EventTone }) => void;
  onCancel: () => void;
}) {
  const [dateDraft, setDateDraft] = useState(initialDate);
  const [typeDraft, setTypeDraft] = useState<EventTone>(initialType);

  const dateDirty = dateDraft !== initialDate;
  const typeDirty = typeDraft !== initialType;
  const dirty = dateDirty || typeDirty;

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  function commit() {
    onCommit({ eventDate: dateDraft, type: typeDraft });
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-event-title"
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onCancel}
        className="absolute inset-0 cursor-default"
        style={{
          background: 'var(--overlay)',
          backdropFilter: 'blur(8px)',
          animation: 'backdrop-fade-in 180ms ease-out both',
        }}
      />
      <div
        className="relative rounded-card w-[480px] max-w-full shadow-modal"
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          boxShadow: 'var(--shadow-modal), var(--card-inset)',
          padding: '28px',
          animation: 'modal-pop-in 180ms ease-out both',
        }}
      >
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close"
          className="absolute top-3 right-3 w-8 h-8 rounded-full inline-flex items-center justify-center text-muted hover:text-ink hover:bg-surface-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
            <path d="M2 2 L12 12 M12 2 L2 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>

        <div className="mb-5 pr-8">
          <h3 id="edit-event-title" className="heading h3-modal m-0">
            Edit event
          </h3>
          <div className="text-muted t-12 mt-1">
            The event's total budget is the sum of category budgets — edit a category to adjust the total.
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <Field label="Event date" hint={dateDraft ? fmtDateShort(dateDraft) : undefined}>
            <DateInput
              type="date"
              value={dateDraft}
              onChange={e => setDateDraft(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && dirty) { e.preventDefault(); commit(); } }}
              aria-label="Event date"
              className="!t-15 !font-semibold tabular"
            />
          </Field>
          {/* The KIND of occasion — the stamp's word. Changing it
              recolours the ticket and moves the stamp with it. */}
          <EventTypePicker value={typeDraft} onChange={setTypeDraft} />
        </div>

        <div className="flex justify-end gap-2 mt-6">
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button variant="primary" onClick={commit} disabled={!dirty}>
            Save changes
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
