/**
 * GoalsPage — `/goals`, `/goals/add`, `/goals/:id` (detail) and
 * `/goals/:id/edit` (edit).
 *
 * The 2026-12-04 redesign ("two kinds of paper") rewrote this
 * surface. A goal is now EITHER a NOTE (a **sheet**) OR a PROMISE
 * with a number and a date (a **certificate**), and the kind is
 * DERIVED from the goal's `target` on every render — there is no
 * stored `kind`.
 *
 * `src/screens/GoalsListScreen.tsx` — the list:
 *   - a `<h1>Goals</h1>` and a "+ New goal" plate beside it.
 *   - one card per goal, and the card's CLASS says which paper it
 *     is: `a.goal-sheet` for a note, `a.goal-cert` for a promise.
 *   - a SHEET card carries `.goal-card__title`, the measured scale
 *     (`.goal-card__scale`), the first steps (`.goal-card__step`)
 *     and the count "N of M closed" (`.goal-card__count`).
 *   - a CERTIFICATE card carries `.goal-cert__name`, the promise
 *     (`.goal-certcard__amount`), the deadline
 *     (`.goal-certcard__deadv`) and the milestones
 *     (`.goal-certcard__line`).
 *   - the empty state is the shared `EmptyState`.
 *
 * `src/screens/GoalAddScreen.tsx` — the form:
 *   - a KIND PICKER first: a `role="radiogroup"` named "Kind of
 *     goal" whose two radios are "Sheet" and "Certificate".
 *   - "Title", "Target" (CERTIFICATES ONLY — the field is not on a
 *     sheet's form at all), "The plan, in your words (optional)",
 *     "Due date (optional)".
 *   - the schedule's draft rows are labelled "Step 1 statement" /
 *     "Milestone 1 statement", and a certificate's amount column is
 *     "Milestone 1 amount (optional)".
 *   - the submit button reads "Create sheet" or "Create certificate".
 *
 * `src/screens/GoalDetailScreen.tsx` — the paper:
 *   - a SHEET is `.goal-sheet--detail`: the title
 *     (`.goal-sheet__title`), the rubber stamp
 *     (`.goal-sheet__stamp`), the scale (`.goal-scale`), the
 *     headline "N of M" (`.goal-legend__v`) and the schedule rows
 *     (`.goal-step`).
 *   - a CERTIFICATE is `.goal-cert--detail`: the title
 *     (`.goal-cert__name`), the plain-text status
 *     (`.goal-cert__status`), the seal (`.goal-cert__seal`), the
 *     face (`.goal-cert__amount`, `.goal-cert__deadlinev`) and the
 *     ledger rows (`.goal-cert__line`).
 *   - BOTH papers carry a tick per row: a sheet's is `.goal-tick`,
 *     a certificate's is `.goal-cert__tick`. Both are
 *     `role="checkbox"` with an `aria-checked`, so the ROW is found
 *     by its checkbox rather than by its text.
 *   - a certificate's amount is a BUTTON at rest
 *     (`.goal-cert__la--figure`) and an INPUT while the row is being
 *     edited (`.goal-cert__la--input`).
 *   - "Mark done" closes the paper by hand; "Reopen" opens it again.
 *
 * `src/screens/GoalEditScreen.tsx` — the same kind picker, the same
 * "Title" and "Target" fields, and the schedule edited in place.
 */
import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/**
 * Which paper a goal is written on.
 *
 * The kind is never STORED — it is derived from the goal's `target`
 * — but the Add and Edit forms ask the user which paper they are
 * writing before the form is shown, so the two kinds are named here.
 */
export type GoalKind = 'sheet' | 'certificate';

export class GoalsPage extends BasePage {
  // ─────────────────────────────────────────────────────────────────
  // List screen
  // ─────────────────────────────────────────────────────────────────

  /**
   * The "New goal" plate beside the page title.
   *
   * ⚠️ Its content is a "+" span and a "New goal" span with NO
   * whitespace between them, so the accessible name is "+New goal" —
   * while the empty state's CTA renders "+ New goal" as one text
   * node, WITH a space. A regex covers both spellings; the header
   * plate is picked out by living in the title's row.
   */
  get newGoalButton(): Locator {
    return this.page
      .getByRole('heading', { level: 1 })
      .locator('xpath=../..')
      .getByRole('link', { name: /\+ ?New goal/ });
  }

