/**
 * goals.spec.ts — FIN-G01, FIN-G02, FIN-G04.
 *
 * The goals domain after the 2026-12-04 redesign ("two kinds of
 * paper"). A goal is EITHER a NOTE (a **sheet**) OR a PROMISE with a
 * number and a date (a **certificate**), and the kind is DERIVED
 * from the goal's `target` on every render — there is no stored
 * `kind`.
 *
 *   - FIN-G01 — the SHEET's lifecycle: write it, tick its steps, add
 *     one, retitle it, close it by hand, reopen it, delete it.
 *   - FIN-G02 — the CERTIFICATE's validation and its status states:
 *     what the form refuses, what the certificate's face and ledger
 *     read, and the open / late / closed statuses.
 *   - FIN-G04 — the plan-not-ledger boundary (R11): nothing a goal
 *     does — a milestone's amount, a tick, a close — moves an account
 *     balance or creates a transaction.
 *
 * ⚠️ **FIN-G03 is gone.** The redesign deliberately REMOVED the pace
 * classification from goals: a goal no longer keeps a saved amount,
 * so there is nothing to compare against a planned rate, and "Pace:
 * Ahead" / "Pace: Behind" no longer exist anywhere in the app. The
 * manual case went with them.
 *
 * Each manual case becomes EXACTLY ONE test, titled with its manual
 * ID and the manual title verbatim. `**Priority:** High` cases carry
 * the `@smoke` tag — in the details object, never in the title.
 *
 * Every selector lives in `GoalsPage` (or `AccountsPage` /
 * `TransactionsPage` / `HomePage`); this file carries no locator
 * strings and no copy literals — every user-visible string is read
 * from `test/data/goals.json`.
 */
import { expect, test } from '@playwright/test';
import { AccountsPage } from '../pages/AccountsPage';
import { GoalsPage, type GoalKind } from '../pages/GoalsPage';
import { HomePage } from '../pages/HomePage';
import { TransactionsPage } from '../pages/TransactionsPage';
import { ConfirmDialog } from '../pages/component/ConfirmDialog';
import { Feedback } from '../pages/component/Feedback';
import { seedState, reseedState } from '../fixtures/app-state';
import {
  goalLedgerState,
  goalStatusState,
  noGoalsState,
} from '../fixtures/seed-data';
import goalsJson from '../../data/goals.json' with { type: 'json' };

const data = goalsJson;

/**
 * Narrow a kind read off the JSON store to the two the app offers.
 *
 * The data file carries the kind as a plain string, so the two
 * legitimate values are checked here rather than cast blindly.
 */
function kind(value: string): GoalKind {
  if (value !== 'sheet' && value !== 'certificate') {
    throw new Error(`Unknown goal kind in the data store: "${value}"`);
  }
  return value;
}

