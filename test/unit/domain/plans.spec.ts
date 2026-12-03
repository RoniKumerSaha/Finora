/**
 * plans.spec.ts — covers event plan mutations end-to-end so we can
 * catch regressions where line items don't persist after editing,
 * plus the new batch / preset helpers on the Month Planner.
 */
import { describe, expect, it } from 'vitest';
import {
  addEventItem,
  updateEventItem,
  addMonthCategories,
  batchUpdateMonthCategoryBudget,
  batchUpdateMonthCategoryBudgetMap,
  ensureMonthPlan,
  addEventCategories,
  addEventPlan,
  updateEventPlan,
  seedEventForType,
  presetCategoriesForType,
  patchMonthPlan,
} from '@/domain/plans';
import { makeState } from '../../support/state';
import type { State } from '@/domain/types';

function makePlanState(): State {
  const baseEventId = 'evt-1';
  const catId = 'cat-1';
  const state: State = {
    ...makeState(),
    eventPlans: [
      {
        id: baseEventId,
        name: 'Test event',
        emoji: '🎉',
        eventDate: '2026-08-20',
        budget: 10000,
        planned: 0,
        categories: [
          {
            id: catId,
            name: 'Food',
            emoji: '🍔',
            dueDate: '2026-08-20',
            budget: 5000,
            planned: 800,
            items: [
              { id: 'item-1', label: 'Lunch', amount: 800, done: false },
            ],
          },
        ],
      },
    ],
  };
  return state;
}

describe('updateEventItem', () => {
  it('updates the amount of a line item', () => {
    const state = makePlanState();
    const next = updateEventItem(state, 'evt-1', 'cat-1', 'item-1', { amount: 9999 });
    const item = next.eventPlans[0].categories[0].items[0];
    expect(item.amount).toBe(9999);
    expect(item.label).toBe('Lunch');
  });

  it('preserves other items in the category', () => {
    const state = makePlanState();
    // Add a second item, then update the first — second should survive.
    let s = addEventItem(state, 'evt-1', 'cat-1', { label: 'Dinner', amount: 1500, done: false });
    const dinnerId = s.eventPlans[0].categories[0].items[1].id;
    s = updateEventItem(s, 'evt-1', 'cat-1', 'item-1', { amount: 9999 });
    const items = s.eventPlans[0].categories[0].items;
    expect(items).toHaveLength(2);
    expect(items[0].amount).toBe(9999);
    expect(items[1].id).toBe(dinnerId);
    expect(items[1].amount).toBe(1500);
  });

  it('no-op when category does not exist', () => {
    const state = makePlanState();
    const next = updateEventItem(state, 'evt-1', 'cat-doesnt-exist', 'item-1', { amount: 100 });
    expect(next).toBe(state);
  });

  it('no-op when item does not exist within the category', () => {
    const state = makePlanState();
    const next = updateEventItem(state, 'evt-1', 'cat-1', 'item-doesnt-exist', { amount: 100 });
    // state eventPlans[0].categories[0].items[0] is unchanged
    expect(next.eventPlans[0].categories[0].items[0].amount).toBe(800);
  });
});

describe('addEventItem', () => {
  it('adds a new line item with a generated id', () => {
    const state = makePlanState();
    const next = addEventItem(state, 'evt-1', 'cat-1', { label: 'Snack', amount: 200, done: false });
    const items = next.eventPlans[0].categories[0].items;
    expect(items).toHaveLength(2);
    expect(items[1].label).toBe('Snack');
    expect(items[1].amount).toBe(200);
    expect(items[1].id).toBeTruthy();
    expect(items[1].id).not.toBe(items[0].id);
  });

  it('persists across sequential updates', () => {
    const state = makePlanState();
    let s = addEventItem(state, 'evt-1', 'cat-1', { label: 'Dinner', amount: 1500, done: false });
    const dinnerId = s.eventPlans[0].categories[0].items[1].id;
    s = updateEventItem(s, 'evt-1', 'cat-1', dinnerId, { amount: 2200 });
    expect(s.eventPlans[0].categories[0].items[1].amount).toBe(2200);
  });
});