  /** The empty-state CTA — "+ New goal". */
  get emptyStateCta(): Locator {
    return this.page.getByRole('link', { name: '+ New goal' });
  }

  /** The empty-state heading — "Write down what you're doing". */
  get emptyStateTitle(): Locator {
    return this.page.getByText("Write down what you're doing", { exact: true });
  }

  /** The learn-more link on the shared empty state. */
  get learnMoreLink(): Locator {
    return this.page.getByRole('button', { name: 'How the two kinds of goal work' });
  }

  /** Every goal card — both kinds. */
  get cards(): Locator {
    return this.page.locator('.goal-grid > a');
  }

  /**
   * A goal card, by its name.
   *
   * The name is rendered as a text node inside the card, so
   * `hasText` matches it — but a card's ledger can also carry the
   * name, so the FIRST match is the card whose TITLE carries it.
   */
  card(name: string): Locator {
    return this.page.locator('.goal-grid > a').filter({ hasText: name }).first();
  }

  /** A SHEET card, by its name — a note goal. */
  sheetCard(name: string): Locator {
    return this.page.locator('a.goal-sheet').filter({ hasText: name }).first();
  }

  /** A CERTIFICATE card, by its name — a promise goal. */
  certificateCard(name: string): Locator {
    return this.page.locator('a.goal-cert').filter({ hasText: name }).first();
  }

  // ── Sheet card anatomy ──

  /** A sheet card's title. */
  sheetCardTitle(name: string): Locator {
    return this.sheetCard(name).locator('.goal-card__title');
  }

  /** A sheet card's due-date line — "Due 30 Jun 2027". */
  sheetCardDueLine(name: string): Locator {
    return this.sheetCard(name).locator('.goal-card__serial');
  }

  /**
   * A sheet card's STATUS STAMP — "Open", "Late" or "Closed".
   *
   * The stamp is a rubber label at the top-right of the sheet card.
   */
  sheetCardStamp(name: string): Locator {
    return this.sheetCard(name).locator('.goal-sheet__stamp');
  }

  /**
   * A sheet card's headline count — "0 of 3 closed".
   *
   * The count is a `<b>` (the closed count) beside a `<span>` (the
   * "of M closed" half), so the whole figure is the pair.
   */
  sheetCardCount(name: string): Locator {
    return this.sheetCard(name).locator('.goal-card__count');
  }

  /** The steps a sheet card previews — the first few of the schedule. */
  sheetCardSteps(name: string): Locator {
    return this.sheetCard(name).locator('.goal-card__step');
  }

  /**
   * A sheet card's measured scale — one cell per step.
   *
   * The scale is `aria-hidden`, so it carries no accessible name: it
   * is reached by its class, and the FILLED cells are the ones with
   * `is-on`.
   */
  sheetCardScale(name: string): Locator {
    return this.sheetCard(name).locator('.goal-card__scale > i');
  }

  // ── Certificate card anatomy ──

  /** A certificate card's title. */
  certificateCardTitle(name: string): Locator {
    return this.certificateCard(name).locator('.goal-cert__name');
  }

  /** A certificate card's promise — the big figure on the face. */
  certificateCardAmount(name: string): Locator {
    return this.certificateCard(name).locator('.goal-certcard__amount');
  }

  /** A certificate card's deadline figure. */
  certificateCardDeadline(name: string): Locator {
    return this.certificateCard(name).locator('.goal-certcard__deadv');
  }

  /** A certificate card's deadline label — "Deadline". */
  certificateCardDeadlineLabel(name: string): Locator {
    return this.certificateCard(name).locator('.goal-certcard__deadk');
  }

  /**
   * A certificate card's STATUS — "OPEN", "LATE" or "CLOSED".
   *
   * The certificate's status is PLAIN TEXT, not a stamp: the seal
   * says what the promise IS and the foot says where it stands.
   */
  certificateCardStatus(name: string): Locator {
    return this.certificateCard(name).locator('.goal-certcard__status');
  }

