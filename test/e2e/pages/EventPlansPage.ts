/**
 * EventPlansPage — `/plan/event` (the list) and
 * `/plan/event/:id` (the detail).
 *
 * `src/screens/EventPlanScreen.tsx` — the list:
 *   - H1 "Plan an event" and a "+ New event" button that reveals an
 *     inline create form (the HEAD of a ticket): an emoji picker,
 *     "Event name", "Event date", "Unallocated (optional)", and
 *     "Create event" / "Cancel".
 *   - one `.event-card` per event — a TICKET STUB: the emoji and the
 *     name at the top, the date and the countdown, the money (Total
 *     and Still to pay), a status line, and a punched countdown in
 *     the foot.
 *   - the empty state reads "Plan your first event".
 *
 * `src/screens/EventPlanDetailScreen.tsx` — the detail:
 *   - ONE `.event-ticket`: a BODY (the itinerary) and a STUB (the
 *     money, torn off along the perforation).
 *   - the body's rows are `.event-row` — a date stamp, the name, a
 *     "Next up" flag, the urgency phrase, the figure, and two verbs
 *     (the eye = set aside, the ✕ = remove).
 *   - the stub carries the punched countdown (`.event-punch`), the
 *     Total / Paid / Still-to-pay rows (`.event-stubrow`), and the
 *     one closing sentence (`.event-stubnote`).
 *
 * The event's TOTAL budget is derived from `Σ category.budget` — the
 * "Unallocated" input on the create form seeds a single "🪙
 * Unallocated" category rather than setting the event's own budget.
 */
import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

export class EventPlansPage extends BasePage {
  // ── List screen ──

  /** The list screen's H1. */
  get heading(): Locator {
    return this.page.getByRole('heading', { level: 1, name: 'Plan an event' });
  }

  /**
   * The header's "+ New event" button — the one beside the page title.
   *
   * ⚠️ The empty state renders a *second* "+ New event" button, so a
   * bare `getByRole('button', { name: /New event/ })` is ambiguous.
   * The header button is the one that lives in the title's row, so
   * this locator is scoped to the row that holds the H1.
   *
   * The header button's accessible name is "+New event" — the "+"
   * glyph and the label are ADJACENT spans with no whitespace
   * between them, so the accessible name has no space. The
   * empty-state button renders "+ New event" as one text node, with
   * a space. A regex covers both spellings.
   */
  get newEventButton(): Locator {
    return this.page
      .getByRole('heading', { level: 1 })
      .locator('xpath=../..')
      .getByRole('button', { name: /\+ ?New event/ });
  }

  /** Every event card — a TICKET on the list. */
  get cards(): Locator {
    return this.page.locator('.event-ticket--card');
  }

  /** An event card, by its name. */
  card(name: string): Locator {
    return this.page.locator('.event-ticket--card').filter({ hasText: name }).first();
  }

  /** The empty-state heading. */
  get emptyStateTitle(): Locator {
    return this.page.getByText('Plan your first event', { exact: true });
  }

  /**
   * The empty state's body copy.
   *
   * "Set a date. Add categories with their own budgets — the event's
   * total is the sum of category budgets."
   */
  get emptyStateBody(): Locator {
    return this.page.getByText(
      'Set a date. Add categories with their own budgets — the event\'s total is the sum of category budgets.',
      { exact: true },
    );
  }

  /** The "Delete {name}" button on an event card. */
  deleteEventButton(name: string): Locator {
    return this.page.getByRole('button', { name: `Delete ${name}` });
  }

  /**
   * An event card's date line — "15 Jun 2030 · N overdue".
   *
   * The date and the overdue count are one string, so the whole line
   * is matched.
   */
  cardDateLine(name: string): Locator {
    return this.card(name).locator('.event-ticket__when');
  }

