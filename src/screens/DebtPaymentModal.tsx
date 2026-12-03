/**
 * DebtPaymentModal — quick payment entry for any active debt (V1.1 + B1).
 *
 * Used by both flat-kind and loan-kind debts via the Pay / Receive chip
 * on the Debts list card. Pre-fills the amount with the standard EMI from
 * `loanEMI` when the debt carries a `termMonths` value; otherwise leaves
 * it empty for the user to type whatever they paid. Saves a single
 * expense (i_owe) or income (owed_to_me) transaction tagged with
 * `linkedDebtId`, then fires a toast.
 *
 * For loan-kind debts the toast shows the actual interest/principal split
 * computed by `loanPaymentSplit`. For flat-kind debts the split is
 * irrelevant, so the toast simply says "Payment recorded".
 *
 * The split is computed here at submit time and *derived* (not stored) —
 * the underlying ledger entry is just one transaction for the gross
 * amount. `outstandingFor()` walks the same transaction history on every
 * read, so the card's "Outstanding" figure stays in sync.
 *
 * Replaces the older LoanPaymentModal which was loan-only. The
 * no-account guard is preserved verbatim from that version so the UX is
 * identical when the user has zero accounts.
 */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useStore } from '../domain/store';
import * as transactions from '../domain/transactions';
import { loanEMI, loanPayoffAmount, loanPaymentSplitAt } from '../domain/math';
import { fmtBDT } from '../lib/format';
import { Button } from '../components/Button';
import { Field, Input, Select, DateInput } from '../components/Field';
import { isPositiveMoney, POSITIVE_MONEY_ERROR } from '../lib/validation';
import type { Debt, TxType } from '../domain/types';

interface Props {
  debt: Debt;
  /** Outstanding at the moment the modal opens — used to compute the
   *  "this payment didn't cover this month's interest" warning when
   *  the user pays less than one month of interest (loan-kind only). */
  outstandingAtOpen: number;
  onClose: () => void;
}

const todayISO = () => new Date().toISOString().slice(0, 10);

