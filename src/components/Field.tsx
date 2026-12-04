/**
 * Field — single form field with label + input + error slot.
 *
 * v1 visual target: docs/ux-designs/.../mockups/v1/index.html
 *   - label: the shared `.label` class — 11px muted uppercase tracked
 *   - input:  bg-surface-2, border-border, padding 10×14,
 *             radius 10px (r-input), focus → 2px primary outline
 *   - error:  danger text (inline three-part error formatting is
 *             applied by screens, this is just the slot)
 *
 * 2026-08-14 polish: tight label rhythm (4px gap), a subtle inset
 * shadow on inputs for a "recessed" feel, and a focus ring that uses
 * the global focus contract (3px primary at 28% opacity).
 *
 * Used by every form screen. Pure presentational; validation happens
 * upstream in lib/errors.ts (AD-19).
 *
 * Number inputs: blur on wheel so the page scrolls instead of the value
 * incrementing. Wheel-over-number-input is a footgun users hit when
 * they scroll past the field without clicking out first.
 */
import { Children, cloneElement, forwardRef, isValidElement, useCallback, useId, useRef, useState } from 'react';
import type { InputHTMLAttributes, MutableRefObject, ReactElement, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';

const INPUT_BASE =
  'w-full bg-surface-2 text-ink rounded-input border border-border ' +
  'px-[14px] py-2.5 t-13 leading-tight ' +
  'transition shadow-[var(--shadow-inset)] ' +
  'focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 ' +
  'disabled:opacity-50';

/**
 * Host elements that accept a `label[for]` association.
 *
 * Per the HTML spec only `button`, `input`, `meter`, `output`,
 * `progress`, `select` and `textarea` are labelable. A `<div>` is a
 * host element but NOT labelable, so it must not receive the id.
 */
const LABELABLE_HOST_TAGS = new Set([
  'button',
  'input',
  'meter',
  'output',
  'progress',
  'select',
  'textarea',
]);

/**
 * Controls that can carry a `label[for]` association.
 *
 * `Input`, `Select`, `Textarea` and `AmountInput` all forward `id` to
 * a native `<input>` / `<select>` / `<textarea>`, so the label can
 * point at them. A raw host element (`<select>` written inline in a
 * screen) qualifies too — the id lands directly on it.
 *
 * Anything else — `CategoryGrid`, a `div`, a `Button` — is NOT
 * labelable. Wiring `htmlFor` to a non-labelable element is invalid
 * HTML and would point assistive tech at the wrong thing, so those
 * children render untouched.
 *
 * The set is built lazily inside the component body: `Input` is a
 * `forwardRef` object and the others are function components, so the
 * identity check has to happen after module evaluation.
 */
function isLabelable(type: unknown, controls: Set<unknown>): boolean {
  if (typeof type === 'string') return LABELABLE_HOST_TAGS.has(type);
  return controls.has(type);
}

export function Field({
  label,
  hint,
  error,
  hideLabel = false,
  children,
}: {
  label: string;
  hint?: string;
  error?: ReactNode;
  /**
   * Hide the label VISUALLY while keeping it in the accessibility
   * tree.
   *
   * Some surfaces already name the field in their own layout — the
   * debt slip's ruled form lines, for instance, print the field name
   * in the left column. Rendering the label again on the right would
   * say the same thing twice, but removing it entirely would break
   * the `htmlFor` association (and with it `getByLabel` in the
   * tests). So the label is clipped to 1×1px instead: still
   * announced, still associated, no longer visible.
   */
  hideLabel?: boolean;
  children: ReactNode;
}) {
  // Accessibility + testability: wire the label to its control with
  // `htmlFor`/`id` so screen readers announce the field and so
  // `getByLabel('Amount')` resolves in tests. Previously the label had
  // no `htmlFor` and the control had no `id`, which made every form
  // field reachable only by placeholder.
  //
  // React's `useId` emits ids like `:r0:`. Colons are legal in an HTML
  // id but break CSS `#id` selectors, so they're stripped.
  const generatedId = useId();
  const id = `field-${generatedId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  // The first *labelable* child is the control the label points at.
  // Siblings are decorative — e.g. the "Balance: ৳5,000" hint under a
  // `<Select>` in AddTransactionForm — and must still render, so the
  // children are mapped rather than replaced.
  const controls = new Set<unknown>([Input, Select, Textarea, AmountInput, DateInput]);
  const childArray = Children.toArray(children);
  const controlIndex = childArray.findIndex(
    c => isValidElement(c) && isLabelable(c.type, controls),
  );
  const labelable = controlIndex >= 0;

  // Respect an id the caller already set — only fill in a blank one.
  // `htmlFor` must point at whichever id actually lands on the control.
  const existingId = labelable
    ? ((childArray[controlIndex] as ReactElement).props.id as string | undefined)
    : undefined;
  const controlId = existingId ?? id;

  const rendered = childArray.map((child, i) =>
    i === controlIndex ? cloneElement(child as ReactElement, { id: controlId }) : child,
  );

  return (
    <div className="field flex flex-col gap-1.5">
      <label
        htmlFor={labelable ? controlId : undefined}
        className={[
          'label',
          hideLabel ? 'sr-only' : '',
        ].join(' ').trim()}
      >
        {label}
      </label>
      {rendered}
      {hint && !error && <div className="t-12 text-muted mt-0.5">{hint}</div>}
      {error && <div className="t-12 text-danger mt-0.5">{error}</div>}
    </div>
  );
}

/** Text input — refined .modal input shape. Forwarded ref so callers
 *  can focus / blur the underlying <input> from outside the component. */
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input(props, ref) {
    const { className, onWheel, type, ...rest } = props;
    const blurOnWheel = type === 'number' && !props.disabled;
    return (
      <input
        {...rest}
        ref={ref}
        type={type}
        onWheel={blurOnWheel ? (e => { (e.target as HTMLInputElement).blur(); onWheel?.(e); }) : onWheel}
        className={[INPUT_BASE, className || ''].join(' ')}
      />
    );
  },
);

/**
 * A date field with the app's OWN calendar button.
 *
 * Chrome draws `::-webkit-calendar-picker-indicator` as a mask, so
 * its glyph cannot be recoloured — it came out BLACK on the app's
 * charcoal fields. Hiding it and painting a white calendar over the
 * input fixed the colour, but left the calendar as a picture with
 * nothing behind it: clicking it did nothing.
 *
 * So the app draws its own calendar (the `background-image` in
 * app.css) AND puts a real button over it. The button calls
 * `showPicker()` — the supported API for opening the native picker
 * from script — and the native indicator is hidden entirely, so
 * there is only ONE calendar on screen and it is the one that works.
 *
 * The rest of the field is still the field: clicking the text puts
 * a caret in the segments and types into them, and the popup no
 * longer covers the field above it.
 */
export const DateInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function DateInput(props, ref) {
    const { className, type = 'date', onFocus, onBlur, ...rest } = props;
    const localRef = useRef<HTMLInputElement | null>(null);
    const [pickerOpen, setPickerOpen] = useState(false);

    // Keep the forwarded ref and our own in step.
    const setRef = useCallback((node: HTMLInputElement | null) => {
      localRef.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) (ref as MutableRefObject<HTMLInputElement | null>).current = node;
    }, [ref]);

    function openPicker() {
      const el = localRef.current;
      if (!el) return;
      /* `showPicker` needs a user gesture, which a click is. If the
         browser declines (older Safari), the field still focuses and
         the user can type the date in. */
      if (typeof el.showPicker === 'function') {
        try { el.showPicker(); } catch { /* the browser declined */ }
      }
    }

    return (
      /* The wrapper is a SPAN, not a div: the field is used inside
         inline rows (a goal's step, a ledger line), and a block
         element inside a paragraph or a span breaks the flow of
         whatever it is sitting in. The span is styled as a flex box
         by `.date-input`, so it still lays out as it always did. */
      <span className="date-input">
        <input
          {...rest}
          ref={setRef}
          type={type}
          onFocus={e => {
            setPickerOpen(true);
            onFocus?.(e);
          }}
          onBlur={e => {
            setPickerOpen(false);
            onBlur?.(e);
          }}
          className={[INPUT_BASE, 'date-input__field', className || ''].join(' ')}
        />
        <button
          type="button"
          className="date-input__btn"
          onMouseDown={e => e.preventDefault()}
          onClick={openPicker}
          aria-label="Open the calendar"
          tabIndex={-1}
          data-open={pickerOpen ? 'true' : undefined}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden focusable="false">
            <rect x="2.25" y="3.25" width="11.5" height="10.5" rx="1.75"
              stroke="currentColor" strokeWidth="1.3" />
            <path d="M2.25 6.5h11.5M5.25 1.75v2.5M10.75 1.75v2.5"
              stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
        </button>
      </span>
    );
  },
);

/**
 * A date field whose empty state says "by…" instead of "mm/dd/yyyy".
 *
 * A native date input with no value shows the browser's own
 * placeholder — "mm/dd/yyyy" — which is a form control announcing
 * itself, not a date anyone wrote. On a sheet, where every other
 * column prints a fact or says nothing at all, that grey
 * "mm/dd/yyyy" is noise: it reads as a filled-in field with a
 * nonsense date in it.
 *
 * So the empty state here is a quiet "by…" — the same word the
 * sheet's own date column uses, so the add row and the finished
 * rows read as one column.
 *
 * The real input is still there, underneath the label — the label is
 * the field's own placeholder, drawn in the field's own ink, and the
 * native segments take over the moment a date is chosen.
 */
export const OptionalDateInput = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & { emptyLabel?: string }
>(function OptionalDateInput({ emptyLabel = 'by…', className, value, ...rest }, ref) {
  const empty = value == null || value === '';
  return (
    <span className={['opt-date', empty ? 'is-empty' : '', className || ''].join(' ')}>
      <DateInput
        {...rest}
        ref={ref}
        type="date"
        value={value ?? ''}
        className="opt-date__field"
      />
      {empty && (
        <span className="opt-date__label" aria-hidden>
          {emptyLabel}
        </span>
      )}
    </span>
  );
});

/** Large "amount" input — used in add screens (32px font, primary color). */
export function AmountInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const { className, onWheel, type, ...rest } = props;
  const blurOnWheel = type === 'number' && !props.disabled;
  return (
    <input
      {...rest}
      type={type}
      onWheel={blurOnWheel ? (e => { (e.target as HTMLInputElement).blur(); onWheel?.(e); }) : onWheel}
      className={[
        INPUT_BASE,
        'rounded-btn t-30 font-bold tabular text-primary py-3.5',
        'shadow-[var(--shadow-inset)]',
        className || '',
      ].join(' ')}
    />
  );
}

/** Select — same shell as Input, with a custom chevron caret. */
export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  const { className, ...rest } = props;
  return (
    <div className="relative">
      <select
        {...rest}
        className={[
          INPUT_BASE,
          'appearance-none pr-9 cursor-pointer',
          className || '',
        ].join(' ')}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted t-12"
      >
        {'\u25BE'}
      </span>
    </div>
  );
}

/** Textarea — same shell as Input. */
export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const { className, ...rest } = props;
  return (
    <textarea
      {...rest}
      className={[
        INPUT_BASE,
        'min-h-[88px] py-3 leading-relaxed resize-y',
        className || '',
      ].join(' ')}
    />
  );
}