/**
 * goals.spec.ts — the goals domain, under the two-papers model.
 *
 * A goal is one of TWO kinds of paper, and the kind is read off the
 * `target` field on every render:
 *
 *   target present → a CERTIFICATE (a promise with a number)
 *   target absent  → a SHEET (a note you wrote for yourself)
 *
 * There is no stored `kind`, so these tests are mostly about the
 * rule that derives it — and about the things that must stay true
 * whatever the kind:
 *
 *   · the target is STATED, never tracked (no saved, no progress)
 *   · a goal never moves money (no transactions, no balances)
 *   · a step is edited in place, keeping its id and its tick state
 *   · a legacy goal keeps its target through the migration, so old
 *     money goals arrive as certificates rather than as sheets
 */
import { describe, it, expect } from 'vitest';
import * as goals from '@/domain/goals';
import type { Goal, State } from '@/domain/types';
import { makeState } from '../../support/state';

const TODAY = '2026-08-31';

const baseState = (): State => makeState();

/** A goal with a target — a certificate. */
const cert = (over: Partial<Goal> = {}): Goal => ({
  id: 'g1',
  name: 'Emergency fund',
  steps: [],
  target: 300000,
  createdAt: TODAY,
  ...over,
});

/** A goal with no target — a sheet. */
const sheet = (over: Partial<Goal> = {}): Goal => ({
  id: 'g2',
  name: 'Learn guitar',
  steps: [],
  createdAt: TODAY,
  ...over,
});

describe('goalKind — the kind is DERIVED, never stored', () => {
  it('a target makes it a certificate', () => {
    expect(goals.goalKind(cert())).toBe('certificate');
    expect(goals.isCertificate(cert())).toBe(true);
  });

  it('no target makes it a sheet', () => {
    expect(goals.goalKind(sheet())).toBe('sheet');
    expect(goals.isCertificate(sheet())).toBe(false);
  });

  it('a target of ZERO is no target — a goal that saves ৳0 is a note', () => {
    expect(goals.goalKind(sheet({ target: 0 }))).toBe('sheet');
  });

  it('a missing goal is a sheet', () => {
    expect(goals.goalKind(undefined)).toBe('sheet');
    expect(goals.isCertificate(undefined)).toBe(false);
  });

  it('clearing the target turns a certificate back into a sheet', () => {
    // The kind follows the field, always — there is no second
    // field to unset and no remembered state to go stale.
    const s = goals.add(baseState(), { name: 'Fund', target: 1000 });
    expect(goals.goalKind(goals.get(s, s.goals[0].id))).toBe('certificate');

    const after = goals.update(s, s.goals[0].id, { target: undefined });
    expect(goals.goalKind(goals.get(after, s.goals[0].id))).toBe('sheet');
  });
});

describe('the promise is STATED, never tracked', () => {
  it('goalPromise is the target on a certificate', () => {
    expect(goals.goalPromise(cert())).toBe(300000);
  });

  it('goalPromise is 0 on a sheet', () => {
    expect(goals.goalPromise(sheet())).toBe(0);
  });

  it('goalMilestoneTotal sums the milestone amounts on a certificate', () => {
    const g = cert({
      steps: [
        { id: 's1', label: 'a', done: false, amount: 500, createdAt: TODAY },
        { id: 's2', label: 'b', done: false, amount: 250, createdAt: TODAY },
        { id: 's3', label: 'c', done: false, createdAt: TODAY },
      ],
    });
    expect(goals.goalMilestoneTotal(g)).toBe(750);
  });

  it('goalMilestoneTotal is 0 on a sheet — the money is not shown', () => {
    const g = sheet({
      steps: [{ id: 's1', label: 'a', done: false, amount: 500, createdAt: TODAY }],
    });
    expect(goals.goalMilestoneTotal(g)).toBe(0);
  });
});

