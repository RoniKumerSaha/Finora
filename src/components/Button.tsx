/**
 * Button — shared button styles.
 *
 * v1 visual target: docs/ux-designs/.../mockups/v1/index.html — pillowy
 * 12px radius buttons, padding 12px 18px, 14px font, weight 700.
 *
 * 2026-08-14 polish: refined sizes (sm / md), a subtle pressed-state
 * translate for tactile feel, and a focus ring that matches the global
 * focus contract.
 *
 * 2026-08-18 polish: a `success` prop fires a one-shot CTA confirm
 * — sage ring pulse + ✓ glyph — for the moment right after a form
 * save. Pair with a 600ms delay before navigation so the pulse lands
 * before the screen unmounts.
 *
 * 2026-09-01 polish: introduced an outlined family (outlined-primary /
 * outlined-danger / outlined-ghost), matching the SaveResetBar toolbar
 * shape used by the Investment Planner and Loan Calculator detail
 * screens.
 *
 * 2026-12-03: EVERY button is now outlined. The user picked the goal
 * sheet's outlined "Mark done" as the app-wide reference — a
 * transparent plate with a coloured border and coloured text — and
 * asked for every button in the app to read like that. The `outlined-*`
 * variants are kept in the type so call sites don't change, but they
 * now render exactly like the rest.
 *
 * WHY. The app's surfaces are DOCUMENTS: sheets, slips, tickets,
 * blueprints, ledgers. A solid-filled button sat ON the paper as a
 * different kind of object — a sticker on a page. An outlined button
 * is a MARK ON THE PAGE: the same ink, the same plane, a bounded
 * region of it. And the weight of a command now comes from its
 * COLOUR rather than from whether it happens to be filled, so a
 * primary action and a danger action read as different ink rather
 * than as different objects.
 *
 * Variants (all outlined now):
 *   - primary:          primary border + primary text
 *   - secondary:        border + muted text
 *   - danger:           danger border + danger text
 *   - ghost:            quiet primary border + primary text
 *   - outlined-primary: same as primary (kept for call sites)
 *   - outlined-danger:  same as danger  (kept for call sites)
 *   - outlined-ghost:   same as secondary (kept for call sites)
 *   - paper:            the PAPER's own ink — for buttons that sit on
 *                       a sheet or a certificate
 *   - paper-primary:    primary, but aware it is on the paper
 *   - icon:             36×36 square with surface bg + border (IconButton)
 */
import { forwardRef, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { Check } from './icons/Icons';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?:
    | 'primary'
    | 'secondary'
    | 'danger'
    | 'ghost'
    | 'outlined-primary'
    | 'outlined-danger'
    | 'outlined-ghost'
    | 'paper'
    | 'paper-primary';
  size?: 'sm' | 'md';
  /**
   * Fires the one-shot sage pulse + ✓ glyph. Used for the moment
   * right after a form save. Pulses for 1.5s; the caller should pair
   * with a brief navigate-delay so users see it.
   */
  success?: boolean;
  /**
   * When `success` is true, the label to swap in (defaults to keeping
   * the original label + prefixing ✓). Override when the action doesn't
   * read naturally with a prefix glyph.
   */
  successLabel?: string;
  children: ReactNode;
}

/**
 * The tone of each variant — the colour of the label, the colour of
 * the border, the soft tint the plate fills with on hover, and the
 * colour of the focus ring.
 *
 * `outlined-*` variants deliberately point at the same tone as their
 * plain cousins: they are kept in the type so call sites don't
 * churn, but they now render exactly like the rest.
 */
