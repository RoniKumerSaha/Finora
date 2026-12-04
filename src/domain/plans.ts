/**
 * plans.ts — pure CRUD for the Month Planner and Event Planner
 * scratchpads (PRD §9.14 + §9.15).
 *
 * Pure-scratch — these entities never touch `state.transactions`. They
 * exist to let the user sketch what they intend to spend in a given
 * month / for a given event, separately from what they actually record.
 *
 * The Month Planner is keyed by calendar month (`YYYY-MM`). The Event
 * Planner is keyed by event id. Both auto-persist on every mutation
 * (see `runPlan` in store.ts) — no Save / Reset UI is needed.
 */
import type {
  EventPlan,
  EventTone,
  ISODate,
  MonthPlan,
  PlanCategory,
  PlanItem,
  State,
} from './types';
import { uid } from './ids';
import { daysBetween } from './math';
import { PRESET_EVENT_CATEGORIES } from '../lib/categoryEmoji';
import { kitForTone } from '../lib/eventTone';

/** Day in milliseconds. Single source for the "days to go" arithmetic. */
export const MS_PER_DAY = 86_400_000;

/**
 * Rotation of tonal hints for jars / categories. Indexed positionally
 * (category #0 → primary, #1 → accent, …). Single source for the
 * planner UIs.
 */
export const PLAN_TONES: NonNullable<PlanCategory['tone']>[] = [
  'primary', 'accent', 'info', 'warn', 'violet', 'danger', 'success',
];

/** '+1 month' / '-1 month' on a YYYY-MM key, clamped to month boundaries. */
export function shiftMonthKey(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, (m ?? 1) - 1 + delta, 1);
  return monthKey(d);
}

/* ─────────────────────────────────────────────────────────────────────
   Month Planner
   ──────────────────────────────────────────────────────────────────────*/

/** Returns the YYYY-MM key for a Date (or today). */
export function monthKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/** "August 2026" — display label for a YYYY-MM key. */
export function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  const months = ['January','February','March','April','May','June',
                  'July','August','September','October','November','December'];
  return `${months[(m ?? 1) - 1]} ${y}`;
}

export function getMonthPlan(state: State, key: string): MonthPlan | undefined {
  return state.monthPlans.find(p => p.key === key);
}

export function ensureMonthPlan(state: State, key: string): MonthPlan {
  return getMonthPlan(state, key) ?? {
    key,
    plannedIncome: 0,
    categories: [],
  };
}

/**
 * Patch a field on a MonthPlan. The plan is created on demand if it
 * doesn't exist (typical: user lands on /plan and we want to start
 * editing without a separate "create" step). Every mutation auto-
 * persists via `runPlan` in store.ts — no dirty/savedAt fields
 * needed.
 */
export function patchMonthPlan(
  state: State,
  key: string,
  patch: Partial<Omit<MonthPlan, 'key'>>,
): State {
  const existing = getMonthPlan(state, key);
  // Build the merged plan: defaults first, then any existing draft, then
  // the patch.
  const next: MonthPlan = {
    key,
    plannedIncome: 0,
    categories: [],
    ...existing,
    ...patch,
  };
  // Keep the plan's position in the array stable. Re-appending it at
  // the tail would reorder `monthPlans` on every edit, which breaks
  // any consumer that resolves a plan by index and churns the cloud
  // payload's order. New plans are appended; existing ones are
  // replaced in place.
  const idx = state.monthPlans.findIndex(p => p.key === key);
  if (idx === -1) {
    return { ...state, monthPlans: [...state.monthPlans, next] };
  }
  const list = [...state.monthPlans];
  list[idx] = next;
  return { ...state, monthPlans: list };
}

export function addMonthCategory(state: State, key: string, cat: Omit<PlanCategory, 'id'>): State {
  const plan = ensureMonthPlan(state, key);
  return patchMonthPlan(state, key, {
    categories: [...plan.categories, { id: uid(), ...cat }],
  });
}