describe('add', () => {
  it('a goal with a target arrives as a certificate', () => {
    const s = goals.add(baseState(), { name: 'Fund', target: 300000 });
    expect(goals.goalKind(s.goals[0])).toBe('certificate');
    expect(s.goals[0].target).toBe(300000);
  });

  it('a goal with no target arrives as a sheet', () => {
    const s = goals.add(baseState(), { name: 'Learn guitar' });
    expect(goals.goalKind(s.goals[0])).toBe('sheet');
    expect(s.goals[0].target).toBeUndefined();
  });

  it('a zero target is normalised away — it is no target', () => {
    const s = goals.add(baseState(), { name: 'Fund', target: 0 });
    expect(s.goals[0].target).toBeUndefined();
    expect(goals.goalKind(s.goals[0])).toBe('sheet');
  });

  it('rejects a blank name', () => {
    expect(() => goals.add(baseState(), { name: '   ' })).toThrow(goals.GoalError);
  });

  it('writes the steps it is given, unticked', () => {
    const s = goals.add(baseState(), {
      name: 'Fund',
      target: 1000,
      steps: [{ label: 'one', amount: 400 }],
    });
    expect(s.goals[0].steps).toHaveLength(1);
    expect(s.goals[0].steps[0].done).toBe(false);
    expect(s.goals[0].steps[0].amount).toBe(400);
  });
});

describe('update', () => {
  it('setting a target turns a sheet into a certificate', () => {
    const s = goals.add(baseState(), { name: 'Fund' });
    const after = goals.update(s, s.goals[0].id, { target: 5000 });
    expect(goals.goalKind(goals.get(after, s.goals[0].id))).toBe('certificate');
  });

  it('clearing a target turns a certificate back into a sheet', () => {
    const s = goals.add(baseState(), { name: 'Fund', target: 5000 });
    const after = goals.update(s, s.goals[0].id, { target: undefined });
    expect(goals.get(after, s.goals[0].id)!.target).toBeUndefined();
    expect(goals.goalKind(goals.get(after, s.goals[0].id))).toBe('sheet');
  });

  it('a zero target is normalised away', () => {
    const s = goals.add(baseState(), { name: 'Fund', target: 5000 });
    const after = goals.update(s, s.goals[0].id, { target: 0 });
    expect(goals.get(after, s.goals[0].id)!.target).toBeUndefined();
  });
});

describe('the checklist', () => {
  it('stepCounts counts the ticks', () => {
    const g = sheet({
      steps: [
        { id: 's1', label: 'a', done: true, createdAt: TODAY },
        { id: 's2', label: 'b', done: false, createdAt: TODAY },
        { id: 's3', label: 'c', done: true, createdAt: TODAY },
      ],
    });
    expect(goals.stepCounts(g)).toEqual({ done: 2, total: 3 });
  });

  it('a goal with no steps is NOT closed', () => {
    expect(goals.isGoalClosed(sheet())).toBe(false);
  });

  it('ticking every step closes the goal', () => {
    const s = goals.add(baseState(), { name: 'g', steps: [{ label: 'a' }] });
    const id = s.goals[0].id;
    const stepId = s.goals[0].steps[0].id;
    const ticked = goals.toggleStep(s, id, stepId);
    expect(goals.isGoalClosed(goals.get(ticked, id)!)).toBe(true);
  });

  it('closeGoal stamps the date, and is idempotent', () => {
    const s = goals.add(baseState(), { name: 'g' });
    const id = s.goals[0].id;
    const closed = goals.closeGoal(s, id);
    expect(goals.get(closed, id)!.closedAt).toBeTruthy();
    expect(goals.isGoalClosed(goals.get(closed, id)!)).toBe(true);

    // Closing again leaves the ORIGINAL day alone.
    const closedAgain = goals.closeGoal(closed, id);
    expect(goals.get(closedAgain, id)!.closedAt).toBe(goals.get(closed, id)!.closedAt);
  });

  it('reopenGoal clears the mark', () => {
    const s = goals.add(baseState(), { name: 'g' });
    const id = s.goals[0].id;
    const reopened = goals.reopenGoal(goals.closeGoal(s, id), id);
    expect(goals.get(reopened, id)!.closedAt).toBeUndefined();
  });
});