/* ── Month planner batch + preset helpers ─────────────────────────── */

function makeMonthStateWithCats(): State {
  // Three existing categories, with predictable budgets so we can
  // assert the batch helpers leave non-selected rows alone.
  return {
    ...makeState(),
    monthPlans: [
      {
        key: '2026-08',
        plannedIncome: 0,
        categories: [
          { id: 'a', emoji: '🏠', name: 'Rent', budget: 10000, planned: 0 },
          { id: 'b', emoji: '🛒', name: 'Groceries', budget: 5000, planned: 0 },
          { id: 'c', emoji: '🚗', name: 'Transport', budget: 2000, planned: 0 },
        ],
      },
    ],
  };
}

describe('addMonthCategories', () => {
  it('adds multiple categories in a single write with budget 0', () => {
    const state = { ...makeState(), monthPlans: [] };
    const next = addMonthCategories(state, '2026-08', [
      { emoji: '🏠', name: 'Rent', budget: 0, planned: 0 },
      { emoji: '🛒', name: 'Groceries', budget: 0, planned: 0 },
      { emoji: '�', name: 'Education', budget: 0, planned: 0 },
    ]);
    const cats = ensureMonthPlan(next, '2026-08').categories;
    expect(cats).toHaveLength(3);
    expect(cats.map(c => c.name)).toEqual(['Rent', 'Groceries', 'Education']);
    expect(cats.every(c => c.budget === 0)).toBe(true);
  });

  it('appends rather than replaces existing categories', () => {
    const state = makeMonthStateWithCats();
    const next = addMonthCategories(state, '2026-08', [
      { emoji: '🎓', name: 'Education', budget: 0, planned: 0 },
    ]);
    const cats = ensureMonthPlan(next, '2026-08').categories;
    expect(cats).toHaveLength(4);
    expect(cats[3].name).toBe('Education');
    // Original three categories survive untouched.
    expect(cats[0].budget).toBe(10000);
    expect(cats[1].budget).toBe(5000);
  });

  it('renames duplicate names with a numeric suffix', () => {
    const state = makeMonthStateWithCats();
    const next = addMonthCategories(state, '2026-08', [
      { emoji: '🏠', name: 'Rent', budget: 0, planned: 0 },
      { emoji: '🏠', name: 'Rent', budget: 0, planned: 0 },
    ]);
    const cats = ensureMonthPlan(next, '2026-08').categories;
    expect(cats.map(c => c.name)).toEqual(['Rent', 'Groceries', 'Transport', 'Rent (2)', 'Rent (3)']);
    // The original "Rent" must remain the first — only the new ones are suffixed.
    expect(cats[0].id).toBe('a');
  });

  it('is a no-op when the input list is empty', () => {
    const state = makeMonthStateWithCats();
    const next = addMonthCategories(state, '2026-08', []);
    expect(next).toBe(state);
  });
});

describe('batchUpdateMonthCategoryBudget', () => {
  it('writes the same budget to every selected category in a single store write', () => {
    const state = makeMonthStateWithCats();
    const { state: next, changed } = batchUpdateMonthCategoryBudget(state, '2026-08', ['a', 'b'], 7000);
    const cats = ensureMonthPlan(next, '2026-08').categories;
    expect(cats[0].budget).toBe(7000);
    expect(cats[1].budget).toBe(7000);
    // The unselected row is untouched.
    expect(cats[2].budget).toBe(2000);
    // The plan is updated in a single write — caller can carry on editing.
    expect(ensureMonthPlan(next, '2026-08').categories[0].budget).toBe(7000);
    expect(changed).toBe(2);
  });

  it('ignores unknown ids without throwing', () => {
    const state = makeMonthStateWithCats();
    const { state: next, changed } = batchUpdateMonthCategoryBudget(state, '2026-08', ['a', 'nope'], 100);
    const cats = ensureMonthPlan(next, '2026-08').categories;
    expect(cats[0].budget).toBe(100);
    expect(cats[1].budget).toBe(5000); // unchanged
    expect(cats[2].budget).toBe(2000); // unchanged
    expect(changed).toBe(1);
  });

  it('no-ops when the selection is empty', () => {
    const state = makeMonthStateWithCats();
    const { state: next, changed } = batchUpdateMonthCategoryBudget(state, '2026-08', [], 100);
    expect(next).toBe(state);
    expect(changed).toBe(0);
  });
});

