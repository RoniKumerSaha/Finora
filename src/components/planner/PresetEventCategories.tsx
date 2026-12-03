/**
 * PresetEventCategories — kit-aware preset picker for the Event Planner.
 *
 * Mirrors the Month Planner's `PresetBudgetCards` pattern but with
 * three event-specific adaptations:
 *
 *   1. **Kit selector** — Wedding / Trip / Eid / Party / Generic tabs
 *      along the top. Auto-suggests the most likely kit from the
 *      event name; the user can flip between kits freely.
 *
 *   2. **Date seeding** — each preset ships with a
 *      `suggestedOffsetDays` (e.g. -7, -3, 0, +7). On tap, the
 *      category is added with `dueDate = eventDate + offset`, so the
 *      timeline auto-populates. The user can edit the date inside
 *      the category editor.
 *
 *   3. **Default line item** — each preset carries a
 *      `defaultItemLabel` (e.g. "Tickets", "Per-plate cost"). The
 *      first line item is auto-seeded with that label and amount 0
 *      so the user can immediately type the cost — same gesture as
 *      the 'Main cost' seed for custom categories.
 *
 * The panel auto-collapses once the user has any categories, exactly
 * like the Month Planner. Tap a tile that's NOT in the plan to add it.
 * Tap a tile that IS in the plan (checkmark) to remove it (with
 * confirm, since removal discards the budget the user might have
 * typed). The checkmark tile stays visible — users can flip between
 * added / removed without leaving the picker.
 *
 * `Add all` and `Remove all` are always available in the header.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../../domain/store';
import { useConfirm } from '../ConfirmDialog';
import type { EventPlan } from '../../domain/types';
import {
  PRESET_EVENT_CATEGORIES,
  EVENT_KIT_LABELS,
  type EventKit,
  type PresetEventCategory,
} from '../../lib/categoryEmoji';

/** Shifts an ISO date by N days (negative = earlier). Returns the
 *  empty string if the source doesn't parse, so an in-the-past event
 *  with no offset still seeds `undefined` (no due date) rather than
 *  surfacing `1970-01-01`. */