describe('editStep — a step is fixed WHERE IT IS READ', () => {
  const withStep = (): State => {
    const s = goals.add(baseState(), {
      name: 'g',
      target: 1000,
      steps: [{ label: 'first' }],
    });
    return s;
  };

  it('rewrites the statement in place', () => {
    const s = withStep();
    const id = s.goals[0].id;
    const stepId = s.goals[0].steps[0].id;
    const next = goals.editStep(s, id, stepId, { label: '  renamed  ' });
    expect(goals.get(next, id)!.steps[0].label).toBe('renamed');
  });

  it('PRESERVES the step id and its tick state — retyping must not reopen it', () => {
    const s = withStep();
    const id = s.goals[0].id;
    const stepId = s.goals[0].steps[0].id;
    const ticked = goals.toggleStep(s, id, stepId);
    const next = goals.editStep(ticked, id, stepId, { label: 'renamed' });

    const step = goals.get(next, id)!.steps[0];
    expect(step.id).toBe(stepId);
    expect(step.done).toBe(true);
  });

  it('an emptied amount is an ABSENT amount, not a zero', () => {
    const s = goals.add(baseState(), { name: 'g', target: 1000, steps: [{ label: 'a', amount: 500 }] });
    const id = s.goals[0].id;
    const stepId = s.goals[0].steps[0].id;
    const next = goals.editStep(s, id, stepId, { amount: undefined });
    expect(goals.get(next, id)!.steps[0].amount).toBeUndefined();
  });

  it('an emptied date is an ABSENT date', () => {
    const s = goals.add(baseState(), { name: 'g', steps: [{ label: 'a', dueDate: '2026-09-01' }] });
    const id = s.goals[0].id;
    const stepId = s.goals[0].steps[0].id;
    const next = goals.editStep(s, id, stepId, { dueDate: '' });
    expect(goals.get(next, id)!.steps[0].dueDate).toBeUndefined();
  });

  it('an unknown step id is a no-op', () => {
    const s = withStep();
    const id = s.goals[0].id;
    const next = goals.editStep(s, id, 'nope', { label: 'x' });
    expect(goals.get(next, id)!.steps[0].label).toBe('first');
  });
});

describe('a goal never moves money', () => {
  it('adding, ticking and closing a goal leaves the ledger alone', () => {
    const before = baseState();
    const beforeTxCount = before.transactions.length;
    const beforeBalances = before.accounts.map(a => `${a.id}:${a.openingBalance}`);

    let s = goals.add(before, { name: 'Fund', target: 100000 });
    const id = s.goals[0].id;
    s = goals.addStep(s, id, { label: 'Save', amount: 50000 });
    s = goals.toggleStep(s, id, s.goals[0].steps[0].id);
    s = goals.closeGoal(s, id);

    expect(s.transactions).toHaveLength(beforeTxCount);
    expect(s.accounts.map(a => `${a.id}:${a.openingBalance}`)).toEqual(beforeBalances);
  });
});

describe('migrateGoalsToDocuments — the TWO-PAPERS migration', () => {
  it('KEEPS a legacy money goal\'s target, so it arrives as a certificate', () => {
    // Stripping the target would silently turn every old promise
    // into a note — the one thing the migration must not do.
    const legacy = {
      id: 'g1', name: 'Fund', target: 300000, targetDate: '2027-01-01',
      saved: 120000, contributions: [{ amount: 1000 }],
      createdAt: '2025-01-01',
    };
    const s = { ...baseState(), goals: [legacy] as unknown as Goal[] };

    const after = goals.migrateGoalsToDocuments(s);
    const g = after.goals[0];

    expect(g.target).toBe(300000);
    expect(goals.goalKind(g)).toBe('certificate');
    // The second ledger goes — a goal cannot keep a running total
    // beside the accounts.
    expect((g as unknown as { saved?: number }).saved).toBeUndefined();
    expect((g as unknown as { contributions?: unknown[] }).contributions).toBeUndefined();
  });

  it('gives a money goal NO synthetic step — the target IS the promise', () => {
    const legacy = {
      id: 'g1', name: 'Fund', target: 300000, saved: 120000,
      createdAt: '2025-01-01',
    };
    const s = { ...baseState(), goals: [legacy] as unknown as Goal[] };

    const after = goals.migrateGoalsToDocuments(s);
    expect(after.goals[0].steps).toHaveLength(0);
  });

  it('gives a target-less goal ONE unticked step, so the sheet has a schedule', () => {
    const legacy = { id: 'g2', name: 'Learn guitar', targetDate: '2027-01-01', createdAt: '2025-01-01' };
    const s = { ...baseState(), goals: [legacy] as unknown as Goal[] };

    const after = goals.migrateGoalsToDocuments(s);
    const g = after.goals[0];

    expect(g.target).toBeUndefined();
    expect(goals.goalKind(g)).toBe('sheet');
    expect(g.steps).toHaveLength(1);
    expect(g.steps[0].label).toBe('Learn guitar');
    expect(g.steps[0].done).toBe(false);
    expect(g.steps[0].dueDate).toBe('2027-01-01');
  });

  it('leaves an already-migrated goal alone', () => {
    const s = goals.add(baseState(), { name: 'Fund', target: 1000 });
    const after = goals.migrateGoalsToDocuments(s);
    expect(after).toBe(s);
  });
});