  /**
   * An event card's "Total" figure.
   *
   * The card stacks the money — the label above, the figure below —
   * so both figures land on the card's ONE right edge.
   */
  cardTotal(name: string): Locator {
    return this.card(name).locator('.event-stubrow:not(.event-stubrow--big) .event-stubrow__n').first();
  }

  /** An event card's "Still to pay" figure. */
  cardStillToPay(name: string): Locator {
    return this.card(name).locator('.event-stubrow--big .event-stubrow__n').first();
  }

  /**
   * An event card's countdown figure.
   *
   * The countdown lives on the card's STUB, and its figure is the
   * number in `.event-punch__v` — the unit ("DAYS") sits beside it
   * in `.event-punch__u`.
   */
  cardCountdown(name: string): Locator {
    return this.card(name).locator('.event-punch__v').first();
  }

  /**
   * An event card's KIND stamp — "WEDDING" / "TRIP" / "PARTY" /
   * "RELIGIOUS" / "GENERAL".
   */
  cardStamp(name: string): Locator {
    return this.card(name).locator('.event-ticket__stamp').first();
  }

  /**
   * An event card's costs — the rows in the body, each with a name,
   * a figure and a date.
   */
  cardCostRows(name: string): Locator {
    return this.card(name).locator('.event-ticket__cost');
  }

  /**
   * An event card's overdue count — the red "N overdue" that rides
   * with the date.
   */
  cardOverdue(name: string): Locator {
    return this.card(name).locator('.event-ticket__overdue').first();
  }

  // ── Create form ──

  /** The create form — the HEAD of a ticket. */
  get createForm(): Locator {
    return this.page.locator('.event-form');
  }

  get eventNameInput(): Locator {
    return this.page.getByLabel('Event name');
  }

  get eventDateInput(): Locator {
    return this.page.getByLabel('Event date');
  }

  get unallocatedInput(): Locator {
    return this.page.getByLabel('Unallocated (optional)');
  }

  get createEventButton(): Locator {
    return this.page.getByRole('button', { name: 'Create event' });
  }

  get cancelCreateButton(): Locator {
    return this.page.getByRole('button', { name: 'Cancel', exact: true });
  }

  // ── Detail screen ──

  /** The whole ticket sheet. */
  get ticket(): Locator {
    return this.page.locator('.event-ticket');
  }

  /** The ticket's BODY — the itinerary. */
  get ticketBody(): Locator {
    return this.page.locator('.event-ticket__body');
  }

  /** The ticket's STUB — the money, torn off along the perforation. */
  get ticketStub(): Locator {
    return this.page.locator('.event-ticket__stub');
  }

  /** The ticket's name — the event's name. */
  get ticketName(): Locator {
    return this.page.locator('.event-ticket__name');
  }

  /** The ticket's serial — "Ticket No. EV-2026-03". */
  get ticketSerial(): Locator {
    return this.page.locator('.event-ticket__serial');
  }

  /** The ticket's stamp — "Boarding" / "Today" / "Landed". */
  get ticketStamp(): Locator {
    return this.page.locator('.event-ticket__stamp');
  }

  /** The detail's "← Events" back link. */
  get detailBackLink(): Locator {
    return this.page.getByRole('button', { name: '← Events' });
  }

  /** The pencil button that opens the event-date editor. */
  get editEventDetailsButton(): Locator {
    return this.page.getByRole('button', { name: 'Edit event details' });
  }

  // ── The countdown ──

  /** The punched countdown's day count. */
  get daysToGoValue(): Locator {
    return this.page.locator('.event-punch__n');
  }

  /** One hole per day in the punched countdown. */
  get punchHoles(): Locator {
    return this.page.locator('.event-punch__h');
  }

  // ── The stub's money ──

  /**
   * The stub's "Total" figure.
   *
   * The three stub rows are `.event-stubrow`; the big one (Still to
   * pay) carries `--big` and is the LAST of the three.
   */
  get stubTotal(): Locator {
    return this.page.locator('.event-stubrow').first().locator('.event-stubrow__n');
  }

