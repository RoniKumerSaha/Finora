/**
 * eventPlans.spec.ts — FIN-L03, FIN-L08, FIN-L09.
 *
 * The Event Planner is a pure scratchpad: each event has a date, a
 * set of costs, and a total budget DERIVED from `Σ cost.budget`. It
 * never touches the ledger.
 *
 * ## The sheet
 *
 * The detail screen is ONE travel ticket — a body (the itinerary)
 * and a stub (the money), torn apart along a perforation:
 *
 *   - **The stub** carries the punched countdown, the three figures
 *     (Total / Paid / Still to pay) and the ONE closing sentence.
 *   - **The body** carries the costs in DATE ORDER, each with a date
 *     stamp, an urgency phrase and a figure.
 *
 * ## The three derived numbers
 *
 * `summariseEventLedger` (`src/domain/plans.ts`) computes them, and
 * the difference matters for every assertion:
 *
 *   - **total** = `Σ cost.budget` — what the user typed per cost.
 *     A cost with no budget falls back to its own line-item sum, so
 *     it still counts.
 *   - **paid**  = `Σ amount` over the TICKED line items only.
 *   - **left**  = `total − paid` — what is still owed, never below
 *     zero.
 *
 * The stub's three figures always add up: `Total − Paid = Still to
 * pay`.
 *
 * ## Known gaps this suite ASSERTS
 *
 * The manual plan documents missing behaviour as part of the
 * EXPECTED RESULT — the PRD §9.15.2 five event kits (wedding, trip,
 * religious, party, generic) are not implemented, and the build ships
 * a single generic preset panel. That absence is asserted here as a
 * positive fact about the build rather than as a `test.fail()`.
 */
import { expect, test } from '@playwright/test';
import { EventPlansPage } from '../pages/EventPlansPage';
import { ConfirmDialog } from '../pages/component/ConfirmDialog';
import { Feedback } from '../pages/component/Feedback';
import { seedState } from '../fixtures/app-state';
import { baseState, eventPlanState } from '../fixtures/seed-data';
import plansJson from '../../data/plans.json' with { type: 'json' };

const data = plansJson;

/** The seeded event's id — `test/data/plans.json` owns it. */
const EVENT_ID = 'event-trip';

