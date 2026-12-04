/**
 * goals.ts — pure CRUD for goal documents.
 *
 * 2026-12-04 redesign ("two kinds of paper"): a goal is either a
 * NOTE you wrote yourself, or a PROMISE with a number and a date.
 * So Goals prints two kinds of paper — a **sheet** for the note, a
 * **certificate** for the promise.
 *
 * The KIND IS NEVER STORED. It is read off the goal's `target`:
 *
 *   target present → a certificate (a promise with a number)
 *   target absent  → a sheet (a note you wrote for yourself)
 *
 * One rule, re-derived on every render, so clearing the target turns
 * a certificate back into a sheet with nothing else to remember.
 *
 * The `target` is STATED, never tracked: there is no `saved`, no
 * running total and no contributions. Money lives in accounts and
 * transactions, and a goal that kept a second running total would
 * be a second, contradictory ledger.
 *
 * Migration: when an old goal — which was a savings target with an
 * amount saved — is loaded, its target is KEPT, because that is now
 * the field that decides which paper it is. See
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

/* ---------- the two kinds of paper ---------- */

/**
 * The goal's KIND — which paper it is printed on.
 *
 *   'sheet'       a note. No money anywhere on it.
 *   'certificate' a promise. A face, a deadline and milestones.
 *
 * The kind is DERIVED from the `target`, never stored. A goal with a
 * target is a certificate; a goal without one is a sheet. There is no
 * `kind` field to fall out of step with the number.
 *
 * A target of zero is no target. A goal that "saves ৳0" is a note
 * about nothing, and it should read as a sheet rather than as a
 * certificate engraved with a zero.
 */
export type GoalKind = 'sheet' | 'certificate';

export function goalKind(goal: Goal | undefined): GoalKind {
  if (!goal) return 'sheet';
  return goal.target != null && Number(goal.target) > 0 ? 'certificate' : 'sheet';
}