export function DebtPaymentModal({ debt, outstandingAtOpen, onClose }: Props) {
  const state = useStore(s => s.state);
  const update = useStore(s => s.update);
  const showToast = useStore(s => s.showToast);
  const showBanner = useStore(s => s.showBanner);

  // Loan-kind gate: drives the EMI pre-fill, the rate subtitle, and the
  // interest/principal preview block at the bottom of the modal. Flat
  // debts get a plain amount field with no math chrome.
  const isLoan = debt.kind === 'loan';
  const txType: TxType = debt.direction === 'i_owe' ? 'expense' : 'income';
  const rate = Number(debt.interestRate) || 0;

  // The amount the box opens on.
  //
  // The standard EMI is computed from the ORIGINAL principal over the
  // whole term, so it stays a full amortisation slice for the loan's
  // entire life. Near the end that is wrong: the debt may be only a
  // few thousand taka from closing, and a full EMI would overpay it.
  // The last payment of a loan is always SMALLER than the EMI —
  // it is the remaining principal plus one month's interest — so when
  // the payoff figure comes to less than the EMI, the payoff is what
  // the box should open on.
  //
  // For flat-kind debts the field stays empty: there is no schedule,
  // so the user types what they actually paid.
  const emi = isLoan && debt.termMonths && debt.termMonths > 0
    ? Math.round(loanEMI(Number(debt.total) || 0, rate, debt.termMonths))
    : 0;
  const payoff = isLoan && outstandingAtOpen > 0
    ? loanPayoffAmount(outstandingAtOpen, rate)
    : 0;
  // The payoff wins when it is the SMALLER number — that is the
  // situation where a full EMI would overshoot what is owed.
  const prefill = emi > 0 ? Math.min(emi, payoff) : 0;
  const [amount, setAmount] = useState(prefill > 0 ? String(prefill) : '');
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');

  // Default account: most recent transaction linked to this debt;
  // fall back to the user's first account.
  const lastAccountId = state.transactions
    .filter(t => t.linkedDebtId === debt.id)
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date))[0]?.accountId;
  const defaultAccountId =
    lastAccountId && state.accounts.some(a => a.id === lastAccountId)
      ? lastAccountId
      : state.accounts[0]?.id ?? '';
  const [accountId, setAccountId] = useState(defaultAccountId);

  // Live split preview — lets the user see the split before saving.
  // Loan-kind only; for flat-kind the preview stays zeroed.
  //
  // The split is replayed with the payment inserted at ITS OWN DATE,
  // so a backdated payment is measured against the balance that really
  // was outstanding on that day. The principal is capped at the
  // balance remaining at that point in the replay, so it can never
  // exceed what the debt holds — and the surplus is whatever the
  // payment carried beyond that.
  const amt = Number(amount) || 0;
  const preview = isLoan && amt > 0
    ? loanPaymentSplitAt(debt, state.transactions, { amount: amt, date })
    : { interest: 0, principal: 0, paid: 0, surplus: 0, clearsDebt: false, outstandingAfter: 0 };
  const underpayment = isLoan && preview.interest > 0 && preview.principal === 0 && amt > 0;

  // Escape-to-close + focus the amount field on open.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (state.accounts.length === 0) {
    // Modal is unusable without an account to debit/credit. Render a
    // minimal notice so the user isn't left staring at a dead form.
    return createPortal(
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
      >
        <button
          type="button"
          aria-label="Close dialog"
          onClick={onClose}
          className="absolute inset-0 cursor-default"
          style={{
            background: 'var(--overlay)',
            backdropFilter: 'blur(8px)',
          }}
        />
        <div
          className="relative rounded-card w-[440px] max-w-full shadow-modal"
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            boxShadow: 'var(--shadow-modal), var(--card-inset)',
            padding: '28px',
          }}
        >
          <h3 className="heading h3-modal m-0 mb-3">Add an account first</h3>
          <p className="t-13 text-muted leading-relaxed mb-5">
            Payments need an account to debit or credit. Add an account in Settings → Accounts, then come back to record this payment.
          </p>
          <div className="flex gap-2 justify-end">
            <Button variant="primary" onClick={onClose}>Got it</Button>
          </div>
        </div>
      </div>,
      document.body,
    );
  }

  const amountInvalid = !isPositiveMoney(amount);
  const canSave = !amountInvalid && accountId !== '';

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (amountInvalid) {
      showBanner({ kind: 'error', what: 'Amount must be greater than zero', why: POSITIVE_MONEY_ERROR, fix: 'Enter a positive number.' });
      return;
    }
    if (!accountId) {
      showBanner({ kind: 'error', what: 'Pick an account', why: 'A payment has to land somewhere.', fix: 'Choose the account this payment came from / went to.' });
      return;
    }
    try {
      const beforeOutstanding = outstandingAtOpen;
      // The split is computed the SAME way the preview computed it —
      // replaying the ledger with this payment at its own date — so
      // the toast can never disagree with the numbers the user
      // approved a moment earlier.
      const split = isLoan
        ? loanPaymentSplitAt(debt, state.transactions, { amount: Number(amount), date })
        : { interest: 0, principal: 0, paid: 0, surplus: 0, clearsDebt: false, outstandingAfter: 0 };
      update(s => transactions.add(s, {
        type: txType,
        amount: Number(amount),
        date,
        accountId,
        linkedDebtId: debt.id,
        note: note.trim() || undefined,
      }));
      const verb = txType === 'expense' ? 'paid' : 'received';
      // Toast wording — loan-kind gets the interest/principal split
      // (the whole point of paying toward a loan is seeing where the
      // money goes). Flat-kind just confirms the amount was recorded.
      const toastWhat = isLoan
        ? `Payment ${verb} — ${fmtBDT(split.interest)} interest, ${fmtBDT(split.principal)} principal`
        : `Payment ${verb} — ${fmtBDT(Number(amount))}`;
      const toastWhy = isLoan
        ? (split.clearsDebt
            ? 'The debt is cleared.'
            : `Outstanding reduced from ${fmtBDT(beforeOutstanding)} to ${fmtBDT(split.outstandingAfter)}.`)
          + (split.surplus > 0
            ? ` ${fmtBDT(split.surplus)} was more than the debt needed.`
            : '')
          + (underpayment ? ' — underpayment: this didn\'t cover the month\'s interest.' : '')
        : undefined;
      showToast({
        kind: 'success',
        what: toastWhat,
        why: toastWhy,
      });
      onClose();
    } catch (err) {
      showBanner({
        kind: 'error',
        what: 'Could not record payment',
        why: (err as Error).message,
        fix: 'Try again.',
      });
    }
  }

  // Title flips with direction: a payment toward an i_owe debt reduces
  // what you owe; a receipt against an owed_to_me debt records money
  // coming back to you.
  const modalTitle = debt.direction === 'i_owe'
    ? `Pay toward "${debt.name}"`
    : `Receive toward "${debt.name}"`;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="debt-pay-title"
    >
      <button
        type="button"
        aria-label="Close dialog"
        onClick={onClose}
        className="absolute inset-0 cursor-default"
        style={{
          background: 'var(--overlay)',
          backdropFilter: 'blur(8px)',
          animation: 'backdrop-fade-in 180ms ease-out both',
        }}
      />
      <form
        onSubmit={onSubmit}
        className="relative rounded-card w-[440px] max-w-full shadow-modal"
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          boxShadow: 'var(--shadow-modal), var(--card-inset)',
          padding: '28px',
          animation: 'modal-pop-in 180ms ease-out both',
        }}
      >
        <h3 id="debt-pay-title" className="heading h3-modal m-0 mb-1.5">
          {modalTitle}
        </h3>
        <div className="t-12 text-muted leading-relaxed mb-5">
          Outstanding: <span className="tabular font-semibold text-ink">{fmtBDT(outstandingAtOpen)}</span>
          {/* Rate subtitle — loan-kind only. Flat-kind debts don't carry
              a rate so the subtitle would just be noise. */}
          {isLoan && (
            <>
              {' · '}Rate: <span className="tabular font-semibold text-ink">{rate}%</span>
            </>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <Field
            label="Amount"
            error={amountInvalid ? POSITIVE_MONEY_ERROR : undefined}
            hint={
              // When the payoff figure is what the box opens on, say so
              // and give the amount in plain words — the user can see
              // the number they are about to type is the one that
              // clears the balance.
              isLoan && prefill > 0 && prefill === payoff && payoff < emi
                ? `Payoff — ${fmtBDT(payoff)} clears the debt.`
                : undefined
            }
          >
            <Input
              type="number"
              inputMode="decimal"
              value={amount}
              onChange={e => setAmount(e.target.value)}
              autoFocus
              aria-invalid={amountInvalid || undefined}
              className={amountInvalid ? 'border-danger focus:border-danger focus:ring-danger/30' : ''}
            />
          </Field>
          <Field label="Date">
            <DateInput
              type="date"
              value={date}
              onChange={e => setDate(e.target.value)}
            />
          </Field>
          <Field label={txType === 'expense' ? 'Paid from' : 'Received into'}>
            <Select value={accountId} onChange={e => setAccountId(e.target.value)}>
              {state.accounts.map(a => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Note (optional)">
            <Input
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder={isLoan ? 'e.g. September EMI' : 'e.g. Partial payment'}
            />
          </Field>

          {/* Live split preview — loan-kind only. The whole point of the
              preview is to show where the money goes; flat-kind has no
              split so we hide this block entirely.

              The three figures must add up to what the user typed. When
              the payment carries more than the debt needs, the surplus
              is shown as its own line — otherwise the split silently
              appears to lose money, and a user who cannot account for
              the gap stops trusting the number. */}
          {isLoan && amt > 0 && (
            <div
              className="rounded-btn px-3.5 py-3 t-12 leading-relaxed"
              style={{
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
              }}
            >
              <div className="text-muted mb-1">This payment will be split as:</div>
              <div className="tabular text-ink font-semibold">
                <span className="text-danger">{fmtBDT(preview.interest)}</span> interest
                {' · '}
                <span className="text-primary">{fmtBDT(preview.principal)}</span> principal
                {preview.surplus > 0 && (
                  <>
                    {' · '}
                    <span className="text-muted">{fmtBDT(preview.surplus)}</span> surplus
                  </>
                )}
              </div>
              {preview.surplus > 0 && (
                <div className="mt-2 leading-relaxed">
                  {preview.clearsDebt
                    ? `This clears the debt — ${fmtBDT(preview.surplus)} more than the ${fmtBDT(preview.principal)} still owed.`
                    : `${fmtBDT(preview.surplus)} is more than this payment needs.`}
                </div>
              )}
              {preview.clearsDebt && preview.surplus === 0 && (
                <div className="mt-2 leading-relaxed">
                  This clears the debt.
                </div>
              )}
              {!preview.clearsDebt && preview.outstandingAfter > 0 && (
                <div className="mt-2 leading-relaxed">
                  {fmtBDT(preview.outstandingAfter)} still owed after this.
                </div>
              )}
              {underpayment && (
                <div
                  className="mt-2 t-12 leading-relaxed rounded-pill px-2 py-1 inline-block"
                  style={{
                    background: 'var(--warn-soft, rgba(234, 179, 8, 0.16))',
                    color: 'var(--warn)',
                  }}
                >
                  Underpayment — this didn't cover the month's interest.
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex gap-2.5 justify-end mt-6">
          <Button variant="outlined-ghost" type="button" onClick={onClose}>Cancel</Button>
          <Button variant="outlined-primary" type="submit" disabled={!canSave}>
            Record payment
          </Button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