export function updateMonthCategory(state: State, key: string, id: string, patch: Partial<PlanCategory>): State {
  const plan = ensureMonthPlan(state, key);
  return patchMonthPlan(state, key, {
    categories: plan.categories.map(c => c.id === id ? { ...c, ...patch } : c),
  });
}

export function removeMonthCategory(state: State, key: string, id: string): State {
  const plan = ensureMonthPlan(state, key);
  return patchMonthPlan(state, key, {
    categories: plan.categories.filter(c => c.id !== id),
  });
}

/**
 * Set or clear the "aside" flag on a category — the eye's state.
 *
 * An aside category stays in the plan (the user still sees it, can
 * still edit it) but stops counting toward the month's Total. It is
 * the reversible half of the row's two verbs: the eye says "keep it,
 * don't count it", the ✕ says "drop it".
 */
export function setMonthCategoryAside(
  state: State,
  key: string,
  id: string,
  aside: boolean,
): State {
  return updateMonthCategory(state, key, id, { aside });
}

/**
 * Batch-set the budget on every PlanCategory whose id appears in `ids`.
 * Categories not in the list are left untouched. Used by the
 * "batch update budget" affordance on /plan/month — a single store
 * write replaces N per-card edits so the UI doesn't re-render N times.
 *
 * Silently no-ops on unknown ids so a stale selection (e.g. a card
 * removed while the picker was open) doesn't throw.
 *
 * Returns the number of categories actually changed so callers can
 * report truthfully instead of showing an unconditional success.
 */
export function batchUpdateMonthCategoryBudget(
  state: State,
  key: string,
  ids: string[],
  budget: number,
): { state: State; changed: number } {
  if (ids.length === 0) return { state, changed: 0 };
  const plan = ensureMonthPlan(state, key);
  const idSet = new Set(ids);
  let touched = 0;
  const nextCats = plan.categories.map(c => {
    if (!idSet.has(c.id)) return c;
    if (Number(c.budget) === budget) return c;
    touched++;
    return { ...c, budget };
  });
  if (touched === 0) return { state, changed: 0 };
  return { state: patchMonthPlan(state, key, { categories: nextCats }), changed: touched };
}

/**
 * Batch-set the budget on every PlanCategory using a per-id map.
 * Used by the percent-mode batch editor where each card's bump is
 * based on its own current value. Single store write. Unknown ids are silently skipped.
 *
 * Returns the number of categories actually changed.
 */
export function batchUpdateMonthCategoryBudgetMap(
  state: State,
  key: string,
  budgetMap: Record<string, number>,
): { state: State; changed: number } {
  const ids = Object.keys(budgetMap);
  if (ids.length === 0) return { state, changed: 0 };
  const plan = ensureMonthPlan(state, key);
  let touched = 0;
  const nextCats = plan.categories.map(c => {
    const next = budgetMap[c.id];
    if (next === undefined) return c;
    if (Number(c.budget) === next) return c;
    touched++;
    return { ...c, budget: next };
  });
  if (touched === 0) return { state, changed: 0 };
  return { state: patchMonthPlan(state, key, { categories: nextCats }), changed: touched };
}

/**
 * Add multiple categories in a single store write. Used by the
 * "add all preset cards" affordance on /plan/month. Each preset card
 * starts with budget 0 so the user can quickly edit and use for
 * planning. Idempotent on name collisions — duplicate names are
 * appended with " (n)" so the user doesn't lose any prior data.
 */
export function addMonthCategories(
  state: State,
  key: string,
  cats: ReadonlyArray<Omit<PlanCategory, 'id'>>,
): State {
  if (cats.length === 0) return state;
  const plan = ensureMonthPlan(state, key);
  const existingNames = new Set(plan.categories.map(c => c.name.toLowerCase()));
  const additions: PlanCategory[] = [];
  for (let i = 0; i < cats.length; i++) {
    const base = cats[i];
    let name = base.name;
    let suffix = 2;
    while (existingNames.has(name.toLowerCase())) {
      name = `${base.name} (${suffix++})`;
    }
    existingNames.add(name.toLowerCase());
    const tone = plans_TONE_AT(plan.categories.length + additions.length);
    additions.push({
      id: uid(),
      emoji: base.emoji,
      name,
      budget: base.budget,
      planned: base.planned,
      tone,
    });
  }
  return patchMonthPlan(state, key, {
    categories: [...plan.categories, ...additions],
  });
}

