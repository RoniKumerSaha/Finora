/**
 * types.ts — shared domain types for Finora V1.
 *
 * Mirrors the data shape in ARCHITECTURE-SPINE.md §3. These are the types
 * every module imports, so they live here (not co-located with each entity)
 * to avoid circular imports.
 */

export type ISODate = string; // "YYYY-MM-DD"

export type AccountType = 'cash' | 'bank' | 'mobile_wallet' | 'card' | 'other';

export type TxType = 'income' | 'expense' | 'transfer';

export type DebtDirection = 'i_owe' | 'owed_to_me';

export type DebtStatus = 'active' | 'completed' | 'archived';

/**
 * V1.1 (Loan-kind Debt): how payments on a debt are accounted.
 *  - 'flat'  → every payment reduces principal 1-for-1 (today's behaviour).
 *  - 'loan'  → each payment is split into interest + principal based on
 *             outstanding × rate / 12. Requires `interestRate > 0`.
 *
 * Stored as optional; `debts.list()` / `get()` default missing values
 * to `'flat'` so older JSON in localStorage continues to deserialize
 * without a migration.
 */
export type DebtKind = 'flat' | 'loan';

export type InvestmentType = 'dps' | 'fdr' | 'savings';

export type InvestmentStatus = 'active' | 'matured' | 'closed' | 'rolled_over';

/**
 * The KIND of occasion an event is. One per tone in the app — the
 * five kinds the Event Planner's preset kits name, so an event's
 * stamp and the kit that fills it are the same colour.
 *
 * The colour itself and the resolution rules live in
 * `lib/eventTone.ts`; the type lives here with the rest of the
 * stored shapes.
 */
export type EventTone = 'rose' | 'sky' | 'amber' | 'violet' | 'jade';

export type Theme = 'dark';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  openingBalance: number;
  createdAt: ISODate;
}

export interface Transaction {
  id: string;
  type: TxType;
  amount: number;
  date: ISODate;
  accountId?: string;        // for income / expense
  fromAccountId?: string;    // for transfer
  toAccountId?: string;      // for transfer
  categoryId?: string;
  linkedDebtId?: string;
  linkedInvestmentId?: string;
  note?: string;
}

/**
 * One step in a goal's checklist.
 *
 * A goal is a DOCUMENT, and a document is made of statements you
 * tick off. The step is the statement. It may carry its own date and
 * a note under it, but neither is required — most steps are just
 * "do this thing".
 */
export interface GoalStep {
  id: string;
  /** The statement. What the step IS. */
  label: string;
  /** Whether the user has ticked it. */
  done: boolean;
  /**
   * Optional — what this step costs, if it costs anything.
   *
   * A step is a statement, not a transaction, so this is a NOTE on
   * the statement: the money itself still lives in accounts and
   * transactions.
   *
   * It is printed on a CERTIFICATE's milestone only. A sheet is a
   * note and shows no money in any form — a step on a sheet is a
   * thing to DO, not a thing to buy. The data may survive a
   * certificate→sheet switch, but the sheet does not show it.
   */
  amount?: number;
  /** Optional — the step's own deadline, if it has one. */
  dueDate?: ISODate;
  /** Optional — a note under the statement. */
  note?: string;
  createdAt: ISODate;
  /** When it was ticked. */
  doneAt?: ISODate;
}

/**
 * A goal, read as one of TWO kinds of paper.
 *
 * A goal is either a NOTE you wrote yourself, or a PROMISE with a
 * number and a date:
 *
 *   · A goal with NO `target` is a **SHEET** — a note. Its body is
 *     prose, its progress is a checklist of steps, and it carries no
 *     money at all.
 *
 *   · A goal WITH a `target` is a **CERTIFICATE** — a promise. Its
 *     face states the amount and the deadline, and its steps become
 *     the milestones that make the promise real.
 *
 * The KIND IS NOT STORED. It is read off `target` on every render:
 * fill the field in and the goal is a certificate; clear it and it
 * is a sheet. One rule, re-derived every time — so a user who
 * changes their mind about the kind never has to go and unset a
 * second field.
 *
 * The `target` is a STATED AMBITION, not a tracked balance. There is
 * no `saved`, no running total and no contributions: money is tracked
 * in accounts and transactions, and a goal that also kept a running
 * total would be a second, contradictory ledger.
 *
 * `closedAt` is the escape hatch for a goal with NO steps. A checklist
 * can only be closed by ticking every box, so a goal written as a
 * single sentence ("Renew my passport") would have nothing to tick.
 * `closedAt` records that the user closed the sheet by hand.
 */
