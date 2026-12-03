/**
 * goals.ts — pure CRUD for goal documents.
 *
 * 2026-12-03 redesign: a goal is no longer a financial instrument.
 * It is a DOCUMENT — a title, an optional body, and a checklist of
 * steps you tick off. That is the whole thing.
 *
 * So the content is `steps`, and progress is measured in steps
 * closed. There is NO figure, no amount saved and no contributions:
 * money lives in accounts and transactions, and a goal that kept a
 * second running total would be a second, contradictory ledger.
 *
 * Migration: when an old goal — which was a savings target with an
 * amount saved — is loaded, its figure becomes a step on the sheet,
 * so nothing the user wrote is silently lost. See
 * `migrateGoalsToDocuments`.
 */
import type { Goal, GoalStep, State } from './types';
import { uid } from './ids';

export class GoalError extends Error {}

export function list(state: State): Goal[] {
  return state.goals;
}

export function get(state: State, id: string): Goal | undefined {
  return state.goals.find(g => g.id === id);
}

/* ---------- the checklist ---------- */

/** How many steps the user has ticked, and how many there are. */
export function stepCounts(goal: Goal): { done: number; total: number } {
  const steps = goal?.steps ?? [];
  return {
    done: steps.filter(s => s.done).length,
    total: steps.length,
  };
}

/**
 * True when the goal is CLOSED.
 *
 * Two ways to close a sheet:
 *
 *   1. Tick every step. The checklist is the primary content, so
 *      finishing it IS finishing the goal.
 *
 *   2. Close it by hand. A goal written as one sentence ("Renew my
 *      passport") has nothing to tick, and a goal where the user
 *      changed their mind should be closable too. `closedAt` records
 *      that the user did it deliberately.
 *
 * A goal with no steps and no `closedAt` is NOT closed — there is
 * nothing to have finished, so the sheet stays open.
 */
export function isGoalClosed(goal: Goal): boolean {
  const { done, total } = stepCounts(goal);
  if (total > 0 && done === total) return true;
  return !!goal.closedAt;
}

/**
 * Close a goal by hand — the escape hatch for a goal with no steps.
 *
 * Sets `closedAt` to today. Idempotent: closing an already-closed
 * goal leaves the original date alone, so the sheet keeps the day it
 * was actually finished.
 */
export function closeGoal(state: State, goalId: string): State {
  const goal = get(state, goalId);
  if (!goal) throw new GoalError(`Goal not found: ${goalId}`);
  if (goal.closedAt) return state;
  const updated: Goal = { ...goal, closedAt: new Date().toISOString().slice(0, 10) };
  return { ...state, goals: state.goals.map(g => g.id === goalId ? updated : g) };
}

/**
 * Re-open a closed goal — clear the `closedAt` mark.
 *
 * Only meaningful for a goal closed by hand; a goal closed by
 * ticking every step is re-opened by unticking one.
 */
export function reopenGoal(state: State, goalId: string): State {
  const goal = get(state, goalId);
  if (!goal) throw new GoalError(`Goal not found: ${goalId}`);
  if (!goal.closedAt) return state;
  const updated: Goal = { ...goal, closedAt: undefined };
  return { ...state, goals: state.goals.map(g => g.id === goalId ? updated : g) };
}

export interface AddStepInput {
  label: string;
  /** Optional — what this step costs. */
  amount?: number;
  dueDate?: string;
  note?: string;
}

/**
 * The goal's FIGURE — the sum of its steps' amounts.
 *
 * A goal stores no figure of its own. The number on the title block
 * is derived from the schedule, so it can never drift out of step
 * with the steps it was drawn from. A step with no amount counts as
 * zero; a goal with no amounts has no figure at all.
 */
export function goalFigure(goal: Goal): number {
  return (goal?.steps ?? []).reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
}

/** Append a step to a goal's checklist. */
export function addStep(state: State, goalId: string, input: AddStepInput): State {
  const goal = get(state, goalId);
  if (!goal) throw new GoalError(`Goal not found: ${goalId}`);
  if (!input.label.trim()) throw new GoalError('Step needs a statement.');
  const step: GoalStep = {
    id: uid(),
    label: input.label.trim(),
    done: false,
    amount: input.amount != null && Number(input.amount) > 0 ? Number(input.amount) : undefined,
    dueDate: input.dueDate || undefined,
    note: input.note?.trim() || undefined,
    createdAt: new Date().toISOString().slice(0, 10),
  };
  const updated: Goal = { ...goal, steps: [...(goal.steps ?? []), step] };
  return { ...state, goals: state.goals.map(g => g.id === goalId ? updated : g) };
}