/** Tone picker that wraps when we run out of palette slots. */
function plans_TONE_AT(idx: number): NonNullable<PlanCategory['tone']> {
  return PLAN_TONES[idx % PLAN_TONES.length];
}

/* ─────────────────────────────────────────────────────────────────────
   Event Planner
   ──────────────────────────────────────────────────────────────────────*/

export function listEventPlans(state: State): EventPlan[] {
  return state.eventPlans;
}

export function getEventPlan(state: State, id: string): EventPlan | undefined {
  return state.eventPlans.find(p => p.id === id);
}

export function addEventPlan(
  state: State,
  input: { name: string; emoji?: string; type?: EventTone; eventDate: ISODate; unallocatedBudget?: number },
): { state: State; id: string } {
  const id = uid();
  // The event's overall budget is no longer a free-form input — it
  // derives from `Σ category.budget` (see `summariseEventPlan`). The
  // create form instead offers an optional "Unallocated" field that,
  // if > 0, seeds a single catch-all category so the user can enter a
  // top-down ballpark without having to split it across categories
  // upfront. We store `budget: 0` on the event itself and let the
  // derived sum pick up the category's budget on the very first read.
  //
  // Every event is auto-persisted on the next mutation (see
  // `runPlan` in store.ts); no dirty/savedAt fields needed.
  const unallocated = Math.max(0, Number(input.unallocatedBudget) || 0);
  const categories: EventPlan['categories'] = unallocated > 0
    ? [{
        id: uid(),
        emoji: '🪙',
        name: 'Unallocated',
        budget: unallocated,
        planned: 0,
        items: [],
      }]
    // Choosing WEDDING hands the user a WEDDING plan — the
    // categories a wedding actually has, each dated back from the
    // event day and each with a first line item to type a figure
    // into. That is the "predefined event" gesture: pick a kind, get
    // its starter list, then edit.
    : presetCategoriesForType(input.type, input.eventDate);
  const plan: EventPlan = {
    id,
    name: input.name.trim(),
    emoji: input.emoji,
    // The kind of occasion the user picked. Stored so it can be
    // corrected later — a guess the user cannot overrule is not an
    // answer. Left undefined when nothing was picked, in which case
    // the tone falls back to a guess from the name.
    type: input.type,
    eventDate: input.eventDate,
    budget: 0,
    planned: 0,
    categories,
  };
  return { state: { ...state, eventPlans: [...state.eventPlans, plan] }, id };
}

/**
 * The preset rows a kind of occasion opens with.
 *
 * Choosing WEDDING on the create form should hand the user a WEDDING
 * plan — the categories a wedding actually has, each with its date
 * counted back from the event day and a first line item to type a
 * figure into. That is the "predefined event" gesture: pick a kind,
 * get its starter list, then edit.
 *
 * A GENERAL event gets nothing. The generic kit's rows are placeholders
 * ("Other", "Venue", "Food") rather than a real occasion's list, and
 * seeding an event with them would be noise the user has to delete.
 */
export function presetCategoriesForType(
  type: EventTone | undefined,
  eventDate: ISODate,
): EventPlan['categories'] {
  if (!type) return [];
  const kit = kitForTone(type);
  // GENERAL is the plain occasion and its kit's rows are
  // placeholders — "Other", "Venue", "Food" — not a real list of
  // anything. Seeding an event with them would be noise the user
  // has to delete, so a plain event starts empty.
  if (kit === 'generic') return [];
  const presets = PRESET_EVENT_CATEGORIES.filter(p => p.kit === kit);
  return presets.map((p, i) => ({
    id: uid(),
    emoji: p.emoji,
    name: p.name,
    budget: 0,
    planned: 0,
    dueDate: shiftISODate(eventDate, p.suggestedOffsetDays),
    tone: plans_TONE_AT(i),
    items: p.defaultItemLabel.trim()
      ? [{ id: uid(), label: p.defaultItemLabel.trim(), amount: 0, done: false }]
      : [],
  }));
}