test.describe('Goals', () => {
  let goals: GoalsPage;

  test.beforeEach(async ({ page }) => {
    goals = new GoalsPage(page);
  });

  // ─────────────────────────────────────────────────────────────────
  // FIN-G01 — the sheet's lifecycle
  // ─────────────────────────────────────────────────────────────────

  test('FIN-G01 Goal lifecycle', { tag: '@smoke' }, async ({ page }) => {
    const lifecycle = data.G01_lifecycle;
    const expected = lifecycle.expected;
    await seedState(page, noGoalsState());

    await test.step('Open Goals and read the empty state', async () => {
      await goals.goto();

      await expect(goals.emptyStateTitle).toHaveText(expected.emptyStateTitle);
      await expect(goals.emptyStateCta).toBeVisible();
    });

    await test.step('Click "+ New goal" and pick the Sheet', async () => {
      await goals.emptyStateCta.click();

      await goals.submitButton.waitFor({ state: 'visible' });

      // The kind picker opens on the sheet, and the sheet's form has
      // NO target field — the promise is not on a note's form at all.
      await expect(goals.sheetKindOption).toHaveAttribute('aria-checked', 'true');
      await expect(goals.targetInput).toHaveCount(0);
    });

    await test.step('Write the sheet and save it', async () => {
      await goals.fillForm({
        kind: kind(lifecycle.kind),
        title: lifecycle.created.title,
        notes: lifecycle.created.notes,
        dueDate: lifecycle.created.dueDate,
        steps: lifecycle.created.steps.map(s => ({ statement: s.statement })),
      });

      // The submit names the paper it is about to write.
      await expect(goals.submitButton).toHaveText(expected.submitLabel);

      await goals.submitButton.click();

      await expect(page).toHaveURL(/#\/goals$/);
    });

    await test.step('Read the card', async () => {
      const card = goals.sheetCard(lifecycle.created.title);
      await expect(card).toBeVisible();

      await expect(goals.sheetCardTitle(lifecycle.created.title)).toHaveText(
        expected.cardTitle,
      );
      await expect(goals.sheetCardDueLine(lifecycle.created.title)).toHaveText(
        expected.cardDueLine,
      );
      await expect(goals.sheetCardStamp(lifecycle.created.title)).toHaveText(
        expected.cardStamp,
      );
      await expect(goals.sheetCardCount(lifecycle.created.title)).toHaveText(
        expected.cardCount,
      );

      // The scale carries one cell per step.
      await expect(goals.sheetCardScale(lifecycle.created.title)).toHaveCount(
        expected.cardScaleCells,
      );
    });

    await test.step('Open the sheet and read its schedule', async () => {
      await goals.openGoal(lifecycle.created.title);

      await expect(goals.sheetTitle).toHaveText(expected.detailTitle);
      await expect(goals.sheetStamp).toHaveText(expected.detailStamp);
      await expect(goals.sheetLegendLabel).toHaveText(expected.legendLabel);
      await expect(goals.sheetLegendValue).toHaveText(expected.legendValue);

      // The schedule says what is left to do.
      await expect(goals.sheetScheduleHeading).toHaveText(
        expected.scheduleHeading,
      );
      await expect(goals.sheetScheduleRemaining).toHaveText(
        expected.scheduleRemaining,
      );

      await expect(goals.sheetSteps).toHaveCount(
        lifecycle.created.steps.length,
      );
    });

    await test.step('Tick the first step', async () => {
      const first = lifecycle.created.steps[0].statement;
      await goals.stepTick(first).click();

      await expect(goals.sheetLegendValue).toHaveText(expected.tickedLegendValue);
      await expect(goals.stepTick(first)).toHaveAttribute('aria-checked', 'true');
    });

    await test.step('Add a step to the schedule', async () => {
      await goals.addStep(lifecycle.addedStep.statement);

      await expect(goals.sheetSteps).toHaveCount(
        lifecycle.created.steps.length + 1,
      );
      await expect(
        goals.stepStatement(lifecycle.addedStep.statement),
      ).toHaveValue(lifecycle.addedStep.statement);
    });

    await test.step('Read the card again — the count has moved', async () => {
      await goals.goto();

      await expect(goals.sheetCardCount(lifecycle.created.title)).toHaveText(
        expected.tickedCount,
      );
    });

    await test.step('Open the sheet and change its title', async () => {
      await goals.openGoal(lifecycle.created.title);
      await goals.editButton.click();

      await goals.saveChangesButton.waitFor({ state: 'visible' });
      await goals.titleInput.fill(lifecycle.edited.title);
      await goals.saveChangesButton.click();

      await expect(goals.sheetTitle).toHaveText(expected.editedTitle);

      const feedback = new Feedback(page);
      await feedback.expectBannerText(expected.updateToast);
      await feedback.expectBannerText(expected.updateToastBody);
      await feedback.expectBannerText(expected.updateToastFix);
    });

    await test.step('Close the sheet by hand', async () => {
      await goals.markDoneButton.click();

      const dialog = new ConfirmDialog(page);
      await expect(dialog.heading).toHaveText(expected.closeConfirm);
      await dialog.confirm(expected.closeConfirmLabel);

      // The stamp reads "Closed" — the paper is stamped as done.
      await expect(goals.sheetStamp).toHaveText(expected.closedStamp);

      const feedback = new Feedback(page);
      await feedback.expectBannerText(expected.closeToast);
      await feedback.expectBannerText(expected.closeToastBody);
      await feedback.expectBannerText(expected.closeToastFix);
    });

    await test.step('Reopen it', async () => {
      await goals.reopenButton.click();

      await expect(goals.sheetStamp).toHaveText(expected.detailStamp);

      const feedback = new Feedback(page);
      await feedback.expectBannerText(expected.reopenToast);
      await feedback.expectBannerText(expected.reopenToastBody);
    });

    await test.step('Delete the sheet', async () => {
      await goals.deleteButton.click();

      const dialog = new ConfirmDialog(page);
      await expect(dialog.heading).toHaveText(expected.deleteConfirm);
      await dialog.confirm(expected.deleteConfirmLabel);

      await expect(page).toHaveURL(/#\/goals$/);
      await expect(goals.card(lifecycle.edited.title)).toHaveCount(0);
    });

    await test.step('Read the "Sheet deleted" banner', async () => {
      // The banner is raised by the delete and the screen then
      // navigates away, so its 3 s lifetime starts at the click — it
      // can be GONE by the time a later step looks for it. The
      // retrying `expect` on the banner locator re-checks until the
      // banner appears, rather than failing with a bare
      // "element(s) not found".
      const feedback = new Feedback(page);
      await expect(feedback.banner).toContainText(expected.deleteToast, {
        timeout: 5_000,
      });
      await expect(feedback.banner).toContainText(expected.deleteToastBody);
      await expect(feedback.banner).toContainText(expected.deleteToastFix);
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // FIN-G02 — the certificate's validation and the status states
  // ─────────────────────────────────────────────────────────────────

  test('FIN-G02 Goal validation and status states', { tag: '@smoke' }, async ({ page }) => {
    const validation = data.G02_validation;
    const certificate = validation.certificate;
    const expected = validation.expected;
    await seedState(page, noGoalsState());

    await test.step('Open the Add goal form and pick the Certificate', async () => {
      await goals.gotoAdd();

      await goals.certificateKindOption.click();

      // A certificate's form carries the target field; a sheet's does
      // not. The picker decides it.
      await expect(goals.certificateKindOption).toHaveAttribute(
        'aria-checked',
        'true',
      );
      await expect(goals.targetInput).toBeVisible();
    });

    await test.step('Leave the title empty and try to save', async () => {
      await goals.titleInput.fill('');

      // The save is disabled.
      await expect(goals.submitButton).toBeDisabled();

      // Bypassing it raises the banner — the same thing the manual
      // case reaches through devtools.
      await goals.submitButton.evaluate((button: HTMLButtonElement) => {
        button.removeAttribute('disabled');
      });
      await goals.submitButton.click();

      const feedback = new Feedback(page);
      await feedback.expectBannerText(validation.titleRequired.banner.what);
      await feedback.expectBannerText(validation.titleRequired.banner.why);
      await feedback.expectBannerText(validation.titleRequired.banner.fix);
    });

    await test.step('Enter 0 as the target and try to save', async () => {
      await goals.titleInput.fill(certificate.title);
      await goals.targetInput.fill(validation.invalidTarget);

      // The save is disabled — a certificate promises a figure, and
      // zero is not one.
      await expect(goals.submitButton).toBeDisabled();

      await goals.submitButton.evaluate((button: HTMLButtonElement) => {
        button.removeAttribute('disabled');
      });
      await goals.submitButton.click();

      const feedback = new Feedback(page);
      await feedback.expectBannerText(validation.targetRequired.banner.what);
      await feedback.expectBannerText(validation.targetRequired.banner.why);
      await feedback.expectBannerText(validation.targetRequired.banner.fix);
    });

    await test.step('Give a milestone an amount of 0', async () => {
      await goals.targetInput.fill(certificate.target);
      await goals.draftStatement(0).fill(certificate.milestones[0].statement);
      await goals.draftAmount(0).fill(validation.invalidMilestoneAmount);

      await expect(goals.submitButton).toBeDisabled();

      await goals.submitButton.evaluate((button: HTMLButtonElement) => {
        button.removeAttribute('disabled');
      });
      await goals.submitButton.click();

      const feedback = new Feedback(page);
      await feedback.expectBannerText(validation.amountRequired.banner.what);
      await feedback.expectBannerText(validation.amountRequired.banner.why);
      await feedback.expectBannerText(validation.amountRequired.banner.fix);
    });

    await test.step('Write the certificate and save it', async () => {
      await goals.fillForm({
        kind: kind(validation.kind),
        title: certificate.title,
        target: certificate.target,
        notes: certificate.notes,
        dueDate: certificate.dueDate,
        steps: certificate.milestones.map(m => ({
          statement: m.statement,
          amount: m.amount,
        })),
      });

      await expect(goals.submitButton).toHaveText(expected.submitLabel);

      await goals.submitButton.click();

      await expect(page).toHaveURL(/#\/goals$/);
    });

    await test.step('Read the certificate card', async () => {
      const card = goals.certificateCard(certificate.title);
      await expect(card).toBeVisible();

      await expect(goals.certificateCardTitle(certificate.title)).toHaveText(
        expected.cardTitle,
      );
      // The face states the promise — "৳300,000".
      await expect(goals.certificateCardAmount(certificate.title)).toHaveText(
        expected.cardAmount,
      );
      await expect(goals.certificateCardDeadline(certificate.title)).toHaveText(
        expected.cardDeadline,
      );
      await expect(
        goals.certificateCardDeadlineLabel(certificate.title),
      ).toHaveText(expected.cardDeadlineLabel);
      await expect(goals.certificateCardStatus(certificate.title)).toHaveText(
        expected.cardStatus,
      );
      await expect(goals.certificateCardCount(certificate.title)).toHaveText(
        expected.cardCount,
      );
    });

    await test.step('Open the certificate and read its face and ledger', async () => {
      await goals.openGoal(certificate.title);

      await expect(goals.certificateStatus).toHaveText(expected.detailStatus);

      // The face names the promise and states it.
      await expect(goals.certificatePromiseLabel).toHaveText(
        expected.promiseLabel,
      );
      await expect(goals.certificateAmount).toHaveText(expected.cardAmount);

      // The ledger names the milestones and counts them.
      await expect(goals.certificateLedgerHeading).toHaveText(
        expected.ledgerHeading,
      );
      await expect(goals.certificateLedgerCount).toHaveText(
        expected.ledgerCount,
      );
      await expect(goals.certificateTally).toHaveText(expected.tally);
      await expect(goals.certificateLines).toHaveCount(
        certificate.milestones.length,
      );

      // The first milestone is the one that opens the promise.
      await expect(goals.milestonePositionLabel(0)).toHaveText(
        expected.milestoneLabel,
      );
    });

    await test.step('Read the first milestone\'s amount, and the one with none', async () => {
      // A milestone that carries an amount states it…
      await expect(
        goals.milestoneAmountButton(certificate.milestones[0].statement),
      ).toHaveText(expected.firstMilestoneAmount);

      // …and a milestone with no amount of its own shows a dash, not
      // a bare ৳.
      await expect(
        goals.milestoneAmountButton(certificate.milestones[2].statement),
      ).toHaveText(expected.noAmountMilestone);
    });

    await test.step('Tick the first milestone', async () => {
      const first = certificate.milestones[0].statement;
      await goals.milestoneTick(first).click();

      await expect(goals.certificateLedgerCount).toHaveText(
        expected.tickedLedgerCount,
      );
      await expect(goals.milestoneTick(first)).toHaveAttribute(
        'aria-checked',
        'true',
      );
    });

    await test.step('Edit the first milestone\'s amount', async () => {
      const first = certificate.milestones[0].statement;

      // The amount at rest is a BUTTON — clicking it opens the row
      // for editing and puts the caret in the field.
      await goals.milestoneAmountButton(first).click();

      const field = goals.milestoneAmountInput(first);
      await field.waitFor({ state: 'visible' });
      await field.fill(certificate.editedMilestoneAmount);

      // The figure at rest reads the new amount.
      await expect(goals.milestoneAmountButton(first)).toHaveText(
        expected.editedAmount,
      );
    });

    await test.step('Read the status states', async () => {
      // The seed lands on the NEXT load — an init script only runs
      // on a navigation, and the page is already on the certificate.
      await reseedState(page, goalStatusState());

      await goals.goto();

      const statuses = data.G03_statusStates;

      // A sheet whose every step is ticked is CLOSED.
      await expect(
        goals.sheetCardStamp(statuses.closed.title),
      ).toHaveText(statuses.expected.closedStamp);

      // A certificate whose deadline has passed and whose work is
      // still open is LATE.
      await expect(
        goals.certificateCardStatus(statuses.late.title),
      ).toHaveText(statuses.expected.lateCertificateStatus);
    });

    await test.step('Read the closed sheet\'s own status and count', async () => {
      const statuses = data.G03_statusStates;
      await goals.openGoal(statuses.closed.title);

      await expect(goals.sheetStamp).toHaveText(statuses.expected.closedStatus);
      await expect(goals.sheetLegendValue).toHaveText(
        statuses.expected.closedLegendValue,
      );
    });

    await test.step('Read the late certificate\'s own status line', async () => {
      const statuses = data.G03_statusStates;
      await goals.openGoal(statuses.late.title);

      await expect(goals.certificateStatus).toHaveText(
        statuses.expected.lateStatus,
      );
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // FIN-G04 — a goal never moves a balance
  // ─────────────────────────────────────────────────────────────────

  test('FIN-G04 A goal never moves an account balance', { tag: '@smoke' }, async ({ page }) => {
    const ledger = data.G04_noLedgerEffect;
    await seedState(page, goalLedgerState());

    const accounts = new AccountsPage(page);
    const transactions = new TransactionsPage(page);
    const home = new HomePage(page);

    // The Home Cash figure, read before the goal is written, so the
    // after-read can assert it did not move.
    let cashBefore = '';

    await test.step('Read the balance of Cash on Accounts', async () => {
      await accounts.goto();
      await expect(accounts.balanceValue(ledger.accountName)).toHaveText(
        ledger.expected.balanceBefore,
      );
    });

    await test.step('Read the Home status bar BEFORE the goal', async () => {
      await home.goto();

      // The Cash figure is the sum of every account balance — this is
      // the value the goal must not move.
      cashBefore = (await home.stripValue('Cash').innerText()).trim();
    });

    await test.step('Write a certificate with a milestone that carries an amount', async () => {
      await goals.goto();
      await goals.emptyStateCta.click();

      await goals.fillForm({
        kind: 'certificate',
        title: ledger.title,
        target: ledger.target,
        steps: [
          {
            statement: ledger.milestone.statement,
            amount: ledger.milestone.amount,
          },
        ],
      });
      await goals.submitButton.click();

      await expect(page).toHaveURL(/#\/goals$/);
    });

    await test.step('Tick the milestone and close the paper', async () => {
      await goals.openGoal(ledger.title);

      await goals.milestoneTick(ledger.milestone.statement).click();

      const dialog = new ConfirmDialog(page);
      await goals.markDoneButton.click();
      await dialog.confirm(ledger.expected.closeConfirmLabel);

      await expect(goals.certificateStatus).toHaveText(
        ledger.expected.closedStatus,
      );
    });

    await test.step('Read the balance of Cash on Accounts again', async () => {
      await accounts.goto();

      // The balance is UNCHANGED — a goal is a plan entry.
      await expect(accounts.balanceValue(ledger.accountName)).toHaveText(
        ledger.expected.balanceAfter,
      );
    });

    await test.step('Read the Transactions list', async () => {
      await transactions.goto();

      // The list is EMPTY — a goal creates no transaction.
      await expect(transactions.rows).toHaveCount(0);
    });

    await test.step('Read the Home status bar', async () => {
      await home.goto();

      // A goal is plan data, not a transaction — so the account
      // balance the Cash figure is built from is unchanged.
      await expect(home.stripValue('Cash')).toHaveText(cashBefore);
    });
  });
});