  /** The stub's "Paid" figure. */
  get stubPaid(): Locator {
    return this.page.locator('.event-stubrow').nth(1).locator('.event-stubrow__n');
  }

  /** The stub's "Still to pay" figure — the fare. */
  get stubStillToPay(): Locator {
    return this.page.locator('.event-stubrow--big .event-stubrow__n');
  }

  /** The stub's one closing sentence. */
  get stubNote(): Locator {
    return this.page.locator('.event-stubnote');
  }

  // ── The itinerary ──

  /**
   * Every itinerary row.
   *
   * ⚠️ The "Add a cost" button is NOT a row — it lives outside
   * `.event-row`, so no filter is needed.
   */
  get rows(): Locator {
    return this.page.locator('.event-row');
  }

  /** An itinerary row, by its cost name. */
  row(name: string): Locator {
    return this.page.locator('.event-row').filter({ hasText: name }).first();
  }

  /** A row's name button — clicking it opens the editor. */
  rowName(name: string): Locator {
    return this.page.locator('.event-row__name').filter({ hasText: name }).first();
  }

  /** A row's date stamp — the day over the month. */
  rowDateStamp(name: string): Locator {
    return this.page.locator('.event-datestamp').filter({
      has: this.page.locator('xpath=../..').filter({ hasText: name }),
    }).first();
  }

  /** A row's urgency phrase — "In 10 days", "3 days overdue", "Paid in full". */
  rowUrgency(name: string): Locator {
    return this.page.locator('.event-row__stamp').filter({
      has: this.page.locator('xpath=../..').filter({ hasText: name }),
    }).first();
  }

  /** A row's money figure — what's left on that cost. */
  rowFigure(name: string): Locator {
    return this.page.locator('.event-row__fig').filter({
      has: this.page.locator('xpath=../..').filter({ hasText: name }),
    }).first();
  }

  /** The "Next up" flag on the row. */
  rowNextFlag(name: string): Locator {
    return this.row(name).locator('.event-nextflag');
  }

  /** A row's eye — "keep it, don't count it". */
  rowAsideButton(name: string): Locator {
    return this.page.getByRole('button', { name: `Set aside ${name}` })
      .or(this.page.getByRole('button', { name: `Count ${name} again` }));
  }

  /** A row's ✕ — removes the cost. */
  rowRemoveButton(name: string): Locator {
    return this.page.getByRole('button', { name: `Remove ${name}` });
  }

  /** A row's caret — opens the line items. */
  rowCaret(name: string): Locator {
    return this.page.getByRole('button', { name: `Show line items for ${name}` })
      .or(this.page.getByRole('button', { name: `Hide line items for ${name}` }));
  }

  /** A row's line items. */
  rowItems(name: string): Locator {
    return this.row(name).locator('.event-item');
  }

  /** A line item's tick — marks it paid. */
  itemTick(label: string): Locator {
    return this.page.getByRole('button', { name: `Mark ${label} as paid` })
      .or(this.page.getByRole('button', { name: `Mark ${label} as unpaid` }));
  }

  /**
   * A line item's AMOUNT field — editable in place on the row.
   *
   * The field's accessible name is "Amount for {label}".
   */
  itemAmount(label: string): Locator {
    return this.page.getByRole('spinbutton', { name: `Amount for ${label}` });
  }

  /** The "Add a cost" button — opens the new-cost composer. */
  get addCostButton(): Locator {
    return this.page.getByRole('button', { name: /Add a cost/ });
  }

  // ── New-cost composer ──

  /** The composer's name field. */
  get newCostNameInput(): Locator {
    return this.page.getByPlaceholder('Cost name — e.g. Venue');
  }

  /** The composer's due-date field. */
  get newCostDueDateInput(): Locator {
    return this.page.getByLabel('Due date (optional)');
  }