describe('batchUpdateMonthCategoryBudgetMap', () => {
  it('writes per-id budgets in a single store write', () => {
    const state = makeMonthStateWithCats();
    const { state: next, changed } = batchUpdateMonthCategoryBudgetMap(state, '2026-08', {
      a: 12000,
      c: 3000,
    });
    const cats = ensureMonthPlan(next, '2026-08').categories;
    expect(cats[0].budget).toBe(12000);
    expect(cats[1].budget).toBe(5000); // unchanged
    expect(cats[2].budget).toBe(3000);
    expect(changed).toBe(2);
  });

  it('no-ops when every per-id value equals the current value', () => {
    const state = makeMonthStateWithCats();
    const { state: next, changed } = batchUpdateMonthCategoryBudgetMap(state, '2026-08', {
      a: 10000, // already 10000 — no change
      b: 5000,  // already 5000 — no change
    });
    expect(next).toBe(state);
    expect(changed).toBe(0);
  });
});

describe('month plan ordering is stable', () => {
  it('keeps an edited plan in its original position', () => {
    const state: State = {
      ...makeState(),
      monthPlans: [
        { key: '2026-08', plannedIncome: 0, categories: [] },
        { key: '2026-10', plannedIncome: 0, categories: [] },
      ],
    };
    const next = patchMonthPlan(state, '2026-10', { plannedIncome: 500 });
    expect(next.monthPlans.map(p => p.key)).toEqual(['2026-08', '2026-10']);
  });

  it('appends a brand-new plan at the end', () => {
    const state: State = {
      ...makeState(),
      monthPlans: [{ key: '2026-08', plannedIncome: 0, categories: [] }],
    };
    const next = patchMonthPlan(state, '2026-10', { plannedIncome: 500 });
    expect(next.monthPlans.map(p => p.key)).toEqual(['2026-08', '2026-10']);
  });
});

/* ── Event planner batch helper (predefined kits) ───────────────── */

function makeEventStateWithCats(): State {
  // Single existing category ("Venue") so we can assert append-not-
  // replace and duplicate-name suffixing without rebuilding the world.
  return {
    ...makeState(),
    eventPlans: [
      {
        id: 'evt-1',
        name: 'Test event',
        emoji: '🎉',
        eventDate: '2026-08-20',
        budget: 100000,
        planned: 0,
        categories: [
          {
            id: 'venue-1',
            name: 'Venue',
            emoji: '🏛️',
            dueDate: '2026-08-20',
            budget: 30000,
            planned: 0,
            tone: 'primary',
            items: [],
          },
        ],
      },
    ],
  };
}