const TONES: Record<string, { color: string; border: string; hover: string; ring: string }> = {
  primary:           { color: 'var(--primary)', border: 'var(--primary)', hover: 'var(--primary-soft)', ring: 'var(--primary)' },
  'outlined-primary': { color: 'var(--primary)', border: 'var(--primary)', hover: 'var(--primary-soft)', ring: 'var(--primary)' },
  danger:            { color: 'var(--danger)',  border: 'var(--danger)',  hover: 'var(--danger-soft)',  ring: 'var(--danger)' },
  'outlined-danger': { color: 'var(--danger)',  border: 'var(--danger)',  hover: 'var(--danger-soft)',  ring: 'var(--danger)' },
  secondary:         { color: 'var(--muted)',    border: 'var(--border)',   hover: 'var(--surface-2)',    ring: 'var(--primary)' },
  'outlined-ghost':  { color: 'var(--muted)',    border: 'var(--border)',   hover: 'var(--surface-2)',    ring: 'var(--primary)' },
  // Ghost is the quiet one: a hairline in the muted tone rather than
  // a coloured one, so it reads as a footnote rather than a
  // command — but it still has a rule, because a rule is what makes
  // it read as a control at all.
  ghost:             { color: 'var(--muted)',    border: 'var(--border-2)', hover: 'var(--surface-2)',    ring: 'var(--primary)' },
  /* ON A DOCUMENT.

     The app's quiet button is `--muted` on a `--border` hairline, and
     `--border` is nearly the same value as a sheet's or a
     certificate's own field — so on the paper the button was a
     ghost: a rule you could barely see, around words you could
     barely read.

     These two read the PAPER's ink instead. `--doc-muted`,
     `--doc-line` and `--doc-hover` are set by the paper itself
     (the sheet sets its own, the certificate sets its own), so a
     button on the paper is drawn the way the paper draws
     everything else — quiet, but visible.

     They fall back to the app's own tones, so a `paper` button
     placed off the paper still looks like a button. */
  paper:             { color: 'var(--doc-muted, var(--muted))', border: 'var(--doc-line, var(--border))',   hover: 'var(--doc-hover, var(--surface-2))', ring: 'var(--primary)' },
  'paper-primary':   { color: 'var(--primary)', border: 'var(--primary)', hover: 'var(--primary-soft)',        ring: 'var(--primary)' },
};

/**
 * Button — ref is forwarded so parents can imperatively focus the
 * underlying <button> (e.g. ConfirmDialog autofocusing Cancel).
 * 2026-08-31 component-consistency: confirmed.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'secondary',
    size = 'md',
    children,
    className,
    success,
    successLabel,
    ...rest
  },
  ref,
) {
  const base =
    'relative overflow-visible inline-flex items-center justify-center gap-2 rounded-btn font-bold tracking-tight ' +
    'transition disabled:opacity-50 disabled:cursor-not-allowed ' +
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-0 ' +
    'active:translate-y-px';
  const sizeCls = size === 'sm'
    ? 'px-3 py-1.5 t-13'
    : 'px-[18px] py-2.5 t-13';

  // EVERY variant is an outlined plate: transparent fill, a coloured
  // border, and coloured text. The colour is set inline from CSS vars
  // (see TONES below) so the border and the label can never drift
  // apart, and the hover fill is the matching soft tint.
  const tone = TONES[variant] ?? TONES.secondary;

  const variantClass =
    'bg-transparent border font-semibold transition-colors ' +
    'hover:bg-[var(--btn-hover-bg)] focus-visible:ring-[var(--btn-ring)]';

  // Explicit color/border from CSS vars, plus a --btn-hover-bg custom
  // property so the hover fill is a soft tint of the border colour
  // (the same recipe the rest of the app uses for "primary-soft" /
  // "danger-soft" surfaces). Reads cleanly against any background and
  // gives a clear hover cue without the plate ever feeling filled.
  const outlinedStyle: CSSProperties = {
    color: tone.color,
    borderColor: tone.border,
    '--btn-hover-bg': tone.hover,
    '--btn-ring': tone.ring,
  } as CSSProperties;

  // Compose the className. Every variant carries the same inline
  // style — colour, border colour, hover fill and focus ring — so
  // a button's tone can never drift from its own label.
  const composed: string[] = [base, sizeCls, variantClass, className || ''];

  return (
    <button
      ref={ref}
      type="button"
      {...rest}
      style={outlinedStyle}
      className={composed.join(' ')}
    >
      {success && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-btn"
          style={{
            animation: 'cta-pulse 1.5s ease-out forwards',
            boxShadow: '0 0 0 2px color-mix(in srgb, var(--success) 60%, transparent)',
          }}
        />
      )}
      {success ? (
        <>
          <span aria-hidden className="text-success inline-flex"><Check className="w-4 h-4" /></span>
          <span>{successLabel ?? children}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
});

/**
 * Icon-only button — 36×36 square, outlined.
 *
 * Same plate as the text buttons: a transparent field with a hairline
 * rule. The rule is what makes it read as a control — a filled square
 * reads as a swatch, and a row of them reads as a palette.
 */
export const IconButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>(
  function IconButton({ children, className, ...rest }, ref) {
    return (
      <button
        ref={ref}
        type="button"
        {...rest}
        className={[
          'w-9 h-9 rounded-btn bg-transparent text-muted border border-border grid place-items-center',
          'hover:bg-surface-2 hover:text-ink transition focus-visible:outline-none',
          'focus-visible:ring-2 focus-visible:ring-primary/40',
          className || '',
        ].join(' ')}
      >
        {children}
      </button>
    );
  },
);