function shiftDateISO(iso: string | undefined, days: number): string | undefined {
  if (!iso) return undefined;
  const d = new Date(iso + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return undefined;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Heuristic kit suggestion from the event name. Used only to seed the
 * initial active tab; the user can change it. Looks for the kit's
 * label (English) as a whole-word substring. Misses → Generic (which
 * is always available anyway).
 */
function suggestKit(eventName: string | undefined): EventKit {
  const name = (eventName ?? '').toLowerCase();
  if (/\bwedding|byah\b|বিয়ে|shadi\b/i.test(name)) return 'wedding';
  if (/\btrip|tour|travel|vacation|holiday\b/i.test(name)) return 'trip';
  // Religious-occasion kit is intentionally broad — any faith-based
  // celebration. We match across faiths because the kit itself is
  // generic (no per-clergy presets). Order: eid → puja → christmas →
  // vesak etc., so the heuristic never stalls on ties.
  if (/\beid|puja|pooja|christmas|vesak|diwali|buddha|holi|ramadan|navratri|দূর্গা|পূজা/i.test(name)) return 'religious';
  if (/\bbirthday|party|anniversary\b/i.test(name)) return 'party';
  return 'generic';
}

const KIT_ORDER: EventKit[] = ['wedding', 'trip', 'religious', 'party', 'generic'];

export function PresetEventCategories({ plan }: { plan: EventPlan }) {
  const addEventCategories = useStore(s => s.addEventCategories);
  const removeEventCategory = useStore(s => s.removeEventCategory);
  const showBanner = useStore(s => s.showBanner);
  const { confirm, dialog: confirmDialog } = useConfirm();

  // Active kit starts at the heuristic-suggested one, falls back to
  // generic. The user can flip freely.
  const [activeKit, setActiveKit] = useState<EventKit>(() => suggestKit(plan.name));

  // Auto-collapse once the user already has categories — the picker
  // is a starter tool, not a working surface. Re-open with
  // "Browse presets" any time.
  const [expanded, setExpanded] = useState(plan.categories.length === 0);

  /* The panel also folds itself away the moment the first cost
     lands. `useState` only seeds on mount, and the picker is
     mounted BEFORE the user has added anything — so without this
     the panel stayed open and swallowed the whole ticket. The ref
     guards against yanking it shut under the user: once they have
     opened it deliberately, it stays open. */
  const openedByHand = useRef(false);
  const hadCategories = useRef(plan.categories.length > 0);
  useEffect(() => {
    const has = plan.categories.length > 0;
    if (has && !hadCategories.current && !openedByHand.current) {
      setExpanded(false);
    }
    hadCategories.current = has;
  }, [plan.categories.length]);

  const existing = plan.categories;
  const existingNames = useMemo(
    () => new Set(existing.map(c => c.name.toLowerCase())),
    [existing],
  );

  // Filtered tiles for the active kit.
  const tiles: PresetEventCategory[] = useMemo(
    () => PRESET_EVENT_CATEGORIES.filter(p => p.kit === activeKit),
    [activeKit],
  );

  /* The counter belongs to the KIT ON SCREEN.

     It used to count across the whole catalog ("21 of 53 added")
     while the grid showed one kit — two numbers that had no
     relationship to each other, and the user could never tell which
     of the 53 the 21 referred to. Now the count is the active
     kit's: "6 of 9 added" beside nine tiles the user can see. */
  const kitAdded = useMemo(
    () => tiles.filter(t => existingNames.has(t.name.toLowerCase())).length,
    [tiles, existingNames],
  );
  const kitMissing = tiles.length - kitAdded;

  // The catalog-wide count still matters for the COLLAPSED headline,
  // which speaks about the presets in the plan as a whole.
  const totalAcrossKits = PRESET_EVENT_CATEGORIES.length;
  const addedCount = useMemo(
    () => PRESET_EVENT_CATEGORIES.filter(p => existingNames.has(p.name.toLowerCase())).length,
    [existingNames],
  );
  const missingCount = totalAcrossKits - addedCount;
  const allAdded = missingCount === 0;

  function addTiles(targets: PresetEventCategory[]) {
    if (targets.length === 0) return;
    addEventCategories(
      plan.id,
      targets.map(t => ({
        emoji: t.emoji,
        name: t.name,
        budget: 0,
        planned: 0,
        dueDate: shiftDateISO(plan.eventDate, t.suggestedOffsetDays),
        defaultItemLabel: t.defaultItemLabel,
      })),
    );
  }

  function addOne(tile: PresetEventCategory) {
    addTiles([tile]);
  }

  async function removeOne(name: string) {
    const target = existing.find(c => c.name.toLowerCase() === name.toLowerCase());
    if (!target) return;
    const ok = await confirm({
      title: `Remove “${target.name}”?`,
      body: 'This category and its line items will be taken out of this event\u2019s plan.',
      dangerText: 'Any budget you set on it is removed.',
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!ok) return;
    removeEventCategory(plan.id, target.id);
    showBanner({
      kind: 'info',
      what: `Removed “${target.name}”`,
      why: 'The preset is back in the picker — add it again any time.',
      fix: 'Tap Save plan to keep the change.',
    });
  }

  function addAll() {
    // Kit-scoped: when the user is on the Wedding tab, "Add all" means
    // "add the Wedding starter kit". This is the natural "predefined
    // event" gesture — pick a kit, get its categories with seeded dates.
    const missing = tiles.filter(t => !existingNames.has(t.name.toLowerCase()));
    if (missing.length === 0) return;
    addTiles(missing);
    showBanner({
      kind: 'success',
      what: `${missing.length} ${EVENT_KIT_LABELS[activeKit]} categor${missing.length === 1 ? 'y' : 'ies'} added`,
      why: 'Dates suggested relative to the event, each with a starting line item. Tap any category below to adjust.',
      fix: 'Flip tabs to add from another kit, or tap Save plan when you\u2019re done.',
    });
  }

  async function removeAllPresets() {
    const targets = existing.filter(c => {
      const key = c.name.toLowerCase();
      return PRESET_EVENT_CATEGORIES.some(t => t.name.toLowerCase() === key);
    });
    if (targets.length === 0) return;
    const ok = await confirm({
      title: `Remove all ${targets.length} preset categor${targets.length === 1 ? 'y' : 'ies'}?`,
      body: 'Every preset category you added will be taken out of this event\u2019s plan.',
      dangerText: 'Any budgets + line items you set on these categories are removed. Custom categories (not from this list) stay.',
      confirmLabel: `Remove ${targets.length}`,
      danger: true,
    });
    if (!ok) return;
    // One store action per category so dirty flips are explicit; the
    // alternative (single bulk remove helper) isn't worth a new
    // domain method for a one-shot gesture like this.
    for (const c of targets) removeEventCategory(plan.id, c.id);
    showBanner({
      kind: 'info',
      what: `Removed ${targets.length} categor${targets.length === 1 ? 'y' : 'ies'}`,
      why: 'All preset categories are back in the picker — add what you need, then save.',
      fix: 'Tap Save plan to keep the change.',
    });
  }

  return (
    <section
      aria-label="Quick add event categories"
      className="rounded-card border border-border p-4 sm:p-5 flex flex-col gap-4"
      style={{ background: 'var(--surface-2)' }}
    >
      {/* The head — the panel's name, its state, and the way in or
          out. ONE row. The old panel had a second row of bulk
          actions here, and then a THIRD row of kit chips below
          that; the three rows competed with each other and the
          user could not tell which button did what. Now the kit
          chips are the only kit control, and the bulk actions
          live with the kit they act on. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex items-center gap-3">
          <div
            aria-hidden
            className="w-9 h-9 rounded-full bg-primary/10 inline-flex items-center justify-center shrink-0 text-primary"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M8 2 L8 9 M5 6 L8 9 L11 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M3 13 H13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="font-semibold t-15 text-ink flex items-center gap-2 flex-wrap">
              <span>
                {expanded
                  ? 'Quick start'
                  : allAdded
                    ? `All ${totalAcrossKits} presets added`
                    : `${missingCount} preset${missingCount === 1 ? '' : 's'} ready to add`}
              </span>
              {addedCount > 0 && !expanded && (
                <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-pill bg-primary/15 t-11 font-bold tabular text-primary border border-primary/30">
                  {addedCount} in plan
                </span>
              )}
            </div>
            <div className="t-12 text-muted mt-0.5 truncate">
              {expanded
                ? 'Pick a kit, tap tiles to add. Dates suggested relative to the event.'
                : allAdded
                  ? 'Tap "Browse presets" to remove individual categories, or "Remove all" to start over.'
                  : 'Wedding, trip, religious occasions, party — pick a kit and drop in the basics.'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          {/* The disclosure.

              It used to be a SOLID PRIMARY button — a bright green
              block that out-shouted everything else on the ticket,
              including the money. But green is the app's colour for
              "this is money" and "this is active": the kit chip, the
              tiles' plus signs, the paid figures. Spending it on a
              disclosure spends it on nothing.

              So it is an OUTLINE, in the same quiet language as the
              "✓ Add Generic kit" button below it. The green arrives
              on hover and on focus, when the user has actually
              reached for it — which is the only moment it should
              be loud.

              The caret points the way the panel will move: DOWN
              when it is closed (there is something below to open),
              UP when it is open (there is something above to
              close). */}
          <button
            type="button"
            onClick={() => { openedByHand.current = true; setExpanded(v => !v); }}
            aria-expanded={expanded}
            className={[
              'group inline-flex items-center gap-2 px-3 py-1.5 rounded-btn t-12 font-semibold whitespace-nowrap transition',
              'bg-transparent border border-border text-muted',
              'hover:border-primary hover:text-primary',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:border-primary focus-visible:text-primary',
            ].join(' ')}
          >
            {expanded ? (
              <>
                Collapse
                <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden
                  className="transition-transform duration-200 group-hover:-translate-y-px">
                  <path d="M3 4.5 L6 7.5 L9 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </>
            ) : (
              <>
                Browse presets
                <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden
                  className="transition-transform duration-200 group-hover:translate-y-px">
                  <path d="M3 7.5 L6 4.5 L9 7.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </>
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <>
          {/* The kit strip — the ONLY kit control.

              Each chip carries its own progress ("3/16"), so the
              user can see at a glance which kit they have already
              worked through. The chips are also the scope of the
              panel's actions: the button below acts on the kit
              that is lit, and says so by name. */}
          <div
            role="tablist"
            aria-label="Event kit"
            className="flex flex-wrap gap-1.5"
          >
            {KIT_ORDER.map(kit => {
              const isActive = kit === activeKit;
              const kitTotal = PRESET_EVENT_CATEGORIES.filter(p => p.kit === kit).length;
              const kitCount = PRESET_EVENT_CATEGORIES.filter(
                p => p.kit === kit && existingNames.has(p.name.toLowerCase()),
              ).length;
              return (
                <button
                  key={kit}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveKit(kit)}
                  className={[
                    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-pill t-12 font-semibold border transition',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                    isActive
                      ? 'bg-transparent text-primary border-primary'
                      : 'bg-transparent border-border text-muted hover:border-primary hover:text-primary',
                  ].join(' ')}
                >
                  <span>{EVENT_KIT_LABELS[kit]}</span>
                  <span
                    className={[
                      't-10 tabular px-1 py-px rounded-pill',
                      isActive
                        ? 'bg-primary-soft text-primary'
                        : 'bg-surface-2 text-muted',
                    ].join(' ')}
                  >
                    {kitCount}/{kitTotal}
                  </span>
                </button>
              );
            })}
          </div>

          {/* The kit's own actions — one row, sitting with the kit
              it acts on.

                  The old panel spread these across two places: a
                  header row that said "Add Generic kit" while the
                  grid below showed the Generic kit, and a footer
                  that said "Remove all added" beside a header
                  button that said "Remove all" and did exactly the
                  same thing. Two names for one action is a bug in
                  the interface, not a choice.

                  So: one button that adds the lit kit, one that
                  removes everything the presets added, and the
                  counter between them describes the kit on screen
                  — "6 of 9 added" beside nine visible tiles. */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border/60">
            <div className="t-12 text-muted">
              <b className="text-ink">{kitAdded}</b> of {tiles.length} added
              {/* `--muted-2` measured 2.55:1 on this panel's paper —
                 short of the 4.5:1 the app holds. `--muted` holds it. */}
              <span className="text-muted"> · {EVENT_KIT_LABELS[activeKit]} kit</span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {kitMissing > 0 && (
                <button
                  type="button"
                  onClick={addAll}
                  title={`Add every missing ${EVENT_KIT_LABELS[activeKit]} preset`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-btn t-12 font-semibold whitespace-nowrap transition bg-transparent border border-border text-muted hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden>
                    <path d="M2 6 L5 9 L10 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  Add {EVENT_KIT_LABELS[activeKit]} kit
                </button>
              )}
              {addedCount > 0 && (
                <button
                  type="button"
                  onClick={removeAllPresets}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-btn t-12 font-semibold whitespace-nowrap transition bg-transparent border border-border text-muted hover:text-danger hover:border-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/40"
                >
                  <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden>
                    <path d="M2 2 L10 10 M10 2 L2 10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                  Remove all added
                </button>
              )}
            </div>
          </div>

          {/* The tiles. Four columns, not five — at five the names
              truncated to "Ven…", which is no name at all. */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
            {tiles.map(tile => {
              const added = existingNames.has(tile.name.toLowerCase());
              const suggested = tile.suggestedOffsetDays;
              // Render the offset as a short hint on the tile so the
              // user can see at a glance that "Catering" comes 3 days
              // before the event and they don't need to edit the date.
              const offsetHint =
                suggested === 0
                  ? 'On event day'
                  : suggested > 0
                    ? `+${suggested}d after`
                    : `${suggested}d before`;
              return (
                <button
                  key={`${tile.kit}-${tile.name}`}
                  type="button"
                  onClick={() => added ? removeOne(tile.name) : addOne(tile)}
                  title={
                    added
                      ? `Remove ${tile.name} from this event`
                      : `Add ${tile.name} — ${offsetHint}`
                  }
                  aria-pressed={added}
                  className={[
                    'group rounded-input border text-left px-3 py-2.5 flex items-center gap-2.5 transition',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                    added
                      ? 'bg-primary/10 border-primary text-ink hover:bg-primary/15'
                      : 'bg-surface border-border hover:border-primary hover:-translate-y-0.5',
                  ].join(' ')}
                >
                  <span className="shrink-0 t-18 leading-none" aria-hidden>
                    {tile.emoji}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block t-13 font-semibold text-ink truncate">
                      {tile.name}
                    </span>
                    <span className="block t-10 text-muted truncate">
                      {added ? 'Added' : offsetHint}
                    </span>
                  </span>
                  {added ? (
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 14 14"
                      fill="none"
                      aria-hidden
                      className="shrink-0 text-muted group-hover:text-danger transition"
                    >
                      <path d="M3 3 L11 11 M11 3 L3 11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                  ) : (
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 14 14"
                      fill="none"
                      aria-hidden
                      className="shrink-0 text-muted group-hover:text-primary transition"
                    >
                      <path d="M7 1.5 V12.5 M1.5 7 H12.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                  )}
                </button>
              );
            })}
          </div>

          {/* The seeding rule — one line, so the user knows what to
              expect from a tile's date. */}
          <div className="t-11 text-muted pt-3 border-t border-border/60 flex flex-wrap gap-x-4 gap-y-1">
            <span>
              Dates land at <b className="text-ink">event date + offset</b>. Adjust per category.
            </span>
            {activeKit === 'generic' && (
              <span>Generic covers events that don't fit the named kits.</span>
            )}
            {activeKit === 'religious' && (
              <span>Religious covers faith-based occasions — Eid, Puja, Christmas, Buddha Purnima, etc. Add your own clergy presets.</span>
            )}
          </div>
        </>
      )}
      {confirmDialog}
    </section>
  );
}
