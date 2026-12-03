/**
 * EventPlanScreen — list of event plans (PRD §9.15).
 *
 * Generic: each event has its own name, date, budget, and category
 * cascade. Wedding · Trip · Eid · Project launch — anything with a
 * date and a budget.
 *
 * 2026-12-01: the Postcard treatment landed here too. Each event is
 * a TICKET STUB — the same paper as the detail screen's ticket, but
 * folded down to the size of a card: the name and the date at the
 * top, the money in the middle, and the countdown punched into the
 * foot. The create form is the HEAD of a ticket — the part you fill
 * in before the journey starts.
 *
 * Two rules the list obeys, same as the detail sheet:
 *
 *   1. EVERY MONEY FIGURE LANDS ON ONE RIGHT EDGE.
 *   2. NOTHING IS TYPED TWICE — the date, the countdown, the totals
 *      and the overdue count are all derived.
 */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../domain/store';
import * as plans from '../domain/plans';
import { fmtBDT, fmtDateShort } from '../lib/format';
import { daysBetween, today } from '../domain/math';
import { eventToneStyle, eventKindLabel, eventTone, DEFAULT_EVENT_TONE, kitForTone } from '../lib/eventTone';
import { EVENT_KIT_LABELS, PRESET_EVENT_CATEGORIES } from '../lib/categoryEmoji';
import type { EventTone } from '../domain/types';
import { Button } from '../components/Button';
import { Field, Input, DateInput } from '../components/Field';
import { EventTypePicker } from '../components/EventTypePicker';
import { useConfirm } from '../components/ConfirmDialog';