/** Shifts an ISO date by N days (negative = earlier). */
function shiftISODate(iso: ISODate, days: number): ISODate {
  const d = new Date(iso + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return iso;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Give an event the starter list for a kind of occasion — but only
 * when it has no categories of its own.
 *
 * This is what happens when the user changes the type of an event
 * they have just made: picking WEDDING on an empty event should fill
 * it with the wedding list. But an event the user has already filled
 * in is THEIR plan, and swapping its categories out from under them
 * would throw away their work. So the starter list is offered only to
 * an empty plan.
 */
export function seedEventForType(
  state: State,
  id: string,
  type: EventTone,
): State {
  const plan = getEventPlan(state, id);
  if (!plan) return state;
  if (plan.categories.length > 0) return state;
  const categories = presetCategoriesForType(type, plan.eventDate);
  if (categories.length === 0) return state;
  return updateEventPlan(state, id, { categories });
}

export function updateEventPlan(state: State, id: string, patch: Partial<Omit<EventPlan, 'id' | 'budget'>>): State {
  const existing = getEventPlan(state, id);
  if (!existing) return state;
  // `budget` is intentionally NOT in the patch type — the event's
  // overall budget is auto-derived from `Σ category.budget` (see
  // `summariseEventPlan`). Strip any stray `budget` field that older
  // callers might still try to pass so the stored event never carries
  // a stale, divergent number.
  const { budget: _ignored, ...safePatch } = patch as Partial<EventPlan>;
  const next: EventPlan = { ...existing, ...safePatch };
  return {
    ...state,
    eventPlans: state.eventPlans.map(p => p.id === id ? next : p),
  };
}

export function removeEventPlan(state: State, id: string): State {
  return {
    ...state,
    eventPlans: state.eventPlans.filter(p => p.id !== id),
  };
}

export function addEventCategory(
  state: State,
  id: string,
  cat: Omit<EventPlan['categories'][number], 'id' | 'items'>,
  initialItems: PlanItem[] = [],
): State {
  const plan = getEventPlan(state, id);
  if (!plan) return state;
  return updateEventPlan(state, id, {
    categories: [...plan.categories, { id: uid(), items: initialItems, ...cat }],
  });
}

/**
 * Add multiple event categories in a single store write. Mirrors
 * `addMonthCategories` — used by the Event Planner's "add all
 * preset cards" affordance so a tap on Add all is one write, not N.
 *
 * Each input carries an optional `dueDate` (already computed by the
 * caller from `eventDate + suggestedOffsetDays`) and an optional
 * `defaultItemLabel` (the preset's first-line-item seed). Duplicate
 * names are suffixed with " (n)" so the user's prior data is never
 * overwritten.
 */
export function addEventCategories(
  state: State,
  id: string,
  cats: ReadonlyArray<{
    emoji: string;
    name: string;
    budget?: number;
    planned?: number;
    dueDate?: ISODate;
    defaultItemLabel?: string;
  }>,
): State {
  if (cats.length === 0) return state;
  const plan = getEventPlan(state, id);
  if (!plan) return state;
  const existingNames = new Set(plan.categories.map(c => c.name.toLowerCase()));
  const additions: EventPlan['categories'] = [];
  for (const base of cats) {
    let name = base.name;
    let suffix = 2;
    while (existingNames.has(name.toLowerCase())) {
      name = `${base.name} (${suffix++})`;
    }
    existingNames.add(name.toLowerCase());
    const tone = plans_TONE_AT(plan.categories.length + additions.length);
    const items: PlanItem[] = base.defaultItemLabel && base.defaultItemLabel.trim()
      ? [{ id: uid(), label: base.defaultItemLabel.trim(), amount: 0, done: false }]
      : [];
    additions.push({
      id: uid(),
      emoji: base.emoji,
      name,
      budget: base.budget ?? 0,
      planned: base.planned ?? 0,
      dueDate: base.dueDate,
      tone,
      items,
    });
  }
  return updateEventPlan(state, id, {
    categories: [...plan.categories, ...additions],
  });
}

export function updateEventCategory(
  state: State,
  id: string,
  catId: string,
  patch: Partial<EventPlan['categories'][number]>,
): State {
  const plan = getEventPlan(state, id);
  if (!plan) return state;
  return updateEventPlan(state, id, {
    categories: plan.categories.map(c => c.id === catId ? { ...c, ...patch } : c),
  });
}

export function removeEventCategory(state: State, id: string, catId: string): State {
  const plan = getEventPlan(state, id);
  if (!plan) return state;
  return updateEventPlan(state, id, {
    categories: plan.categories.filter(c => c.id !== catId),
  });
}

export function addEventItem(state: State, id: string, catId: string, item: Omit<PlanItem, 'id'>): State {
  const plan = getEventPlan(state, id);
  if (!plan) return state;
  const cat = plan.categories.find(c => c.id === catId);
  if (!cat) return state;
  return updateEventCategory(state, id, catId, {
    items: [...cat.items, { id: uid(), ...item }],
  });
}

export function updateEventItem(
  state: State,
  id: string,
  catId: string,
  itemId: string,
  patch: Partial<PlanItem>,
): State {
  const plan = getEventPlan(state, id);
  if (!plan) return state;
  const cat = plan.categories.find(c => c.id === catId);
  if (!cat) return state;
  return updateEventCategory(state, id, catId, {
    items: cat.items.map(i => i.id === itemId ? { ...i, ...patch } : i),
  });
}

export function removeEventItem(state: State, id: string, catId: string, itemId: string): State {
  const plan = getEventPlan(state, id);
  if (!plan) return state;
  const cat = plan.categories.find(c => c.id === catId);
  if (!cat) return state;
  return updateEventCategory(state, id, catId, {
    items: cat.items.filter(i => i.id !== itemId),
  });
}

/* ─────────────────────────────────────────────────────────────────────
   Derived: simple aggregates used by the UI.
   Kept here (not in `math.ts`) because they're display-only and only
   relevant to plan screens. No ledger involvement.
   ──────────────────────────────────────────────────────────────────────*/

export interface MonthSummary {
  plannedIncome: number;
  totalBudget: number;
  saved: number;
  overflow: number;
  count: number;
  overCount: number;
  /** True iff the user has planned to spend more than they earn. */
  deficit: boolean;
  /** The shortfall when `deficit` is true (>= 0); 0 otherwise. */
  shortfall: number;
}

export function summariseMonthPlan(plan: MonthPlan): MonthSummary {
  let plannedTotal = 0;
  let totalBudget = 0;
  let overCount = 0;
  const plannedIncome = Number(plan.plannedIncome) || 0;
  for (const c of plan.categories) {
    const planned = Number(c.planned) || 0;
    const budget = Number(c.budget) || 0;
    plannedTotal += planned;
    totalBudget += budget;
    if (planned > budget) overCount++;
  }
  // Saving = what's left over after planned spending. Clamped to 0:
  // a deficit (spend > income) means no saving — the user is over budget.
  const saved = Math.max(0, plannedIncome - plannedTotal);
  const shortfall = Math.max(0, plannedTotal - plannedIncome);
  const deficit = shortfall > 0;
  return {
    plannedIncome,
    totalBudget,
    saved,
    overflow: shortfall,
    count: plan.categories.length,
    overCount,
    deficit,
    shortfall,
  };
}

/**
 * The Month Ledger's arithmetic — the source of truth behind the
 * certificate sheet on /plan/month.
 *
 * Deliberately a SEPARATE function from `summariseMonthPlan`, which
 * is a published data contract (test/unit/data/fixtures.contract.spec.ts
 * asserts its output against test/data/plans.json). That one sums the
 * `planned` field; this one sums `budget` — the number the user
 * actually typed and the number the ledger rows show — and honours
 * the aside flag.
 */
export interface MonthLedgerSummary {
  /** Income the user entered for the month. */
  income: number;
  /** Sum of `budget` across rows that are NOT set aside. */
  counted: number;
  /** Sum of `budget` across rows that ARE set aside. */
  aside: number;
  /** What the income leaves behind after the counted cost. Always ≥ 0. */
  saved: number;
  /** How far the counted cost runs past the income. Always ≥ 0; 0 unless `deficit`. */
  shortfall: number;
  /** True iff the counted cost exceeds the income. */
  deficit: boolean;
  /** Total rows, and how many of them count toward the Total. */
  count: number;
  countedCount: number;
}

export function summariseMonthLedger(plan: MonthPlan): MonthLedgerSummary {
  const income = Number(plan.plannedIncome) || 0;
  let counted = 0;
  let aside = 0;
  let countedCount = 0;
  for (const c of plan.categories) {
    const budget = Number(c.budget) || 0;
    if (c.aside) {
      aside += budget;
    } else {
      counted += budget;
      countedCount++;
    }
  }
  // Same clamp semantics as `summariseMonthPlan`: a month that costs
  // more than it earns has no saving — it has a shortfall.
  const saved = Math.max(0, income - counted);
  const shortfall = Math.max(0, counted - income);
  return {
    income,
    counted,
    aside,
    saved,
    shortfall,
    deficit: shortfall > 0,
    count: plan.categories.length,
    countedCount,
  };
}

export interface EventSummary {  budget: number;
  planned: number;
  paidSoFar: number;
  remaining: number;
  count: number;
  overdueCount: number;
  dueSoonCount: number;
}

export function summariseEventPlan(plan: EventPlan, today: Date = new Date()): EventSummary {
  let planned = 0;
  let paid = 0;
  let overdue = 0;
  let dueSoon = 0;
  let categoryBudgetSum = 0;
  const todayISO = today.toISOString().slice(0, 10);
  for (const c of plan.categories) {
    // "Spent" = sum of line items when any exist (the granular truth),
    // otherwise the manually entered planned amount (whole-category estimate).
    planned += categorySpent(c);
    categoryBudgetSum += Number(c.budget) || 0;
    for (const it of c.items) {
      if (it.done) paid += Number(it.amount) || 0;
    }
    if (c.dueDate) {
      const days = daysBetween(todayISO, c.dueDate);
      if (days < 0) overdue++;
      else if (days <= 7) dueSoon++;
    }
  }
  // The event's overall budget derives from `Σ category.budget` —
  // categories are the single source of truth. For legacy events that
  // were created before this rule shipped (older localStorage still
  // carries `plan.budget > 0` but no categories summing to it),
  // surface the legacy value so the user sees their previously-typed
  // number instead of a surprise zero. Newly-created events always
  // have `budget: 0` on the event and store any unallocated amount as
  // a category, so the legacy fallback only fires for pre-existing
  // plans.
  const legacy = Number(plan.budget) || 0;
  const budget = categoryBudgetSum > 0
    ? categoryBudgetSum
    : (legacy > 0 ? legacy : 0);
  return {
    budget,
    planned,
    paidSoFar: paid,
    remaining: Math.max(0, budget - planned),
    count: plan.categories.length,
    overdueCount: overdue,
    dueSoonCount: dueSoon,
  };
}

/**
 * Set or clear the "aside" flag on an EVENT category — the eye's
 * state.
 *
 * An aside category stays on the ticket (the user still sees it, can
 * still edit it) but stops counting toward the event's Total and
 * toward what is still to pay. It is the reversible half of the row's
 * two verbs: the eye says "keep it, don't count it", the ✕ says
 * "drop it".
 */
export function setEventCategoryAside(
  state: State,
  id: string,
  catId: string,
  aside: boolean,
): State {
  return updateEventCategory(state, id, catId, { aside });
}

/**
 * Spent for a single category. When the user has added any line items,
 * those are summed — they're the granular truth. With no items, fall
 * back to the manually entered `planned` field as a whole-category
 * estimate. Used by `summariseEventPlan` and the modal.
 */
export function categorySpent(cat: { planned: number; items: { amount: number }[] }): number {
  if (cat.items.length > 0) {
    let sum = 0;
    for (const it of cat.items) sum += Number(it.amount) || 0;
    return sum;
  }
  return Number(cat.planned) || 0;
}

/* ─────────────────────────────────────────────────────────────────────
   THE EVENT LEDGER — the ticket's arithmetic.

   `summariseEventPlan` answers "how much has this event cost, and
   how much of it is paid?" — the numbers on a receipt. The ticket
   (the Postcard sheet) needs three more things the receipt doesn't
   have:

     · ASIDE categories — kept on the ticket, not counted
     · WHAT IS STILL TO PAY, per category
     · THE NEXT ONE DUE — the nearest unpaid cost that is still
       AHEAD of today

   That last one is the reason this function exists. A cost that is
   already late is OVERDUE, and it says so in red; it is never
   "next up". "Next up" means next, not late.
   ──────────────────────────────────────────────────────────────────────*/

export interface EventLedgerRow {
  /** The category itself. */
  cat: EventPlan['categories'][number];
  /** What the category costs in total (Σ line items). */
  spent: number;
  /** What the category is budgeted for. */
  budget: number;
  /** What has actually been paid (Σ of ticked line items). */
  paid: number;
  /**
   * What is still owed on this category — the BUDGET less what has
   * been paid, never below zero.
   *
   * The budget is the ledger's anchor, not the line-item sum: the
   * ticket's Total is `Σ category.budget`, so "still to pay" has to
   * be measured against the same number or the stub would not add
   * up. A cost whose line items don't yet cover its budget is
   * under-specified, not paid.
   */
  left: number;
  /** True when every line item is ticked. */
  settled: boolean;
  /** True when the category is set aside — kept, but not counted. */
  aside: boolean;
  /** Days from today to the due date. Negative is overdue. */
  dueIn: number | null;
}

export interface EventLedgerSummary {
  /** Σ budget across the categories that COUNT. */
  total: number;
  /** Σ spent across the categories that COUNT. */
  spent: number;
  /** Σ paid across the categories that COUNT. */
  paid: number;
  /** What is still to pay, across the categories that COUNT. */
  left: number;
  /** The rows, in the order they were written. */
  rows: EventLedgerRow[];
  /** How many rows still owe something. */
  openCount: number;
  /** How many rows are past their due date. */
  overdueCount: number;
  /** How many rows are due within the next seven days. */
  dueSoonCount: number;
  /** The NEXT row due — the nearest unpaid one still ahead of today. */
  next: EventLedgerRow | null;
  /** Days until the next row due. */
  nextDueIn: number | null;
  /** Days until the event itself. Negative is past. */
  daysToEvent: number;
}

export function summariseEventLedger(
  plan: EventPlan,
  today: Date = new Date(),
): EventLedgerSummary {
  const todayISO = today.toISOString().slice(0, 10);
  const rows: EventLedgerRow[] = plan.categories.map(cat => {
    const spent = categorySpent(cat);
    const budget = Number(cat.budget) || 0;
    let paid = 0;
    for (const it of cat.items) {
      if (it.done) paid += Number(it.amount) || 0;
    }
    const items = cat.items.length;
    /* A cost is SETTLED when it is paid off, by either route:

         · every one of its line items is ticked (the granular
           answer — the user checked each payment), or
         · the cost carries the coarse `paid` flag (the one-box
           answer — used for a cost with no line items to tick).

       Either way the cost stops being asked about: it leaves the
       "next due", it stops being counted as overdue, and it reads
       as paid. */
    const settled = cat.paid === true || (items > 0 && cat.items.every(i => i.done));
    /* What this cost is ANCHORED at: its budget when the user set
       one, otherwise the line items — a cost with no budget is
       still a cost, and the only number for it is what the user
       has typed into its lines. */
    const anchor = budget > 0 ? budget : spent;
    /* How much of it has been PAID.

       A cost settled by the coarse flag is paid in FULL — there is
       no partial credit for "I ticked the box". Without this, a
       cost the user marked paid from the card would still be
       counted as owing money on the stub, and the ticket's three
       figures would stop adding up. */
    if (cat.paid === true) paid = anchor;
    const dueIn = cat.dueDate ? daysBetween(todayISO, cat.dueDate) : null;
    return {
      cat,
      spent,
      budget,
      paid,
      left: Math.max(0, anchor - paid),
      settled,
      aside: !!cat.aside,
      dueIn,
    };
  });

  /* Only the COUNTED rows carry the money. An aside row is kept on
     the ticket but is not part of the event's arithmetic — that's
     exactly what the eye promises when you set it. */
  const counted = rows.filter(r => !r.aside);

  /* The Total is the sum of each cost's ANCHOR — its budget when it
     has one, its line items when it doesn't. So the stub's three
     figures always add up: Total − Paid = Still to pay. */
  const total = counted.reduce((n, r) => n + (r.budget > 0 ? r.budget : r.spent), 0);
  const spent = counted.reduce((n, r) => n + r.spent, 0);
  const paid = counted.reduce((n, r) => n + r.paid, 0);

  /* The NEXT one due — the nearest row that still owes something and
     is still AHEAD of today. A row that is already late is overdue,
     not next: it says so in red, and the user knows to deal with it
     now rather than later.

     "Still owes something" means NOT settled — a cost whose line
     items are all ticked is done, whatever its budget says. A cost
     with no line items yet is NOT settled either: the user hasn't
     priced it, and it is exactly the one they need to deal with
     next. */
  let next: EventLedgerRow | null = null;
  let nextDueIn: number | null = null;
  for (const r of counted) {
    if (r.settled) continue;
    if (r.dueIn === null) continue;
    if (r.dueIn < 0) continue;
    if (nextDueIn === null || r.dueIn < nextDueIn) {
      next = r;
      nextDueIn = r.dueIn;
    }
  }

  return {
    total,
    spent,
    paid,
    left: Math.max(0, total - paid),
    rows,
    openCount: counted.filter(r => !r.settled).length,
    overdueCount: counted.filter(r => r.dueIn !== null && r.dueIn < 0 && !r.settled).length,
    dueSoonCount: counted.filter(r => r.dueIn !== null && r.dueIn >= 0 && r.dueIn <= 7 && !r.settled).length,
    next,
    nextDueIn,
    daysToEvent: daysBetween(todayISO, plan.eventDate),
  };
}

/**
 * The rows in DATE ORDER — dated rows first (soonest first),
 * undated last.
 *
 * The itinerary reads FORWARD IN TIME: the thing that needs doing
 * first comes first, and a row with no date has nowhere to sit in
 * the sequence, so it goes to the end.
 *
 * This lives here, in the domain layer, because TWO screens print the
 * itinerary and they used to disagree about its order: the detail
 * sheet sorted by date, while the list card kept the plan's own
 * category order — the order the costs were CREATED in. So a card
 * opened on an event whose first cost was a Transport showed
 * Transport, and the sheet it opened showed the overdue Visa first.
 *
 * One helper, one order: the card and the sheet now print the same
 * itinerary in the same sequence.
 */
export function eventRowsInDateOrder(rows: EventLedgerRow[]): EventLedgerRow[] {
  const dated = rows.filter(r => r.dueIn !== null);
  const undated = rows.filter(r => r.dueIn === null);
  dated.sort((a, b) => (a.cat.dueDate ?? '').localeCompare(b.cat.dueDate ?? ''));
  return [...dated, ...undated];
}

