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
import { eventStampParts } from '../lib/eventStamp';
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
        /* A ticket is a WIDE document — the body needs room for the
           name and the date, and the stub needs room for a
           crore-plus figure on one line. Two of them side by side
           would crush both, so the list is ONE column. */
        <div className="event-ticket-list">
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
 * How many costs the card's body shows.
 *
 * FIVE, because the card is a ticket and a ticket's body carries an
 * itinerary. The event's itinerary is its costs — so the first few
 * sit here, each with its date, and the rest are counted in the
 * foot.
 *
 * The card is narrow (it is one of TWO on a row), so a cost row is
 * a single line: its name on the left, its date on the right. Five
 * of them fit in the space the money half takes on the other side of
 * the perforation, so the two halves of the card end up the same
 * height and neither one opens a hole in itself.
 *
 * The full list is one tap away on the detail screen.
 */
const MAX_CARD_COSTS = 5;

/**
 * One event, as a TICKET.
 *
 * The list card is the detail screen's ticket, folded down to the
 * size of a card: the BODY carries the event — its name, its date,
 * its first few costs — and the STUB carries the money, torn off
 * along a perforation.
 *
 * It is NARROW. The card used to span the whole page, one to a row,
 * which meant each event was a wide sheet with a stub at one end and
 * a great deal of paper in between. It is now the width of a
 * half-row, so two of them sit side by side — and at that width the
 * cost rows are ONE line each: the name on the left, the date on the
 * right.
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
  const updateEventCategory = useStore(s => s.updateEventCategory);

  // The stamp's word — what KIND of occasion this is. The event's
  // own stored type, when it has one; otherwise the name's guess.
  const kindLabel = eventKindLabel(ev.type, ev.emoji, ev.name);

  // The countdown's own colour: a week away is soon, today is now,
  // and a date that has passed is a warning.
  const punchClass = [
    'event-punch__n',
    days > 0 && days <= 7 ? 'event-punch__n--soon'
      : days > 0 ? '' : days === 0 ? 'event-punch__n--now' : 'event-punch__n--past',
  ].join(' ');

  /* Tick a cost off, right on the card.

     The card is the place the user LOOKS at the itinerary, so it is
     the place they should be able to say "this one is done" — the
     answer belongs beside the thing it answers.

     The box is the COARSE answer: this cost is paid, stop asking.
     A cost whose line items are all ticked is already settled by
     the finer route, and the box shows that too — so the card and
     the detail sheet never disagree about whether a cost is paid.

     Un-ticking clears the flag. A cost settled by its items stays
     settled, because its items really are ticked — the box is only
     ever the coarse override. */
  function onTogglePaid(catId: string, flagSet: boolean) {
    /* The box is checked when the cost is settled, by either route.
       Ticking it SETS the coarse flag; un-ticking it CLEARS the flag.

       A cost settled by its line items — every one of them ticked on
       the detail sheet — is still settled after the flag is cleared,
       because its items really are ticked. The box is the coarse
       override on top of the granular truth, not a replacement for
       it, so the card and the sheet never disagree. */
    updateEventCategory(ev.id, catId, { paid: flagSet ? false : true });
  }

  /* The costs the card SHOWS.

     A SETTLED cost is struck through, not hidden. The itinerary on a card is
     the work still to do — but a PAID cost is not hidden from it.
     It is struck through with its box ticked, because the strike IS
     the information: the user can see at a glance which lines of the
     itinerary are finished and which are still to do. That is a fact
     worth showing, not noise to be hidden.

     The only costs that do NOT appear are the ones pushed past the
     five-row cap, and those are counted in the "+N more" line.

     The stub still carries a paid cost's money in the Total — the
     ticket does not forget it — but it is no longer owed, so it
     drops out of "Still to pay".

     The rows are in DATE ORDER — the same order the detail sheet
     prints them in, from the same helper. The card used to keep the
     plan's own category order (the order the costs were CREATED in),
     so a card opened on an event whose first cost was a Transport
     showed Transport first, while the sheet it opened showed the
     overdue Visa first. One order, one place — the card and the
     sheet now print the same itinerary in the same sequence.

     An ASIDE cost is not on the card. "Set aside" means the user
     kept it but stopped counting it — it is not part of the event's
     arithmetic, and the stub's Total and Still-to-pay already leave
     it out. Printing it on the card put a cost the ticket does not
     count into the ticket's itinerary, and it took up one of the
     five rows that the counted costs were competing for. The sheet
     still shows it, struck through, because the sheet is where the
     user goes to UNSET it. The card is a summary of what the ticket
     counts. */
  const visibleRows = plans.eventRowsInDateOrder(ledger.rows.filter(r => !r.aside));
  /* The "+N more" line counts only the costs pushed past the cap by
     the five-row limit. */
  const hiddenCount = Math.max(0, visibleRows.length - MAX_CARD_COSTS);

  return (
    <article className="event-ticket event-ticket--card" style={eventToneStyle(ev.type, ev.emoji, ev.name)}>
      {/* ── THE BODY — the event itself ───────────────────────── */}
      <div className="event-ticket__body">
        <div className="event-ticket__head">
          <div className="min-w-0">
            {/* The TITLE, alone.

                The emoji used to sit in front of the name. It was a
                second, louder way of saying the same thing the title
                already says — and it crowded the left edge, pushing
                the title into the middle of the card where it has to
                compete with the date and the countdown for
                attention. So the title stands on its own, and the
                emoji's job — saying what KIND of occasion this is —
                is done by the stamp. */}
            <div className="event-ticket__name">{ev.name}</div>
            <div className="event-ticket__when">
              {fmtDateShort(ev.eventDate)} {ev.eventDate.slice(0, 4)}
            </div>
          </div>

          {/* The corner: the STAMP.

              The stamp used to sit ABOVE the title, on its own line,
              where it read as a button floating over the card and
              pushed the title down. In the corner it is what a stamp
              on a form actually is — the mark at the top edge — and
              it leaves the title the whole left side of the card to
              itself.

              It sits at the TOP of the corner, on the same line as
              the title's first row, because that is where a stamp
              belongs: it is the document's own mark, and it reads as
              one only when it is level with the thing it stamps.

              There is always a word. A plain occasion is the GENERAL
              one — "GENERAL" is true of every event that is not one
              of the four specific kinds, and unlike a stamp built
              from the event's own name ("ASD", "TAX RETURN") it is
              never nonsense. */}
          <div className="event-ticket__corner">
            {kindLabel && (
              <span className="event-ticket__stamp event-ticket__stamp--open">{kindLabel}</span>
            )}
          </div>
        </div>

        {/* The itinerary — the event's costs.

            A ticket's body carries an itinerary, and the event's
            itinerary is its costs. Each row is ONE line: a tick box,
            the cost's name, then its date on the right. The card is
            narrow — it is one of two on a row — so a row with the
            money on it as well would wrap, and the body would grow
            taller than the money half beside it.

            The body's own height is what decides the card's height,
            and the stub beside it has three facts to print. Five
            costs is what keeps the two halves near enough the same
            height that neither one opens a hole in itself. */}
        <div className="event-ticket__costs">
          {visibleRows.slice(0, MAX_CARD_COSTS).map(row => {
            const stamp = eventStampParts(row);
            return (
            <div
              key={row.cat.id}
              className={[
                'event-ticket__cost',
                row.settled ? 'event-ticket__cost--paid' : '',
                stamp.tone === 'past' ? 'event-ticket__cost--overdue' : '',
              ].join(' ')}
            >
              {/* The tick box.

                  It is the card's own verb: this cost is paid. The
                  box shows ticked when the cost is settled, whether
                  that happened here or on the detail sheet — so the
                  card never contradicts the sheet it opens.

                  The box is a SIBLING of the card's link, not a
                  child of it — a button inside an anchor is invalid
                  HTML and the click would navigate as well as tick. */}
              <button
                type="button"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); onTogglePaid(row.cat.id, row.cat.paid === true); }}
                aria-pressed={row.settled}
                aria-label={`Mark ${row.cat.name} as ${row.settled ? 'not paid' : 'paid'}`}
                className={['event-ticket__tick', row.settled ? 'event-ticket__tick--on' : ''].join(' ')}
              >
                <svg width="9" height="9" viewBox="0 0 10 10" fill="none" aria-hidden>
                  <path d="M1.5 5.2 L4 7.6 L8.5 2.6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              {/* The cost's NAME.

                  It turns RED when the cost is overdue — past its date
                  and still unpaid. That is the one thing on the card
                  that needs the user now, and it has to be findable
                  without opening the event.

                  The card prints NO DATE. The date is on the detail
                  sheet, where there is room for it; on a card that is
                  half a sheet wide, a date is a column of noise that
                  pushes the names out. So the card says what it can
                  say in one word — this one is late — and leaves the
                  when to the sheet.

                  The judgement itself still comes from ONE place —
                  `lib/eventStamp.ts` — the same helper the sheet
                  uses, so the card and the sheet can never disagree
                  about whether a cost is overdue. */}
              <span className="event-ticket__costn">{row.cat.name}</span>
            </div>
            );
          })}
          {visibleRows.length === 0 && (
            <div className="event-ticket__cost event-ticket__cost--more">
              <span className="event-ticket__costn event-ticket__costn--none">No costs yet</span>
            </div>
          )}
          {hiddenCount > 0 && (
            <div className="event-ticket__cost event-ticket__cost--more">
              <span className="event-ticket__costn event-ticket__costn--more">
                +{hiddenCount} more
              </span>
            </div>
          )}
        </div>
      </div>

      {/* ── THE STUB — the money, torn off along the perforation ── */}
      <div className="event-ticket__stub">
        <div className="event-punch">
          <div className="event-punch__k">
            {days >= 0 ? 'Days left' : 'Days past'}
          </div>
          <div className={punchClass}>
            {/* The figure is wrapped so the number and the unit are
                two real boxes — a bare text node in a flex row is an
                anonymous item, which cannot be measured and cannot be
                given a width of its own. */}
            <span className="event-punch__v">
              {days === 0 ? 'Today' : Math.abs(days)}
            </span>
          </div>
          {days > 0 && (
            <div className="event-punch__d">to go</div>
          )}
        </div>

        <div className="event-stubmoney">
          <div className="event-stubrow">
            <span className="event-stubrow__k">Total</span>
            <span className="event-stubrow__n">{fmtBDT(ledger.total)}</span>
          </div>
          <div className="event-stubrow event-stubrow--big">
            <span className="event-stubrow__k">Still to pay</span>
            <span className="event-stubrow__n">{fmtBDT(ledger.left)}</span>
          </div>
        </div>
      </div>

      {/* The link covers the whole ticket, and sits UNDER the delete
          cross — so the card is one big target, and the cross is
          still the only thing on it you can act on. */}
      <Link
        to={`/plan/event/${ev.id}`}
        className="event-ticket__link"
        aria-label={`${ev.name}. ${kindLabel}. ${fmtBDT(ledger.total)} total, ${fmtBDT(ledger.left)} still to pay.`}
      />

      {/* The delete cross, in the card's TOP RIGHT corner.

          A CONTROL, not a mark: it sits on the card's own edge, out
          of the document's content, and it shows itself only when
          the card is reached for — so a list of tickets is not a
          list of crosses.

          It is a SIBLING of the link — a button inside an anchor is
          invalid HTML, and the click would navigate as well as
          delete. */}
      <button
        type="button"
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); onDelete(ev.id); }}
        className="event-ticket__del"
        aria-label={`Delete ${ev.name}`}
        title={`Delete ${ev.name}`}
      >
        <svg width="12" height="12" viewBox="0 0 14 14" fill="none" aria-hidden>
          <path d="M3 3 L11 11 M11 3 L3 11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
    </article>
  );
}