export interface Goal {
  id: string;
  name: string;
  /** The document's body. Optional — a goal can be a title and a list. */
  notes?: string;
  /** The checklist. The document's body. */
  steps: GoalStep[];
  /**
   * The promise's AMOUNT. Optional.
   *
   * PRESENT → this goal is a certificate. ABSENT → it is a sheet.
   *
   * It is stated, never tracked: the app says what the user said they
   * would do, and the user owns the truth of what they have saved.
   */
  target?: number;
  /**
   * When the user closed the sheet by hand, without ticking every
   * step. Optional — absent while the sheet is open.
   *
   * This is what makes a goal with no steps closable at all: without
   * it, `isGoalClosed` would need `total > 0` and a step-less goal
   * could never be finished.
   */
  closedAt?: ISODate;
  /** The sheet's due date. Optional. */
  targetDate?: ISODate;
  createdAt: ISODate;
}

export interface Debt {
  id: string;
  name: string;
  direction: DebtDirection;
  total: number;
  paidSoFar: number;         // cache — recomputed on every load
  dueDate?: ISODate;
  /** The day the money arrived. On a LOAN this is the term's near
   *  end, and `dueDate` is computed from it (`startDate + termMonths`).
   *  On a FLAT debt it is unused — an informal IOU has no schedule,
   *  so it only ever has a due date.
   *
   *  Optional: records written before this field existed read as
   *  undefined, and `debtStartDate` falls back to walking the due
   *  date back by the term. */
  startDate?: ISODate;
  person?: string;
  status: DebtStatus;
  /** V1.1: how payments are accounted. Defaults to 'flat' on read. */
  kind?: DebtKind;
  /** Annual interest rate %, required when kind === 'loan'. Same
   *  0–100 cap as Investment.rate. Ignored when kind === 'flat'. */
  interestRate?: number;
  /** V1.1: term in whole months. Optional even on loan-kind debts —
   *  if set, the Pay modal pre-fills with the standard EMI from
   *  `loanEMI(principal, rate, termMonths)`. Otherwise the modal
   *  leaves the amount field empty for the user to enter. */
  termMonths?: number;
  createdAt: ISODate;
}

export interface Investment {
  id: string;
  name: string;
  type: InvestmentType;
  /** For FDR/savings: lump-sum deposit. For DPS: ignored; contributions
   *  come through linked expense transactions. */
  principal: number;
  /** DPS only: required monthly contribution in BDT. Ignored for FDR/savings. */
  monthlyContribution?: number;
  rate: number;              // percent, e.g. 8.5
  startDate: ISODate;
  /** Term in whole months. Mutually exclusive with `termDays`: exactly one
   *  must be set (DPS requires `termMonths`; FDR/savings may use either). */
  termMonths: number;
  /** Term in whole calendar days. Used for short-term FDR/savings (< 1 month).
   *  When set, `termMonths` is ignored for both value and date calculations.
   *  Optional — most investments continue to use `termMonths`. */
  termDays?: number;
  payoutAccountId?: string;
  institution?: string;
  status: InvestmentStatus;
  rolledIntoId?: string;
  createdAt: ISODate;
}

export interface Category {
  id: string;
  type: 'income' | 'expense';
  name: string;
  /**
   * Optional icon chosen by the user. Categories ship without one and the
   * picker lets the user attach an emoji on a per-category basis. The
   * field is intentionally free-form (a single grapheme cluster) so we
   * can swap to SVG icons later without a migration.
   */
  emoji?: string;
}

export interface Settings {
  theme: Theme;
  onboardingComplete: boolean;
  /**
   * V1.x — Supabase cloud-sync opt-in. Defaults to `false` everywhere
   * (DEFAULT_STATE, mergeDefaults) so existing users don't silently
   * start sending data to the cloud. The user flips this on explicitly
   * from Settings → Account.
   */
  cloudSyncEnabled?: boolean;
  /** Last signed-in email, surfaced in Settings → Account. Informational. */
  cloudUserEmail?: string | null;
  /**
   * Monotonic ms-epoch bumped by every mutation that flows through
   * `run` / `runPlan` / `add*Plan` / `importAndReplace`. Used as the
   * LWW key during boot reconciliation — see `src/domain/sync.reconcile.ts`.
   */
  stateUpdatedAt?: number;
}