/** True when the goal is a certificate — a promise with a number. */
export function isCertificate(goal: Goal | undefined): boolean {
  return goalKind(goal) === 'certificate';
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
 * The goal's PROMISE — the amount on a certificate's face.
 *
 * A sheet has no promise and no figure, so this is 0 for one. The
 * number is STATED, never tracked: it is what the user said they
 * would do, and the app keeps no running total beside it.
 */
export function goalPromise(goal: Goal): number {
  return goalKind(goal) === 'certificate' ? Number(goal!.target) : 0;
}

/**
 * The sum of a certificate's milestone amounts.
 *
 * The milestones carry the amounts that are PARTS of the promise — the
 * last one is the promise itself and carries nothing, so the sum never
 * restates the face. A sheet has no milestones with money on them.
 */
export function goalMilestoneTotal(goal: Goal): number {
  if (goalKind(goal) !== 'certificate') return 0;
  return (goal.steps ?? []).reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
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

/**
 * Rewrite one step, in place, where the user is reading it.
 *
 * This is the sheet's own editing path — the same shape the Event
 * Plan's line items use. A step's statement, amount and date are
 * things the user typed, and they should be fixable on the page they
 * are read on rather than on a separate screen.
 *
 * The step's ID and its tick state are PRESERVED: retyping a step's
 * wording must not silently reopen it.
 */
export function editStep(
  state: State,
  goalId: string,
  stepId: string,
  patch: Partial<Pick<GoalStep, 'label' | 'amount' | 'dueDate' | 'note'>>
): State {
  const goal = get(state, goalId);
  if (!goal) throw new GoalError(`Goal not found: ${goalId}`);
  const steps = goal.steps ?? [];
  if (!steps.some(s => s.id === stepId)) return state;

  const updated: Goal = {
    ...goal,
    steps: steps.map(s => {
      if (s.id !== stepId) return s;
      const next: GoalStep = { ...s, ...patch };
      // An emptied amount is an ABSENT amount, not a zero — a step
      // with no cost has no cost.
      if (patch.amount !== undefined) {
        next.amount = patch.amount != null && Number(patch.amount) > 0 ? Number(patch.amount) : undefined;
      }
      // An emptied date is an ABSENT date.
      if (patch.dueDate !== undefined) {
        next.dueDate = patch.dueDate || undefined;
      }
      if (patch.label !== undefined) {
        next.label = patch.label.trim();
      }
      return next;
    }),
  };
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
  /**
   * The promise's amount. Optional — and it is what decides the
   * KIND. Fill it in and the goal is a certificate; leave it empty
   * and it is a sheet.
   */
  target?: number;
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
    target: input.target != null && Number(input.target) > 0 ? Number(input.target) : undefined,
    targetDate: input.targetDate || undefined,
    createdAt: todayISO,
  };
  return { ...state, goals: [...state.goals, goal] };
}

/**
 * Update a goal's document fields.
 *
 * Only the document's own fields are editable here — name, body, due
 * date and the promise's amount. The CHECKLIST is edited through the
 * step operations above, so a step can never be half-edited.
 *
 * Setting `target` to nothing turns the goal back into a sheet. That
 * is the whole of the "change the kind" story: the amount IS the
 * kind, and the amount is a field you can clear.
 */
export function update(
  state: State,
  id: string,
  patch: Partial<Pick<Goal, 'name' | 'notes' | 'targetDate' | 'target'>>
): State {
  return {
    ...state,
    goals: state.goals.map(g => {
      if (g.id !== id) return g;
      const next: Goal = { ...g, ...patch };
      // An emptied target is an ABSENT target — and an absent target
      // is what makes the goal a sheet again.
      if (patch.target !== undefined) {
        next.target = patch.target != null && Number(patch.target) > 0 ? Number(patch.target) : undefined;
      }
      return next;
    }),
  };
}

export function remove(state: State, id: string): State {
  return { ...state, goals: state.goals.filter(g => g.id !== id) };
}

/* ---------- migrations ---------- */

/**
 * Migration helper: the TWO-PAPERS migration.
 *
 * A goal used to be a financial instrument — a target, a saved amount
 * and a date. It is now one of two kinds of paper, chosen by whether
 * it has a target. This migration moves every old goal onto the new
 * shape without losing anything the user wrote:
 *
 *   - the old `target` is KEPT. It is exactly the field that now
 *     decides which paper the goal is printed on, so a legacy money
 *     goal arrives as a CERTIFICATE and a legacy note goal arrives as
 *     a sheet. Stripping it would silently turn every old promise
 *     into a note.
 *   - the running total and the contribution entries go. A second
 *     ledger would contradict the accounts.
 *   - a money goal gets NO synthetic step. The target IS the promise
 *     and the steps are its milestones — a sheet that carried both
 *     the target and a step saying the same thing would make the
 *     reader add them up twice.
 *   - a goal with NO target gets one unticked step written from its
 *     name and date, so a migrated sheet still has something on its
 *     schedule. The old goal's progress was money, and that cannot
 *     honestly be translated into "how many of your steps are done".
 */
export function migrateGoalsToDocuments(state: State): State {
  let changed = false;
  const goals = state.goals.map(g => {
    if (Array.isArray(g.steps)) return g;
    changed = true;

    const seed: GoalStep[] = [];
    const legacy = g as Goal & { target?: number; saved?: number; contributions?: unknown[] };
    const target = Number(legacy.target) || 0;

    if (target <= 0) {
      // A NOTE goal — it needs a step, because a sheet with an empty
      // schedule has nothing to tick.
      seed.push({
        id: uid(),
        label: g.name,
        done: false,
        dueDate: g.targetDate,
        createdAt: g.createdAt,
      });
    }

    // Strip the money fields the goal no longer carries, but KEEP the
    // target — it is the promise, and it is what picks the paper.
    const {
      saved: _saved,
      contributions: _contributions,
      ...rest
    } = legacy;

    return {
      ...rest,
      target: target > 0 ? target : undefined,
      steps: seed,
      notes: g.notes,
    };
  });
  if (!changed) return state;
  return { ...state, goals };
}