test.describe('Event Plan', () => {
  let events: EventPlansPage;
  let confirm: ConfirmDialog;
  let feedback: Feedback;

  test.beforeEach(async ({ page }) => {
    events = new EventPlansPage(page);
    confirm = new ConfirmDialog(page);
    feedback = new Feedback(page);
  });

  // ─────────────────────────────────────────────────────────────────
  // FIN-L03 — the event list and the create flow
  // ─────────────────────────────────────────────────────────────────

  test('FIN-L03 Event Plan — list and create', { tag: '@smoke' }, async ({ page }) => {
    const l03 = data.L03_eventCreate;
    const expected = l03.expected;

    await seedState(page, baseState());

    await test.step('Open Plan → Events and read the H1 and the empty state', async () => {
      await events.gotoList();

      await expect(events.heading).toHaveText(expected.listHeading);
      await expect(events.emptyStateTitle).toHaveText(expected.emptyTitle);
      await expect(events.emptyStateBody).toHaveText(expected.emptyBody);
      await expect(events.cards).toHaveCount(0);
    });

    await test.step('Click "+ New event"', async () => {
      await events.openCreateForm();

      // The create form is the HEAD of a ticket.
      await expect(events.createForm).toBeVisible();
      await expect(events.eventNameInput).toBeVisible();
      await expect(events.eventDateInput).toBeVisible();
      await expect(events.unallocatedInput).toBeVisible();
      await expect(events.createEventButton).toBeVisible();
    });

    await test.step('Enter the name, the date and the unallocated amount, and create the event', async () => {
      // The form is already open — fill it in place rather than
      // re-opening it (the header's "+ New event" button disappears
      // once the form is showing).
      await events.eventNameInput.fill(l03.created.name);
      await events.eventDateInput.fill(l03.created.eventDate);
      await events.unallocatedInput.fill(l03.created.unallocated);
      await events.createEventButton.click();

      // The app navigates to the detail route.
      await expect(page).toHaveURL(/#\/plan\/event\/.+/);
    });

    await test.step('Read the ticket', async () => {
      // ONE sheet — the body and the stub.
      await expect(events.ticket).toBeVisible();
      await expect(events.ticketBody).toBeVisible();
      await expect(events.ticketStub).toBeVisible();

      await expect(events.ticketName).toHaveText(l03.created.name);

      // The stub's Total is the sum of the cost budgets.
      await expect(events.stubTotal).toHaveText(expected.headerTotalAmount);
      await expect(events.stubPaid).toHaveText('৳ 0');
      await expect(events.stubStillToPay).toHaveText(expected.headerTotalAmount);
    });

    await test.step('The unallocated amount seeds one "🪙 Unallocated" cost', async () => {
      // The unallocated figure does NOT set an event-level budget — it
      // becomes a cost, so the total is still the sum of the cost
      // budgets.
      await expect(events.rows).toHaveCount(1);
      await expect(events.rowName('Unallocated')).toBeVisible();
      // The emoji and the name are separate nodes on the row.
      await expect(events.rowName('Unallocated')).toContainText('🪙');

      // The event's own budget is derived — there is no field for it.
      await expect(
        events.absent.control('textbox', /total/i),
      ).toHaveCount(0);
    });

    await test.step('Read the event card on the list', async () => {
      await events.gotoList();

      const card = events.card(l03.created.name);
      await expect(card).toBeVisible();

      // The emoji, the name, the date and the relative-day phrase.
      // The card prints the date SHORT — "Jun 15 2030" — while the
      // ticket's head prints it long, "15 Jun 2030".
      await expect(card).toContainText('🏖️');
      await expect(events.cardDateLine(l03.created.name)).toContainText(
        'Jun 15 2030',
      );
      await expect(events.cardDateLine(l03.created.name)).toContainText(
        'days to go',
      );

      // The card's money — the fare, split into the total and what is
      // still to pay.
      await expect(events.cardTotal(l03.created.name)).toHaveText(
        expected.headerTotalAmount,
      );
      await expect(events.cardStillToPay(l03.created.name)).toHaveText(
        expected.headerTotalAmount,
      );

      // The status line counts the costs.
      await expect(events.cardStatus(l03.created.name)).toContainText('1 cost');
    });

    await test.step('The PRD five event kits are not implemented', async () => {
      // *Known gap* (FIN-L03 / PRD §9.15.2): the build ships a single
      // generic preset panel — a wedding event does not receive
      // wedding categories.
      await expect(events.absent.text(/wedding kit|trip kit|religious kit|party kit/i, false)).toHaveCount(0);
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // FIN-L08 — the ticket, its costs and the derived total
  // ─────────────────────────────────────────────────────────────────

  test('FIN-L08 Event Plan detail, costs and the derived total', { tag: '@smoke' }, async ({ page }) => {
    const l08 = data.L08_eventDetail;
    const expected = l08.expected;

    // The fixture already carries the manual case's own precondition:
    // `Hotel` 40000 with a 40000 line item, and `Tickets` 12000 with a
    // 12000 line item.
    await seedState(page, eventPlanState());

    await test.step('Open the ticket and read the stub', async () => {
      await events.gotoDetail(EVENT_ID);

      await expect(events.ticketName).toHaveText("Cox's Bazar trip");

      // The stub's three figures.
      await expect(events.stubTotal).toHaveText(expected.headerTotalAmount);
      await expect(events.stubPaid).toHaveText(expected.paidAmount);
      await expect(events.stubStillToPay).toHaveText(expected.stillToPayAmount);

      // The stub's three figures add up: Total − Paid = Still to pay.
      // 52000 − 12000 = 40000.
      await expect(events.stubStillToPay).toHaveText(expected.stillToPayAmount);
    });

    await test.step('The itinerary is in DATE order', async () => {
      // Tickets (10 Jun) before Hotel (14 Jun).
      await expect(events.rows).toHaveCount(2);
      await expect(events.rows.first()).toContainText('Tickets');
      await expect(events.rows.last()).toContainText('Hotel');
    });

    await test.step('Read the editor for "Hotel"', async () => {
      const hotel = l08.categories[0];

      await events.openCostEditor(hotel.name);

      await expect(events.categoryEditorTitle).toContainText(hotel.name);
      await expect(
        events.categoryEditorDialog.getByText(expected.editorSubLine, { exact: true }),
      ).toBeVisible();

      // The fields.
      await expect(events.categoryBudgetInput).toHaveValue(hotel.budget);
      await expect(events.categorySpentInput).toBeVisible();
      await expect(events.categoryDueDateInput).toBeVisible();
      await expect(events.lineItemsHeading).toHaveText('Line items');

      // The composer.
      await expect(events.newLineItemLabelInput).toHaveAttribute(
        'placeholder',
        expected.composerPlaceholder,
      );
      await expect(events.newLineItemAmountInput).toHaveAttribute(
        'placeholder',
        expected.amountPlaceholder,
      );

      // The seeded line item.
      await expect(events.lineItemCheckbox(hotel.itemLabel)).toBeVisible();
    });

    await test.step('A cost with no budget shows the "No budget" pill', async () => {
      // Clear the budget and the pill flips to "No budget" — the
      // editor has an explicit state for a missing budget.
      await events.categoryBudgetInput.fill('');
      await expect(events.categoryBudgetPill).toHaveText(expected.noBudgetPill);

      // Put it back.
      await events.categoryBudgetInput.fill(l08.categories[0].budget);
      await expect(events.categoryBudgetPill).toHaveText('Budget set');
      await events.categoryDoneButton.click();
      await expect(events.categoryEditorDialog).toHaveCount(0);
    });

    await test.step('The total changes as a cost is edited', async () => {
      await events.openCostEditor('Hotel');
      await events.categoryBudgetInput.fill('45000');
      await events.categoryDoneButton.click();
      await expect(events.categoryEditorDialog).toHaveCount(0);

      // 45000 + 12000 = 57000.
      await expect(events.stubTotal).toHaveText(expected.editedTotalAmount);

      // Put it back.
      await events.openCostEditor('Hotel');
      await events.categoryBudgetInput.fill('40000');
      await events.categoryDoneButton.click();
      await expect(events.categoryEditorDialog).toHaveCount(0);
      await expect(events.stubTotal).toHaveText(expected.headerTotalAmount);
    });

    await test.step('There is no field in which the event total can be typed', async () => {
      // The total is derived — the only editable numbers live in the
      // cost editor.
      await expect(
        events.absent.control('textbox', /total/i),
      ).toHaveCount(0);
    });

    await test.step('The closing sentence names what is still owed', async () => {
      await expect(events.stubNote).toBeVisible();
      await expect(events.stubNote).toContainText('still to pay');
    });

    await test.step('The ticket has no timeline rail', async () => {
      // The rail repeated what the itinerary already said — each
      // cost's date appeared twice. The ticket prints it once.
      await expect(events.absent.text(expected.timelineHeader, true)).toHaveCount(0);
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // FIN-L09 — validation, completion, set-aside and deletion
  // ─────────────────────────────────────────────────────────────────

  test('FIN-L09 Event Plan validation, completion, set-aside and deletion', async ({ page }) => {
    const l09 = data.L09_eventValidation;
    const expected = l09.expected;

    await seedState(page, eventPlanState());
    await events.gotoList();

    await test.step('Open the create form, fill only the date, and create', async () => {
      await events.openCreateForm();
      await events.eventDateInput.fill('2030-06-15');
      await events.createEventButton.click();

      const banner = await feedback.readBanner({
        title: expected.nameRequired.what,
      });
      expect(banner.title).toBe(expected.nameRequired.what);
      expect(banner.body).toBe(expected.nameRequired.why);
      expect(banner.fix).toBe(expected.nameRequired.fix);

      // The form stays open and no event was created.
      await expect(events.eventNameInput).toBeVisible();
      await expect(events.cards).toHaveCount(1);
    });

    await test.step('Open the create form again, fill only the name, and create', async () => {
      await events.cancelCreateButton.click();
      await events.openCreateForm();
      await events.eventNameInput.fill('Wedding');
      await events.createEventButton.click();

      const banner = await feedback.readBanner({
        title: expected.dateRequired.what,
      });
      expect(banner.title).toBe(expected.dateRequired.what);
      expect(banner.body).toBe(expected.dateRequired.why);
      expect(banner.fix).toBe(expected.dateRequired.fix);

      await expect(events.eventDateInput).toBeVisible();
      await expect(events.cards).toHaveCount(1);
    });

    await test.step('Open an event and add a cost with no name', async () => {
      await events.cancelCreateButton.click();
      await events.gotoDetail(EVENT_ID);

      await events.addCostButton.click();
      await events.newCostNameInput.fill('');
      await events.saveCostButton.click();

      const banner = await feedback.readBanner({
        title: expected.categoryNameRequired.what,
      });
      expect(banner.title).toBe(expected.categoryNameRequired.what);
      expect(banner.body).toBe(expected.categoryNameRequired.why);
      expect(banner.fix).toBe(expected.categoryNameRequired.fix);

      // No cost was added.
      await expect(events.rows).toHaveCount(2);
    });

    await test.step('A line item\'s amount is editable in place', async () => {
      // The line items are where the user reads a cost's
      // breakdown, so the number there has to be the one they can
      // change — reading a summary of something they could not
      // touch where they were reading it was the bug.
      await events.rowCaret('Tickets').click();
      await expect(events.rowItems('Tickets').first()).toBeVisible();

      await events.itemAmount('Bus tickets').fill('15000');

      // The stub's totals move: Tickets' budget is 12000 and its
      // line item is now 15000, so the row is no longer settled and
      // the sheet still balances.
      await expect(events.stubTotal).toHaveText('৳ 52,000');
      await expect(events.stubPaid).toHaveText('৳ 15,000');
      await expect(events.stubStillToPay).toHaveText('৳ 37,000');

      // Put it back.
      await events.itemAmount('Bus tickets').fill('12000');
      await expect(events.stubTotal).toHaveText('৳ 52,000');
      await expect(events.stubStillToPay).toHaveText('৳ 40,000');
    });

    await test.step('Tick every line item in every cost', async () => {
      // "Hotel" → "Two nights" 40000.
      await events.openCostEditor('Hotel');
      await events.lineItemCheckbox('Two nights').click();
      await events.categoryDoneButton.click();
      await expect(events.categoryEditorDialog).toHaveCount(0);

      // Every line item across every cost is now paid — the stub says
      // so in its closing sentence.
      await expect(events.stubPaid).toHaveText('৳ 52,000');
      await expect(events.stubStillToPay).toHaveText('৳ 0');
      await expect(events.stubNote).toContainText('Everything is paid');
    });

    await test.step('The eye takes a cost out of the totals', async () => {
      // The eye is the REVERSIBLE verb — "keep it, don't count it".
      // The ✕ is the irreversible one.
      await events.rowAsideButton('Hotel').click();

      // Hotel's 40000 leaves the Total; only Tickets' 12000 remains.
      await expect(events.stubTotal).toHaveText('৳ 12,000');
      await expect(events.stubStillToPay).toHaveText('৳ 0');

      // The eye stays lit so the cost can be counted again.
      await expect(events.rowAsideButton('Hotel')).toHaveAttribute('aria-pressed', 'true');

      // Put it back.
      await events.rowAsideButton('Hotel').click();
      await expect(events.stubTotal).toHaveText('৳ 52,000');
    });

    await test.step('The ✕ removes a cost, after confirming', async () => {
      await events.rowRemoveButton('Hotel').click();

      await expect(confirm.dialog).toBeVisible();
      await expect(confirm.heading).toHaveText(
        expected.deleteCategoryTitle.replace('{name}', 'Hotel'),
      );
      await expect(confirm.body).toHaveText(expected.deleteCategoryBody);
      await expect(confirm.dangerLine).toHaveText(expected.deleteCategoryDanger);

      await confirm.confirm('Delete category');

      // The row is gone and the totals moved.
      await expect(events.rows).toHaveCount(1);
      await expect(events.stubTotal).toHaveText('৳ 12,000');
    });

    await test.step('Open the event\'s date editor', async () => {
      await events.editEventDetailsButton.click();

      await expect(events.editEventDialog).toBeVisible();
      await expect(
        events.editEventDialog.getByText(expected.dateEditorTitle, { exact: true }),
      ).toBeVisible();
      await expect(
        events.editEventDialog.getByText(expected.dateEditorNote, { exact: true }),
      ).toBeVisible();

      // The total is NOT editable there.
      await expect(events.editEventDateInput).toBeVisible();
      await expect(
        events.editEventDialog.getByLabel(/total/i),
      ).toHaveCount(0);

      // "Save changes" stays disabled until the date actually changes.
      await expect(events.saveEventChangesButton).toBeDisabled();

      await events.editEventDialog.getByRole('button', { name: 'Cancel' }).click();
      await expect(events.editEventDialog).toHaveCount(0);
    });

    await test.step('Delete the event and confirm', async () => {
      await events.gotoList();

      await events.deleteEventButton("Cox's Bazar trip").click();

      await expect(confirm.dialog).toBeVisible();
      await expect(confirm.heading).toHaveText(expected.deleteEventTitle);
      await expect(confirm.body).toHaveText(expected.deleteEventBody);

      await confirm.confirm('Delete');

      await expect(events.cards).toHaveCount(0);
      await expect(events.emptyStateTitle).toBeVisible();
    });
  });
});