export function EventPlanScreen() {
  const state = useStore(s => s.state);
  const addEventPlan = useStore(s => s.addEventPlan);
  const removeEventPlan = useStore(s => s.removeEventPlan);
  const showBanner = useStore(s => s.showBanner);
  const events = plans.listEventPlans(state);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  // The kind of occasion, and whether the user has touched the
  // picker. While they have not, the NAME keeps the strip in step —
  // typing "Durga Puja" pre-selects RELIGIOUS. The moment they pick
  // something themselves, the guess stops overriding them.
  const [type, setType] = useState<EventTone>(DEFAULT_EVENT_TONE);
  const [typeTouched, setTypeTouched] = useState(false);
  const navigate = useNavigate();
  const { confirm, dialog } = useConfirm();

  // How many categories the chosen kind opens the event with — the
  // count the create form shows under the strip.
  const starterCount = PRESET_EVENT_CATEGORIES.filter(p => p.kit === kitForTone(type)).length;

  function startCreate() {
    setCreating(true);
    setName('');
    setDate('');
    setType(DEFAULT_EVENT_TONE);
    setTypeTouched(false);
  }

  function onNameChange(next: string) {
    setName(next);
    if (!typeTouched) setType(eventTone(undefined, undefined, next));
  }

  function onTypeChange(next: EventTone) {
    setTypeTouched(true);
    setType(next);
  }

  function onCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      showBanner({ what: 'Event name is required', why: 'Without a name the event cannot be tracked.', fix: 'Enter a name (e.g. "Cox\'s Bazar trip").' });
      return;
    }
    if (!date) {
      showBanner({ what: 'Event date is required', why: 'The timeline is anchored to the date.', fix: 'Pick a date.' });
      return;
    }
    const id = addEventPlan({
      name: name.trim(),
      // No emoji — the picker is gone from the form. The occasion
      // is read from the NAME, and the plan keeps the empty emoji
      // so nothing invents one for it.
      emoji: '',
      // The kind of occasion, as the user left it. It is stored so
      // it can be corrected later, and so the create form's guess
      // (which the user may simply accept) becomes the event's own
      // answer rather than a guess made again on every read.
      type,
      eventDate: date,
      // No unallocated budget — the event's money is its
      // categories' money, and a total with nothing under it was
      // a third number competing with the two the ticket shows.
      unallocatedBudget: 0,
    });
    setCreating(false);
    navigate(`/plan/event/${id}`);
  }

  async function onDelete(id: string) {
    const ok = await confirm({
      title: 'Delete this event plan?',
      body: 'This is a scratchpad — nothing was recorded in your ledger. The plan and its categories are removed.',
      danger: true,
      confirmLabel: 'Delete',
    });
    if (ok) removeEventPlan(id);
  }

  // Sort by event date ascending.
  const sorted = [...events].sort((a, b) => a.eventDate.localeCompare(b.eventDate));
  const todayISO = today().toISOString().slice(0, 10);

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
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
      <div className="flex flex-wrap justify-between items-end gap-3">
        <div>
          <h1 className="heading h1-screen">Plan an event</h1>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {!creating && (
            <Button variant="primary" onClick={startCreate}>
              <span className="t-13 leading-none">+</span>
              <span>New event</span>
            </Button>
          )}
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════
          THE NEW-EVENT SHEET — the HEAD of a ticket.
          ═══════════════════════════════════════════════════════════ */}
      {creating && (
        <form onSubmit={onCreate} className="event-form">
          <div className="event-form__head">
            <span className="event-form__serial">New ticket</span>
            <span className="event-form__rule" aria-hidden />
            <span className="event-form__serial">Finora</span>
          </div>
          <div className="flex flex-col gap-5">
            {/* The NAME, and nothing else.

                The emoji picker used to sit here, and it was a
                second, louder way of saying the same thing the name
                already says — "this is a wedding" — in a form the
                user had to open a panel to answer. The stamp on the
                card reads the NAME and works out the occasion for
                itself, so the picker only ever got in the way. */}
            <Field label="Event name">
              <Input value={name} onChange={e => onNameChange(e.target.value)} placeholder="Cox's Bazar trip, Wedding, Eid…" autoFocus />
            </Field>
            {/* The KIND of occasion.

                The name already says it — "Durga Puja" is RELIGIOUS,
                "Cox's Bazar trip" is TRIP — so the strip opens on
                the name's answer and the user can leave it alone.
                But a name is a name, not a category: "Toma's wedding
                send-off party" says party before it says wedding,
                and "Trip to Rahim's cousin's wedding" says trip
                before it says wedding. So the strip is there to
                CORRECT the guess, and the user's own pick is stored
                and wins from then on. */}
            <EventTypePicker value={type} onChange={onTypeChange} />
            {/* What the kind brings with it.

                Picking WEDDING does not only stamp the card — it
                opens the event with the wedding list already in it:
                Venue, Catering, Photography, Decor, each dated back
                from the day and each with a first line to type a
                figure into. The user should be able to see that
                before they commit to it. */}
            {type !== 'jade' && (
              <p className="text-muted t-12 -mt-2">
                Starts with {starterCount} {EVENT_KIT_LABELS[kitForTone(type)].toLowerCase()} {starterCount === 1 ? 'category' : 'categories'} — dates and amounts to fill in.
              </p>
            )}
            {/* The date, and nothing else.

                The "Unallocated" field used to sit beside it, but the
                event's money is its CATEGORIES' money — the total is
                the sum of what the user has budgeted per line. An
                unallocated figure on the create form was a third
                number competing with the two the ticket already
                shows (total, still to pay) and, before any category
                existed, it was the only number there was: a total
                with nothing under it.

                The plan still accepts one (the field survives on the
                detail screen for an event that wants a buffer), so
                removing it here loses nothing — it just stops
                asking a question the user cannot yet answer. */}
            <Field label="Event date">
              <DateInput type="date" value={date} onChange={e => setDate(e.target.value)} />
            </Field>
            <div className="flex gap-2">
              <Button variant="outlined-primary" type="submit">Create event</Button>
              <Button variant="outlined-ghost" onClick={() => setCreating(false)}>Cancel</Button>
            </div>
          </div>
        </form>
      )}

      {sorted.length === 0 && !creating && (
        <section className="card">
          <div className="py-10 text-center text-muted">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-surface-2 text-primary mb-2.5">
              <span className="t-30 leading-none" aria-hidden>📅</span>
            </div>
            <div className="t-15 font-semibold text-ink">Plan your first event</div>
            <p className="mt-2 t-13">Set a date. Add categories with their own budgets — the event's total is the sum of category budgets.</p>
            <Button variant="primary" onClick={startCreate} className="mt-4">+ New event</Button>
          </div>
        </section>
      )}

      {sorted.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {sorted.map(ev => (
            <EventPlanCard
              key={ev.id}
              ev={ev}
              todayISO={todayISO}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}

      {dialog}
    </div>
  );
}

/**
 * One event, as a ticket stub.
 *
 * The same paper as the detail screen's ticket, folded down: the
 * name and the date at the top, the money in the middle, the
 * countdown punched into the foot. A perforated edge runs down the
 * left so the card reads as a torn stub rather than a plain box.
 *
 * The Delete button is a SIBLING of the link, not a child — a
 * button inside an anchor is invalid HTML and the click would
 * navigate as well as delete.
 */
function EventPlanCard({
  ev,
  todayISO,
  onDelete,
}: {
  ev: ReturnType<typeof plans.listEventPlans>[number];
  todayISO: string;
  onDelete: (id: string) => void | Promise<void>;
}) {
  const ledger = plans.summariseEventLedger(ev);
  const days = daysBetween(todayISO, ev.eventDate);

  // The stamp's word — what KIND of occasion this is. The event's
  // own stored type, when it has one; otherwise the name's guess.
  const kindLabel = eventKindLabel(ev.type, ev.emoji, ev.name);

  const countClass = [
    'event-card__countn',
    days > 0 && days <= 7 ? 'event-card__countn--soon' : days < 0 ? 'event-card__countn--past' : '',
  ].join(' ');

  const statusText = ledger.overdueCount > 0
    ? `${ledger.overdueCount} overdue`
    : ledger.dueSoonCount > 0
      ? `${ledger.dueSoonCount} due soon`
      : `${ledger.rows.length} ${ledger.rows.length === 1 ? 'cost' : 'costs'}`;

  const statusClass = [
    'event-card__status',
    ledger.overdueCount > 0 ? 'event-card__status--overdue' : ledger.dueSoonCount > 0 ? 'event-card__status--soon' : '',
  ].join(' ');

  return (
    <div className="event-card" style={eventToneStyle(ev.type, ev.emoji, ev.name)}>
      {/* The perforated edge down the card's left. */}
      <span aria-hidden className="event-card__perf" />

      <Link to={`/plan/event/${ev.id}`} className="event-card__link">
        {/* ── SECTION ONE — the event: who, when, how long ── */}
        <div className="event-card__head">
          <div className="event-card__top">
            <div className="min-w-0">
              {/* The TITLE, alone.

                  The emoji used to sit in front of the name. It was
                  a second, louder way of saying the same thing the
                  title already says — and it crowded the left edge,
                  pushing the title into the middle of the card where
                  it has to compete with the date and the countdown
                  for attention. So the title stands on its own, and
                  the emoji's job — saying what KIND of occasion this
                  is — is done by the stamp. */}
              <div className="event-card__name">{ev.name}</div>
              <div className="event-card__when">
                <b>{fmtDateShort(ev.eventDate)}</b> <span>{ev.eventDate.slice(0, 4)}</span>
              </div>
            </div>

            {/* The corner: the DELETE cross on top, the STAMP under
                it.

                The stamp used to sit ABOVE the title, on its own
                line, where it read as a button floating over the
                card and pushed the title down. In the corner it is
                what a stamp on a form actually is — the mark at the
                top edge — and it leaves the title the whole left
                side of the card to itself.

                It sits UNDER the delete cross so the two marks stack
                in one column at the card's edge, and the cross —
                the only thing on the card you can act on — is the
                one you reach for first.

                There is always a word. A plain occasion is the
                GENERAL one — "GENERAL" is true of every event that
                is not one of the four specific kinds, and unlike a
                stamp built from the event's own name ("ASD", "TAX
                RETURN") it is never nonsense. */}
            <div className="event-card__corner">
              <button
                type="button"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); onDelete(ev.id); }}
                className="event-card__del"
                aria-label={`Delete ${ev.name}`}
                title={`Delete ${ev.name}`}
              >
                <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden>
                  <path d="M3 3 L11 11 M11 3 L3 11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </button>
              {kindLabel && <span className="event-card__stamp">{kindLabel}</span>}
            </div>
          </div>

          {/* The countdown — a FIGURE, not a picture.

              The card used to punch a row of little holes along its
              foot, forty of them when the event was months away.
              They read as noise, they ran the width of the card,
              and they pushed the countdown figure into the far
              corner where nothing else was.

              Now the card reads as a stack on the left: the NAME,
              the DATE under it, and the DAYS TO GO under that —
              three lines descending from the title, which is how a
              person reads a name, a date and a countdown. The
              status rides with the countdown. */}
          <div className="event-card__count">
            <span className={countClass}>{days === 0 ? 'Today' : Math.abs(days)}</span>
            <span className="event-card__countk">{days >= 0 ? 'days to go' : 'days past'}</span>
            <span className={statusClass}>{statusText}</span>
          </div>
        </div>

        {/* ── SECTION TWO — the fare ── */}
        <div className="event-card__figures">
          <div className="event-card__fig">
            <span className="event-card__figk">Total</span>
            <span className="event-card__fign">{fmtBDT(ledger.total)}</span>
          </div>
          <div className="event-card__fig">
            <span className="event-card__figk">Still to pay</span>
            <span className="event-card__fign event-card__fign--accent">{fmtBDT(ledger.left)}</span>
          </div>
        </div>
      </Link>
    </div>
  );
}