/* ─────────────────────────────────────────────────────────────────────
   Plan types — pure-scratch planner (PRD §9.14 Month, §9.15 Event).
   Strictly separate from `transactions` — these never touch the ledger.
   Persisted via the same localStorage blob as State.
   ──────────────────────────────────────────────────────────────────────*/

/** Emoji + label pair for a PlanCategory. Emoji is free-text. */
export interface PlanCategory {
  id: string;
  emoji: string;
  name: string;
  /** Planned spend target for the month / event. Always ≥ 0. */
  budget: number;
  /** What the user actually plans to put in this jar. Always ≥ 0. */
  planned: number;
  /** Tonal hint for the chip in the grid. Driven by `tone` or auto. */
  tone?: 'primary' | 'accent' | 'info' | 'warn' | 'violet' | 'danger' | 'success';
  /** Set aside: stays in the plan but stops counting toward the Total. */
  aside?: boolean;
  /** The user has PAID this cost in full.
   *
   *  This is the coarse, one-box answer: "this is done, stop asking
   *  me about it". It exists because a cost with no line items has
   *  nothing to tick, and a cost whose line items are all ticked is
   *  already settled by a different route (see `settled` in
   *  `summariseEventLedger`). The two are read together: a cost is
   *  paid when this flag is set OR every one of its items is done. */
  paid?: boolean;
  /** Optional sub-label, e.g. "Monthly · Housing". */
  group?: string;
}

/** A single line item inside a PlanCategory (e.g. "Café × 4 = 800"). */
export interface PlanItem {
  id: string;
  label: string;
  amount: number;
  done: boolean;
}

/** Month Planner: one plan per month identified by ISO YYYY-MM. */
export interface MonthPlan {
  /** "YYYY-MM" */
  key: string;
  plannedIncome: number;
  /** Categories as ordered at save time. Order is purely cosmetic. */
  categories: PlanCategory[];
}

/** Event Planner: each event is its own plan with a date and a list. */
export interface EventPlan {
  id: string;
  name: string;
  /** Date the event happens. ISO YYYY-MM-DD. */
  eventDate: ISODate;
  /** The KIND of occasion — the user picks this. It drives the stamp's
   *  word and the event's colour.
   *
   *  Optional: an event saved before the field existed carries no
   *  type, and falls back to a guess from its name (see
   *  `lib/eventTone.ts`). */
  type?: EventTone;
  /** An emoji glyph. Older plans carry one; it is the tone's last
   *  fallback when the name says nothing. */
  emoji?: string;
  /** Total spend budget for the event. Auto-derived from
   *  `Σ category.budget` (see `summariseEventPlan`) and kept on the
   *  stored plan only for backwards compatibility with older
   *  localStorage state. New mutations always write `0` here and let
   *  the derived value pick up the category budgets on read. */
  budget: number;
  /** What the user actually plans to spend. */
  planned: number;
  /** Itemised categories — mirrors MonthPlanner. Categories know their
   *  own internal line items via `PlanItem[]`. */
  categories: Array<PlanCategory & { items: PlanItem[]; dueDate?: ISODate }>;
}

/* ─────────────────────────────────────────────────────────────────────
   Plan types — Investment Planner (mock) + Loan Calculator (PRD §9.17).
   Strictly separate from `transactions` — these never touch the ledger.
   Persisted via the same localStorage blob as State.
   ──────────────────────────────────────────────────────────────────────*/

/** A mock investment plan. Mirrors `Investment` but with NO payout
 *  account, NO linked transactions, and NO status transitions — these
 *  are pure scratchpad projections (DPS, FDR, savings, term deposit). */
export interface InvestmentPlan {
  id: string;
  name: string;
  /** Mirror of `Investment.type` for parity. */
  type: InvestmentType;
  /** For DPS: monthly installment in BDT. For FDR / savings: ignored. */
  monthlyContribution?: number;
  /** For FDR / savings: lump-sum principal in BDT. For DPS: derived
   *  from `monthlyContribution × termMonths` (informational only). */
  principal: number;
  /** Annual interest rate, %. Same 0–100 cap as the real Investment
   *  type. Recomputes the projection on edit. */
  rate: number;
  /** Plan start date (ISO YYYY-MM-DD). For DPS, the first installment
   *  is assumed to land on this date. For FDR / savings, the deposit
   *  is assumed to land on this date. */
  startDate: ISODate;
  /** Term in whole months. Mutually exclusive with `termDays`. */
  termMonths: number;
  /** Term in whole calendar days. Mutually exclusive with `termMonths`. */
  termDays?: number;
  institution?: string;
  notes?: string;
  /** "Monthly deposit scheme" / "Fixed deposit receipt" / "Other". */
  kit?: 'dps' | 'fdr' | 'other';
  /** True when the plan has been edited since the last Save. The user
   *  must tap Save to clear this flag — explicit Save / Delete UX
   *  (see `SaveResetBar`) so that backing out of a fresh kit never
   *  leaves an unwanted projection behind in the store. */
  dirty: boolean;
  /** ISO date (YYYY-MM-DD) of the last Save. Null until the user has
   *  confirmed the plan at least once. */
  savedAt: ISODate | null;
}