describe('addEventCategories', () => {
  // Bare event used by the "fresh plan" tests — no categories, no
  // helper-only assumptions. addEventCategories doesn't auto-create
  // the event; the caller does.
  const bareEvent: State = {
    ...makeState(),
    eventPlans: [{
      id: 'evt-fresh',
      name: 'Fresh event',
      emoji: '🎉',
      eventDate: '2026-08-20',
      budget: 0,
      planned: 0,
      categories: [],
    }],
  };

  it('adds multiple categories in a single write with budget 0', () => {
    const next = addEventCategories(bareEvent, 'evt-fresh', [
      { emoji: '🍛', name: 'Catering',   dueDate: '2026-08-17' },
      { emoji: '📸', name: 'Photography',dueDate: '2026-08-13' },
      { emoji: '💐', name: 'Decor',      dueDate: '2026-08-18' },
    ]);
    const plan = next.eventPlans.find(p => p.id === 'evt-fresh')!;
    expect(plan).toBeDefined();
    expect(plan.categories).toHaveLength(3);
    expect(plan.categories.map(c => c.name)).toEqual(['Catering', 'Photography', 'Decor']);
    expect(plan.categories.every(c => c.budget === 0)).toBe(true);
    // dueDate is preserved verbatim on every added category.
    expect(plan.categories[0].dueDate).toBe('2026-08-17');
  });

  it('seeds one default line item when defaultItemLabel is provided', () => {
    const next = addEventCategories(bareEvent, 'evt-fresh', [
      { emoji: '🍛', name: 'Catering', dueDate: '2026-08-17', defaultItemLabel: 'Per-plate cost' },
    ]);
    const cat = next.eventPlans[0].categories[0];
    expect(cat.items).toHaveLength(1);
    expect(cat.items[0].label).toBe('Per-plate cost');
    expect(cat.items[0].amount).toBe(0);
    expect(cat.items[0].done).toBe(false);
    // Each line item has a generated id so the UI can edit/remove it.
    expect(cat.items[0].id).toBeTruthy();
  });

  it('leaves items empty when no defaultItemLabel is provided', () => {
    const next = addEventCategories(bareEvent, 'evt-fresh', [
      { emoji: '🍛', name: 'Catering', dueDate: '2026-08-17' },
    ]);
    expect(next.eventPlans[0].categories[0].items).toEqual([]);
  });

  it('appends rather than replaces existing categories', () => {
    const state = makeEventStateWithCats();
    const next = addEventCategories(state, 'evt-1', [
      { emoji: '🍛', name: 'Catering', dueDate: '2026-08-17' },
    ]);
    expect(next.eventPlans[0].categories).toHaveLength(2);
    expect(next.eventPlans[0].categories[0].id).toBe('venue-1'); // original survives
    expect(next.eventPlans[0].categories[1].name).toBe('Catering');
  });

  it('renames duplicate names with a numeric suffix', () => {
    const state = makeEventStateWithCats();
    const next = addEventCategories(state, 'evt-1', [
      { emoji: '🏛️', name: 'Venue', dueDate: '2026-08-15' },
      { emoji: '🏛️', name: 'Venue', dueDate: '2026-08-16' },
    ]);
    expect(next.eventPlans[0].categories.map(c => c.name)).toEqual(['Venue', 'Venue (2)', 'Venue (3)']);
  });

  it('is a no-op when the input list is empty', () => {
    const state = makeEventStateWithCats();
    const next = addEventCategories(state, 'evt-1', []);
    expect(next).toBe(state);
  });

  it('is a no-op when the event id does not exist', () => {
    const state = makeEventStateWithCats();
    const next = addEventCategories(state, 'evt-nope', [
      { emoji: '🍛', name: 'Catering', dueDate: '2026-08-17' },
    ]);
    expect(next).toBe(state);
  });

  /* ── Puja kit coverage ───────────────────────────────────────────
   * The Puja kit was added so users planning Hindu religious
   * ceremonies (Durga Puja, Kali Puja, Satyanarayan, housewarming)
   * can drop in a starter kit instead of typing every category
   * from scratch. These tests verify the preset catalog itself
   * (not just the helper) — the type union, the kit section, and
   * that bulk-add preserves the seeding rules.
   */
});
/* ── The event's TYPE — the kind of occasion ─────────────────────── */

describe('the event type', () => {
  it('is stored on the plan when the user picks one', () => {
    const { state, id } = addEventPlan(makeState(), {
      name: 'Rahim & Ayesha wedding',
      type: 'rose',
      eventDate: '2026-12-20',
    });
    const plan = state.eventPlans.find(p => p.id === id)!;
    expect(plan.type).toBe('rose');
  });

  it('is left unset when nothing was picked, so the name still decides', () => {
    const { state, id } = addEventPlan(makeState(), {
      name: 'Durga Puja',
      eventDate: '2026-12-20',
    });
    const plan = state.eventPlans.find(p => p.id === id)!;
    expect(plan.type).toBeUndefined();
  });

  it('can be patched afterwards', () => {
    const { state, id } = addEventPlan(makeState(), {
      name: 'Durga Puja',
      type: 'violet',
      eventDate: '2026-12-20',
    });
    const next = updateEventPlan(state, id, { type: 'sky' });
    expect(next.eventPlans.find(p => p.id === id)!.type).toBe('sky');
  });
});