  get saveCostButton(): Locator {
    return this.page.getByRole('button', { name: 'Add cost' });
  }

  get cancelCostButton(): Locator {
    return this.page.getByRole('button', { name: 'Cancel', exact: true });
  }

  // ── Category editor modal ──

  /** The category editor's dialog. */
  get categoryEditorDialog(): Locator {
    return this.page.getByRole('dialog').filter({ hasText: 'Budget · spent (sum of line items) · due date.' });
  }

  /**
   * The category editor's heading — the category's name.
   *
   * The dialog carries a second `h3` ("Line items"), so the title is
   * matched by its `aria-labelledby` id rather than by level.
   */
  get categoryEditorTitle(): Locator {
    return this.categoryEditorDialog.locator('#cat-editor-title');
  }

  /** The category editor's budget field. */
  get categoryBudgetInput(): Locator {
    return this.categoryEditorDialog.getByLabel('Budget', { exact: true });
  }

  /** The category editor's read-only "Spent" field. */
  get categorySpentInput(): Locator {
    return this.categoryEditorDialog.getByLabel('Spent', { exact: true });
  }

  /**
   * The editor's prompt for an untouched line item — "Tap the amount
   * field to set the cost for this category."
   *
   * It only appears when the cost has exactly ONE line item and that
   * item is still at 0 and unpaid — the seeded "Main cost".
   */
  get categorySeededLinePrompt(): Locator {
    return this.categoryEditorDialog.getByText(
      'Tap the amount field to set the cost for this category.',
      { exact: true },
    );
  }

  /** The editor's budget-state pill — "Budget set" / "No budget". */
  get categoryBudgetPill(): Locator {
    return this.categoryEditorDialog.locator('span.rounded-pill').first();
  }

  /** The category editor's due-date field. */
  get categoryDueDateInput(): Locator {
    return this.categoryEditorDialog.getByLabel('Due date', { exact: true });
  }

  /** The "Line items" section heading. */
  get lineItemsHeading(): Locator {
    return this.categoryEditorDialog.getByRole('heading', { name: 'Line items' });
  }

  /** The editor's "N of M done" caption. */
  get categoryDoneCount(): Locator {
    return this.categoryEditorDialog.getByText(/\d+ of \d+ done/);
  }

  /**
   * A line item's checkbox.
   *
   * A line-item row is a `grid-cols-[20px_1fr_100px_36px]` grid whose
   * first cell is the checkbox. The composer row — the one with the
   * "Add a line" placeholder — has an EMPTY first cell, so filtering
   * on the checkbox alone excludes it.
   *
   * ⚠️ The row's label is an `<input value="…">`, not a text node, so
   * `hasText` never matches it. The row is found by the LABEL
   * INPUT's value instead.
   *
   * ⚠️ The `has:` inner locator is re-rooted relative to the row, so
   * it must be PAGE-rooted — a dialog-scoped inner locator matches
   * nothing and silently filters every row out.
   */
  lineItemCheckbox(label: string): Locator {
    return this.categoryEditorDialog
      .locator('div.grid.grid-cols-\\[20px_1fr_100px_36px\\]')
      .filter({ has: this.page.locator(`input[value="${label}"]`) })
      .locator('input[type="checkbox"]');
  }

  /**
   * A line item's amount input.
   *
   * Found by the row's label input, for the same reason as
   * `lineItemCheckbox`.
   */
  lineItemAmountInput(label: string): Locator {
    return this.categoryEditorDialog
      .locator('div.grid.grid-cols-\\[20px_1fr_100px_36px\\]')
      .filter({ has: this.page.locator(`input[value="${label}"]`) })
      .locator('input[type="number"]')
      .first();
  }

  /** The composer's line-label input. */
  get newLineItemLabelInput(): Locator {
    return this.categoryEditorDialog.getByPlaceholder('Add a line — e.g. Deposit, Tickets');
  }