  /** A certificate card's milestone rows. */
  certificateCardMilestones(name: string): Locator {
    return this.certificateCard(name).locator('.goal-certcard__line');
  }

  /** A certificate card's milestone count — "0 of 3 milestones". */
  certificateCardCount(name: string): Locator {
    return this.certificateCard(name).locator('.goal-certcard__count').first();
  }

  /**
   * A certificate card's SEAL — the shape of the promise.
   *
   * The seal carries the number of months the promise runs for and
   * the word under it ("MONTHS" / "NO DATE"), so both halves are
   * read from the same box.
   */
  certificateCardSeal(name: string): Locator {
    return this.certificateCard(name).locator('.goal-cert__seal');
  }

  // ─────────────────────────────────────────────────────────────────
  // The kind picker (Add and Edit)
  // ─────────────────────────────────────────────────────────────────

  /**
   * The KIND PICKER — a radiogroup named "Kind of goal".
   *
   * Both the Add and the Edit screen open with it, and it decides
   * which paper's form is shown. The two options are radios whose
   * accessible names carry the kind's name AND its gloss
   * ("Sheet A note with a checklist"), so they are matched by name
   * with a regex.
   */
  get kindPicker(): Locator {
    return this.page.getByRole('radiogroup', { name: 'Kind of goal' });
  }

  /** The "Sheet" option — a note goal. */
  get sheetKindOption(): Locator {
    return this.kindPicker.getByRole('radio', { name: /^Sheet/ });
  }

  /** The "Certificate" option — a promise goal. */
  get certificateKindOption(): Locator {
    return this.kindPicker.getByRole('radio', { name: /^Certificate/ });
  }

  // ─────────────────────────────────────────────────────────────────
  // Add / Edit form
  // ─────────────────────────────────────────────────────────────────

  /** The goal's title field. */
  get titleInput(): Locator {
    return this.page.getByLabel('Title', { exact: true });
  }

  /**
   * The goal's TARGET — the promise's amount.
   *
   * ⚠️ The field exists ONLY on a certificate. On a sheet it is not
   * rendered at all, so a locator for it must resolve to zero
   * elements — which is exactly what the sheet case asserts.
   */
  get targetInput(): Locator {
    return this.page.getByLabel('Target', { exact: true });
  }

  /** The goal's body — "The plan, in your words (optional)". */
  get notesInput(): Locator {
    return this.page.getByLabel('The plan, in your words (optional)');
  }

  /** The goal's due date. */
  get dueDateInput(): Locator {
    return this.page.getByLabel('Due date (optional)');
  }

  /**
   * The schedule's DRAFT rows on the Add form.
   *
   * Each draft is a `.goal-draft` holding the statement input and —
   * on a certificate — the amount input.
   */
  draftRows(): Locator {
    return this.page.locator('.goal-draft');
  }

  /**
   * A draft row's statement field, by its ordinal.
   *
   * The statement's accessible name is "Step N statement" on a sheet
   * and "Milestone N statement" on a certificate, and N is the row's
   * one-based number — so both wordings are matched.
   */
  draftStatement(index: number): Locator {
    const n = index + 1;
    return this.page.getByRole('textbox', {
      name: new RegExp(`^(Step|Milestone) ${n} statement$`),
    });
  }

  /**
   * A draft row's amount field, by its ordinal — certificates only.
   *
   * The accessible name is "Milestone N amount (optional)".
   */
  draftAmount(index: number): Locator {
    const n = index + 1;
    return this.page.getByRole('spinbutton', {
      name: `Milestone ${n} amount (optional)`,
    });
  }

  /**
   * The "+ Add another step" / "+ Add another milestone" button.
   *
   * The label changes with the picked paper, so the locator matches
   * either wording.
   */
  get addDraftButton(): Locator {
    return this.page.getByRole('button', { name: /\+ Add another (step|milestone)/ });
  }