/* ── The starter list a kind of occasion brings ──────────────────── */

describe('presetCategoriesForType', () => {
  it('gives a wedding the wedding list', () => {
    const cats = presetCategoriesForType('rose', '2026-12-20');
    expect(cats.length).toBeGreaterThan(0);
    expect(cats.map(c => c.name)).toContain('Venue');
    expect(cats.map(c => c.name)).toContain('Catering');
    expect(cats.map(c => c.name)).toContain('Photography');
  });

  it('gives a trip the trip list', () => {
    const cats = presetCategoriesForType('sky', '2026-12-20');
    expect(cats.map(c => c.name)).toContain('Transport');
    expect(cats.map(c => c.name)).toContain('Stay');
  });

  it('dates each category back from the event day', () => {
    const cats = presetCategoriesForType('rose', '2026-12-20');
    const venue = cats.find(c => c.name === 'Venue')!;
    expect(venue.dueDate).toBe('2026-12-20');
    // Invitations are suggested 14 days before the day.
    const invites = cats.find(c => c.name === 'Invitations')!;
    expect(invites.dueDate).toBe('2026-12-06');
  });

  it('seeds the first line item so there is something to type into', () => {
    const cats = presetCategoriesForType('rose', '2026-12-20');
    const venue = cats.find(c => c.name === 'Venue')!;
    expect(venue.items).toHaveLength(1);
    expect(venue.items[0].amount).toBe(0);
    expect(venue.items[0].label.length).toBeGreaterThan(0);
  });

  it('gives a GENERAL event nothing — its rows are placeholders', () => {
    expect(presetCategoriesForType('jade', '2026-12-20')).toEqual([]);
    expect(presetCategoriesForType(undefined, '2026-12-20')).toEqual([]);
  });

  it('is what a new event of that kind opens with', () => {
    const { state, id } = addEventPlan(makeState(), {
      name: 'Rahim & Ayesha wedding',
      type: 'rose',
      eventDate: '2026-12-20',
    });
    const plan = state.eventPlans.find(p => p.id === id)!;
    expect(plan.categories.length).toBeGreaterThan(0);
    expect(plan.categories.map(c => c.name)).toContain('Catering');
  });
});

describe('seedEventForType', () => {
  const emptyEvent: State = {
    ...makeState(),
    eventPlans: [{
      id: 'evt-empty',
      name: 'Something',
      eventDate: '2026-12-20',
      budget: 0,
      planned: 0,
      categories: [],
    }],
  };

  it('fills an empty event with the new kind\'s list', () => {
    const next = seedEventForType(emptyEvent, 'evt-empty', 'rose');
    const plan = next.eventPlans.find(p => p.id === 'evt-empty')!;
    expect(plan.categories.length).toBeGreaterThan(0);
    expect(plan.categories.map(c => c.name)).toContain('Catering');
  });

  it('leaves an event the user has already filled in alone', () => {
    const filled: State = {
      ...makeState(),
      eventPlans: [{
        id: 'evt-mine',
        name: 'My trip',
        eventDate: '2026-12-20',
        budget: 0,
        planned: 0,
        categories: [{
          id: 'c1', name: 'Flights', emoji: '✈️', budget: 5000, planned: 0, items: [],
        }],
      }],
    };
    const next = seedEventForType(filled, 'evt-mine', 'rose');
    expect(next).toBe(filled);
    expect(next.eventPlans[0].categories).toHaveLength(1);
  });

  it('is a no-op for a GENERAL event', () => {
    const next = seedEventForType(emptyEvent, 'evt-empty', 'jade');
    expect(next.eventPlans.find(p => p.id === 'evt-empty')!.categories).toEqual([]);
  });
});