/** A single row in the loan amortization table. Mirrors standard
 *  amortisation math: each period the borrower pays a fixed amount
 *  (EMI), the interest for that period is `outstanding × rate/12`,
 *  and the principal portion is `EMI − interest`. */
export interface LoanInstallment {
  /** 1-based period index. */
  period: number;
  /** The fixed monthly payment (EMI). */
  payment: number;
  /** Interest portion of the payment (`outstanding × monthlyRate`). */
  interest: number;
  /** Principal portion of the payment (`EMI − interest`). */
  principalPaid: number;
  /** Outstanding balance after this period's payment. */
  remaining: number;
  /** The calendar month this payment falls in (ISO YYYY-MM-DD, day = 1). */
  dueDate: ISODate;
}

/** A loan calculator scratchpad. Like `InvestmentPlan`, this is a pure
 *  projection: no real money movement, no link to debts, no link to
 *  any account. The user enters principal + rate + term + start month
 *  and the app fills in the amortization table. */
export interface LoanPlan {
  id: string;
  name: string;
  /** Total borrowed amount in BDT. */
  principal: number;
  /** Annual interest rate, %. 0–100 cap (same as the Investment rules). */
  rate: number;
  /** Term in whole months. Must be > 0. */
  termMonths: number;
  /** When the first payment is due (ISO YYYY-MM-DD, day = 1). */
  startDate: ISODate;
  /** Optional EMI override. When null the EMI is derived from the
   *  standard formula. */
  emiOverride?: number;
  /** True when the plan has been edited since the last Save. The user
   *  must tap Save to clear this flag — explicit Save / Delete UX
   *  so that backing out of a fresh "+ New projection" never leaves
   *  an unwanted empty projection behind in the store. */
  dirty: boolean;
  /** ISO date (YYYY-MM-DD) of the last Save. Null until the user has
   *  confirmed the plan at least once. */
  savedAt: ISODate | null;
}

export interface State {
  version: 1;
  accounts: Account[];
  transactions: Transaction[];
  goals: Goal[];
  debts: Debt[];
  investments: Investment[];
  categories: Category[];
  /** Per-month planning scratchpads. Keyed by `monthPlan.key` (YYYY-MM). */
  monthPlans: MonthPlan[];
  /** Independent event scratchpads. Each event is its own plan. */
  eventPlans: EventPlan[];
  /** Mock investment scratchpads — DPS / FDR / savings projections.
   *  Never moves real money. (PRD §9.17.) */
  investmentPlans: InvestmentPlan[];
  /** Loan calculator scratchpads with amortization tables. Never
   *  moves real money. (PRD §9.17.) */
  loanPlans: LoanPlan[];
  settings: Settings;
}

export type BannerKind = 'success' | 'info' | 'error';

export interface Banner {
  id?: string;
  /** Visual treatment. Defaults to 'info' when unspecified. */
  kind?: BannerKind;
  what: string;
  why: string;
  fix: string;
  /** Override the per-kind default (success/info 3000ms, error 6000ms). */
  durationMs?: number;
}

/**
 * A moment-of-success feedback channel. Used for save flows where the
 * user has already moved on by the time the message would land —
 * toasts appear top-right, dwell briefly, and fade. Errors stay on the
 * sticky banner (use `Banner`).
 *
 * Differences from `Banner`:
 *   - No `fix` line (save flows rarely need a fix prompt).
 *   - Optional `action` for "View" / "Undo" affordances.
 *   - Auto-clears on a timer; no X-button dismissal needed.
 */
export interface Toast {
  id: string;
  kind: 'success' | 'info' | 'error';
  what: string;
  /** Optional one-line detail beneath the headline. */
  why?: string;
  /** Optional action affordance — renders as a primary text-link. */
  action?: { label: string; onClick: () => void };
  /** Override the per-kind default (success/info 1500ms, error 4000ms). */
  durationMs?: number;
}