  /**
   * The form's submit button — "Create sheet" or "Create certificate".
   *
   * The label names the paper the form is about to write, so it is
   * matched by a regex and the caller asserts the exact wording.
   */
  get submitButton(): Locator {
    return this.page.getByRole('button', { name: /^Create (sheet|certificate)$/ });
  }

  /** The Edit form's submit button — "Save changes". */
  get saveChangesButton(): Locator {
    return this.page.getByRole('button', { name: 'Save changes' });
  }

  /** The form's cancel button. */
  get cancelButton(): Locator {
    return this.page.getByRole('button', { name: 'Cancel', exact: true });
  }

  // ─────────────────────────────────────────────────────────────────
  // Detail screen — the sheet
  // ─────────────────────────────────────────────────────────────────

  /**
   * The DETAIL screen's H1 — the goal's name.
   *
   * The heading element itself differs between the two papers — a
   * sheet's H1 is `.goal-sheet__title` and a certificate's is
   * `.goal-cert__name` — so the level-1 heading is the only locator
   * that works for both.
   */
  get screenHeading(): Locator {
    return this.page.getByRole('heading', { level: 1 });
  }

  /** The sheet's title. */
  get sheetTitle(): Locator {
    return this.page.locator('.goal-sheet__title');
  }

  /** The sheet's serial line — "Opened … · due …". */
  get sheetSerial(): Locator {
    return this.page.locator('.goal-sheet__serial');
  }

  /**
   * The sheet's STATUS STAMP — "Open", "Late" or "Closed".
   *
   * The stamp is the tilted label at the top-right of the sheet.
   */
  get sheetStamp(): Locator {
    return this.page.locator('.goal-sheet__stamp');
  }

  /** The sheet's headline count — "0 of 3". */
  get sheetLegendValue(): Locator {
    return this.page.locator('.goal-legend__v');
  }

  /** The sheet's headline label — "Steps closed". */
  get sheetLegendLabel(): Locator {
    return this.page.locator('.goal-legend__k');
  }

  /** The sheet's schedule rows. */
  get sheetSteps(): Locator {
    return this.page.locator('.goal-step');
  }

  /** The schedule section's heading — "Schedule". */
  get sheetScheduleHeading(): Locator {
    return this.page.locator('.goal-sheet__sect-k');
  }

  /**
   * The schedule section's count — "3 remaining" / "All closed".
   *
   * It is a plain span beside the heading, so it is read from its own
   * class rather than as a sibling of the heading.
   */
  get sheetScheduleRemaining(): Locator {
    return this.page.locator('.goal-sheet__sect-n');
  }

  /**
   * A schedule row's TICK.
   *
   * The tick is a `role="checkbox"` whose accessible name is
   * "Tick: {statement}" (or "Untick: …" once it is ticked), so the
   * row is reached by the statement the user wrote.
   */
  stepTick(statement: string): Locator {
    return this.page.getByRole('checkbox', { name: new RegExp(`^(Tick|Untick): ${statement}$`) });
  }

  /** A schedule row's statement field — "Statement of {statement}". */
  stepStatement(statement: string): Locator {
    return this.page.getByRole('textbox', { name: `Statement of ${statement}` });
  }

  /** A schedule row's delete verb — "Delete step: {statement}". */
  stepDeleteButton(statement: string): Locator {
    return this.page.getByRole('button', { name: `Delete step: ${statement}` });
  }

  /** The field that adds a new step to the schedule. */
  get newStepInput(): Locator {
    return this.page.getByRole('textbox', { name: 'New step' });
  }

  /** The "Add step" button. */
  get addStepButton(): Locator {
    return this.page.getByRole('button', { name: 'Add step', exact: true });
  }

  /** The sheet's title-block cells — "Due", "Steps", "Days left". */
  get sheetTitleBlock(): Locator {
    return this.page.locator('.goal-titleblock');
  }

  /**
   * A title-block cell's figure, by its key.
   *
   * The block is a row of label/value pairs, so the value is the
   * cell that HOLDS the key.
   */
  sheetTitleBlockValue(key: string): Locator {
    return this.sheetTitleBlock
      .locator('div')
      .filter({ has: this.page.locator('.goal-titleblock__k', { hasText: key }) })
      .locator('.goal-titleblock__v');
  }