  /** The composer's amount input. */
  get newLineItemAmountInput(): Locator {
    return this.categoryEditorDialog.getByPlaceholder('Amount');
  }

  /** The composer's "Add line item" button. */
  get addLineItemButton(): Locator {
    return this.categoryEditorDialog.getByRole('button', { name: 'Add line item' });
  }

  /** A line item's remove button. */
  removeLineItemButton(label: string): Locator {
    return this.categoryEditorDialog.getByRole('button', { name: `Remove line item ${label}` });
  }

  /** The editor's "Done" button. */
  get categoryDoneButton(): Locator {
    return this.categoryEditorDialog.getByRole('button', { name: 'Done', exact: true });
  }

  /** The editor's "Done with this category?" footer. */
  get doneWithCategoryLabel(): Locator {
    return this.categoryEditorDialog.getByText('Done with this category?', { exact: true });
  }

  /** The editor's "Delete category" button. */
  get deleteCategoryButton(): Locator {
    return this.categoryEditorDialog.getByRole('button', { name: 'Delete category' });
  }

  // ── Edit-event-date modal ──

  /** The event-date editor's dialog. */
  get editEventDialog(): Locator {
    return this.page.getByRole('dialog').filter({ hasText: 'Edit event date' });
  }

  /** The event-date editor's date field. */
  get editEventDateInput(): Locator {
    return this.editEventDialog.getByLabel('Event date');
  }

  get saveEventChangesButton(): Locator {
    return this.editEventDialog.getByRole('button', { name: 'Save changes' });
  }

  // ── navigation ──

  async gotoList(): Promise<void> {
    await this.gotoRoute('/plan/event');
    await this.waitForAppReady();
  }

  async gotoDetail(id: string): Promise<void> {
    await this.gotoRoute(`/plan/event/${id}`);
    await this.waitForAppReady();
  }

  /** Reveal the inline create form. */
  async openCreateForm(): Promise<void> {
    await this.newEventButton.click();
    await this.eventNameInput.waitFor({ state: 'visible' });
  }

  /**
   * Create an event and wait for the detail route.
   *
   * The app navigates to `/plan/event/:id` on a successful create.
   */
  async createEvent(input: {
    name: string;
    eventDate: string;
    unallocatedBudget?: string;
  }): Promise<void> {
    await this.openCreateForm();
    await this.eventNameInput.fill(input.name);
    await this.eventDateInput.fill(input.eventDate);
    if (input.unallocatedBudget !== undefined) {
      await this.unallocatedInput.fill(input.unallocatedBudget);
    }
    await this.createEventButton.click();
    await this.page.waitForURL(/#\/plan\/event\/.+/);
  }

  /**
   * Add a cost through the inline composer.
   *
   * The composer only renders while a draft is open, so the name
   * field is the reliable signal that it opened.
   */
  async addCost(input: { name: string; dueDate?: string }): Promise<void> {
    await this.addCostButton.click();
    await this.newCostNameInput.fill(input.name);
    if (input.dueDate !== undefined) {
      await this.newCostDueDateInput.fill(input.dueDate);
    }
    await this.saveCostButton.click();
    await this.newCostNameInput.waitFor({ state: 'detached' });
  }

  /**
   * Open the editor for a cost.
   *
   * The row's NAME is the click target — the row has no dedicated
   * "edit" button.
   */
  async openCostEditor(name: string): Promise<void> {
    await this.rowName(name).click();
    await this.categoryEditorDialog.waitFor({ state: 'visible' });
  }

  /**
   * Add a line item to the open cost editor.
   *
   * The composer commits on Enter or on the ✓ button; the button is
   * disabled until a label is typed, so the label must land first.
   */
  async addLineItem(label: string, amount: string): Promise<void> {
    await this.newLineItemLabelInput.fill(label);
    await this.newLineItemAmountInput.fill(amount);
    await this.addLineItemButton.click();
  }
}