/** Tick or untick a step. `doneAt` is stamped when it is ticked. */
export function toggleStep(state: State, goalId: string, stepId: string): State {
  const goal = get(state, goalId);
  if (!goal) throw new GoalError(`Goal not found: ${goalId}`);
  const steps = goal.steps ?? [];
  if (!steps.some(s => s.id === stepId)) return state;
  const now = new Date().toISOString().slice(0, 10);
  const updated: Goal = {
    ...goal,
    steps: steps.map(s =>
      s.id === stepId
        ? { ...s, done: !s.done, doneAt: !s.done ? now : undefined }
        : s
    ),
  };
  return { ...state, goals: state.goals.map(g => g.id === goalId ? updated : g) };
}

/** Remove a step from the checklist. */
export function removeStep(state: State, goalId: string, stepId: string): State {
  const goal = get(state, goalId);
  if (!goal) throw new GoalError(`Goal not found: ${goalId}`);
  const updated: Goal = {
    ...goal,
    steps: (goal.steps ?? []).filter(s => s.id !== stepId),
  };
  return { ...state, goals: state.goals.map(g => g.id === goalId ? updated : g) };
}

/* ---------- the document ---------- */

export interface AddGoalInput {
  name: string;
  /** The document's body. Optional. */
  notes?: string;
  /** The checklist. Optional — a sheet can be written as you go. */
  steps?: Array<{ label: string; amount?: number; dueDate?: string; note?: string }>;
  /** Optional — the sheet's due date. */
  targetDate?: string;
}

export function add(state: State, input: AddGoalInput): State {
  if (!input.name.trim()) throw new GoalError('Goal name is required.');
  const todayISO = new Date().toISOString().slice(0, 10);

  const steps: GoalStep[] = (input.steps ?? [])
    .filter(s => s.label.trim())
    .map(s => ({
      id: uid(),
      label: s.label.trim(),
      done: false,
      amount: s.amount != null && Number(s.amount) > 0 ? Number(s.amount) : undefined,
      dueDate: s.dueDate || undefined,
      note: s.note?.trim() || undefined,
      createdAt: todayISO,
    }));

  const goal: Goal = {
    id: uid(),
    name: input.name.trim(),
    notes: input.notes?.trim() || undefined,
    steps,
    targetDate: input.targetDate || undefined,
    createdAt: todayISO,
  };
  return { ...state, goals: [...state.goals, goal] };
}

/**
 * Update a goal's document fields.
 *
 * Only the document's own fields are editable here — name, body and
 * due date. The CHECKLIST is edited through the step operations
 * above, so a step can never be half-edited.
 */
export function update(
  state: State,
  id: string,
  patch: Partial<Pick<Goal, 'name' | 'notes' | 'targetDate'>>
): State {
  return {
    ...state,
    goals: state.goals.map(g => {
      if (g.id !== id) return g;
      return { ...g, ...patch };
    }),
  };
}

export function remove(state: State, id: string): State {
  return { ...state, goals: state.goals.filter(g => g.id !== id) };
}

/* ---------- migrations ---------- */

/**
 * Migration helper: the DOCUMENT migration.
 *
 * A goal used to be a financial instrument — a target, a saved
 * amount and a date. It is now a document with a checklist, and it
 * carries no money of its own. This migration moves every old goal
 * onto the new shape without losing anything the user wrote:
 *
 *   - `steps` is back-filled with one statement per goal, written
 *     from the old target and date, so a migrated goal still has
 *     something on its sheet. The statement is UNTICKED — the old
 *     goal's progress was money, and that cannot honestly be
 *     translated into "how many of your steps are done".
 *   - the old figure becomes that step's AMOUNT. The sheet's figure
 *     is the sum of its steps' amounts, so the number survives in
 *     the one place it now lives, and the title block still shows
 *     it.
 *   - the running total and the contribution entries go. A second
 *     ledger would contradict the accounts.
 */
export function migrateGoalsToDocuments(state: State): State {
  let changed = false;
  const goals = state.goals.map(g => {
    if (Array.isArray(g.steps)) return g;
    changed = true;

    const seed: GoalStep[] = [];
    const legacy = g as Goal & { target?: number; saved?: number; contributions?: unknown[] };
    const target = Number(legacy.target) || 0;
    if (target > 0) {
      seed.push({
        id: uid(),
        label: `Save ${target.toLocaleString('en-IN')} for ${g.name}`,
        done: false,
        amount: target,
        dueDate: g.targetDate,
        note: 'Carried over from your old savings goal.',
        createdAt: g.createdAt,
      });
    }

    // Strip the money fields the document no longer carries.
    const {
      target: _target,
      saved: _saved,
      contributions: _contributions,
      ...rest
    } = legacy;

    return {
      ...rest,
      steps: seed,
      notes: g.notes,
    };
  });
  if (!changed) return state;
  return { ...state, goals };
}