  // ─────────────────────────────────────────────────────────────────
  // Detail screen — the certificate
  // ─────────────────────────────────────────────────────────────────

  /** The certificate's title. */
  get certificateTitle(): Locator {
    return this.page.locator('.goal-cert__name');
  }

  /** The certificate's serial line — "Opened …". */
  get certificateSerial(): Locator {
    return this.page.locator('.goal-cert__serial');
  }

  /**
   * The certificate's STATUS — "Open", "Late" or "Closed".
   *
   * The certificate's status is PLAIN TEXT (the sheet's is a
   * rubber stamp), so it is read from its own class.
   */
  get certificateStatus(): Locator {
    return this.page.locator('.goal-cert__status');
  }

  /** The certificate's seal — the shape of the promise. */
  get certificateSeal(): Locator {
    return this.page.locator('.goal-cert__seal');
  }

  /** The certificate's promise figure. */
  get certificateAmount(): Locator {
    return this.page.locator('.goal-cert__amount');
  }

  /** The certificate's promise caption — "The promise". */
  get certificatePromiseLabel(): Locator {
    return this.page.locator('.goal-cert__facek');
  }

  /** The ledger's heading — "Milestones". */
  get certificateLedgerHeading(): Locator {
    return this.page.locator('.goal-cert__ledgerhead .t');
  }

  /** The certificate's deadline figure. */
  get certificateDeadline(): Locator {
    return this.page.locator('.goal-cert__deadlinev');
  }

  /** The certificate's ledger — the milestones. */
  get certificateLedger(): Locator {
    return this.page.locator('.goal-cert__ledger');
  }

  /** The ledger's head count — "0 of 3 closed". */
  get certificateLedgerCount(): Locator {
    return this.page.locator('.goal-cert__ledgerhead .n');
  }

  /** The certificate's ledger rows. */
  get certificateLines(): Locator {
    return this.page.locator('.goal-cert__line');
  }

  /**
   * A milestone's position label — "Opened" / "First" / "Next" (or
   * "By Jun" when the milestone carries a date).
   *
   * The label sits in the row's own `.goal-cert__lk`, so it is read
   * from the row rather than from the ledger as a whole.
   */
  milestonePositionLabel(index: number): Locator {
    return this.certificateLines.nth(index).locator('.goal-cert__lk');
  }

  /**
   * A milestone's TICK.
   *
   * A certificate's tick is a `role="checkbox"` like a sheet's, and
   * its accessible name carries the milestone's statement.
   */
  milestoneTick(statement: string): Locator {
    return this.page.getByRole('checkbox', { name: new RegExp(`^(Tick|Untick): ${statement}$`) });
  }

  /** A milestone's statement field — "Milestone: {statement}". */
  milestoneStatement(statement: string): Locator {
    return this.page.getByRole('textbox', { name: `Milestone: ${statement}` });
  }

  /**
   * A milestone's AMOUNT, at rest.
   *
   * At rest the amount is a BUTTON ("Edit the amount for
   * {statement}") — the figure is a thing you aim at to open the
   * row for editing, not a dead span.
   */
  milestoneAmountButton(statement: string): Locator {
    return this.page.getByRole('button', { name: `Edit the amount for ${statement}` });
  }

  /**
   * A milestone's AMOUNT field, while the row is being edited.
   *
   * The field only exists once the row is in edit mode, and its
   * accessible name is "Amount for {statement}".
   */
  milestoneAmountInput(statement: string): Locator {
    return this.page.getByRole('spinbutton', { name: `Amount for ${statement}` });
  }

  /** A milestone's delete verb — "Delete milestone: {statement}". */
  milestoneDeleteButton(statement: string): Locator {
    return this.page.getByRole('button', { name: `Delete milestone: ${statement}` });
  }

  /** The field that adds a new milestone to the ledger. */
  get newMilestoneInput(): Locator {
    return this.page.getByRole('textbox', { name: 'New milestone' });
  }

  /** The amount field on the "add a milestone" row. */
  get newMilestoneAmountInput(): Locator {
    return this.page.getByRole('spinbutton', { name: 'Milestone amount (optional)' });
  }

  /** The "Add milestone" button. */
  get addMilestoneButton(): Locator {
    return this.page.getByRole('button', { name: 'Add milestone', exact: true });
  }

  /** The certificate's tally — "0 of 3 milestones closed · …". */
  get certificateTally(): Locator {
    return this.page.locator('.goal-cert__tally');
  }

  // ─────────────────────────────────────────────────────────────────
  // Detail screen — the actions
  // ─────────────────────────────────────────────────────────────────

  /** The "Edit sheet" / "Edit certificate" button. */
  get editButton(): Locator {
    return this.page.getByRole('button', { name: /^Edit (sheet|certificate)$/ });
  }

  /** The "Mark done" button — closes the paper by hand. */
  get markDoneButton(): Locator {
    return this.page.getByRole('button', { name: 'Mark done', exact: true });
  }

  /** The "Reopen sheet" / "Reopen certificate" button. */
  get reopenButton(): Locator {
    return this.page.getByRole('button', { name: /^Reopen (sheet|certificate)$/ });
  }

  /**
   * The danger zone's delete button.
   *
   * Its label names the paper — "Delete sheet" or "Delete
   * certificate" — so it is matched by a regex.
   */
  get deleteButton(): Locator {
    return this.page.getByRole('button', { name: /^Delete (sheet|certificate)$/ });
  }

  // ─────────────────────────────────────────────────────────────────
  // navigation
  // ─────────────────────────────────────────────────────────────────

  /** Go to the goal list. */
  async goto(): Promise<void> {
    await this.gotoRoute('/goals');
    await this.waitForAppReady();
  }

  /** Go to the add-goal form. */
  async gotoAdd(): Promise<void> {
    await this.gotoRoute('/goals/add');
    await this.waitForAppReady();
  }

  /** Open a goal's detail screen by clicking its card. */
  async openGoal(name: string): Promise<void> {
    await this.card(name).click();
    await this.waitForAppReady();
  }

  /**
   * Fill the add-goal form.
   *
   * The kind is picked FIRST — it decides whether the target field
   * and the amount column exist at all — so the target and the
   * milestone amounts are only written on a certificate.
   */
  async fillForm(input: {
    kind: GoalKind;
    title: string;
    target?: string;
    notes?: string;
    dueDate?: string;
    steps?: Array<{ statement: string; amount?: string }>;
  }): Promise<void> {
    if (input.kind === 'certificate') {
      await this.certificateKindOption.click();
    } else {
      await this.sheetKindOption.click();
    }

    await this.titleInput.fill(input.title);

    if (input.target !== undefined) {
      await this.targetInput.fill(input.target);
    }
    if (input.notes !== undefined) {
      await this.notesInput.fill(input.notes);
    }
    if (input.dueDate !== undefined) {
      await this.dueDateInput.fill(input.dueDate);
    }

    const steps = input.steps ?? [];
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i];
      // The form opens with ONE draft row; each further step needs
      // the "+ Add another" click first.
      if (i > 0) await this.addDraftButton.click();
      await this.draftStatement(i).fill(step.statement);
      if (step.amount !== undefined) {
        await this.draftAmount(i).fill(step.amount);
      }
    }
  }

  /**
   * Add a step to a sheet's schedule, from the detail screen.
   *
   * The "new step" field sits below the schedule, and the button is
   * disabled until the field carries a statement.
   */
  async addStep(statement: string): Promise<void> {
    await this.newStepInput.fill(statement);
    await this.addStepButton.click();
  }

  /**
   * Add a milestone to a certificate's ledger, from the detail screen.
   *
   * The amount is optional — most milestones carry none, and the
   * ledger prints a dash for those.
   */
  async addMilestone(statement: string, amount?: string): Promise<void> {
    await this.newMilestoneInput.fill(statement);
    if (amount !== undefined) {
      await this.newMilestoneAmountInput.fill(amount);
    }
    await this.addMilestoneButton.click();
  }
}
