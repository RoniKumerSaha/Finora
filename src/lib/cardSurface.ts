/**
 * Card surface styles — the shared tone helpers used by list-card
 * surfaces across the app. As of 2026-08-31 the "warm gradient + bg
 * tint" wash is applied to two surfaces: the Accounts list card and
 * every Investment card (real list, planned list, planner detail
 * hero). Everything else (Debts, Loan plans, etc.) keeps only the
 * 3px left accent bar + tone-themed pills/figures.
 *
 * The wash is theme-aware: it uses `var(--bg)` as the mix target so
 * the same percentage renders darker in dark mode (mixes with deep
 * teal) and lighter in light mode (mixes with paper white). Together
 * with the `leftBarClass` colour, every washed card shares the same
 * visual signature.
 */

import type { CSSProperties } from 'react';
import type { DebtDirection, DebtKind, InvestmentType } from '../domain/types';

export type CardTone = 'primary' | 'danger' | 'accent' | 'warn' | 'success' | 'info' | 'muted' | 'cyan';

const TONE_VAR: Record<CardTone, string> = {
  primary: 'var(--primary)',
  danger:  'var(--danger)',
  accent:  'var(--accent)',
  warn:    'var(--warn)',
  success: 'var(--success)',
  info:    'var(--info)',
  muted:   'var(--muted)',
  cyan:    'var(--cyan)',
};

const BAR_CLASS: Record<CardTone, string> = {
  primary: 'bg-primary',
  danger:  'bg-danger',
  accent:  'bg-accent',
  warn:    'bg-warn',
  success: 'bg-success',
  info:    'bg-info',
  muted:   'bg-muted',
  cyan:    'bg-cyan',
};

/**
 * The WASH colour for each tone — a luminance-matched version of the
 * identity colour, used only for the card's background gradient.
 *
 * WHY THIS EXISTS. The card wash was `color-mix(in srgb, var(--tone) 7%,
 * #1E2A24)`, so the gradient's *level* was decided by how bright the
 * tone token happens to be. Measured against the wash's own top stop:
 *
 *     primary (DPS)     L 0.3195   ← the brightest card in the app
 *     accent  (FDR)     L 0.2420
 *     danger  (loan)    L 0.2208
 *     info    (savings) L 0.1534   ← the darkest
 *
 * The green DPS card therefore sat 32% lighter than the loan card and
 * 26% lighter than the FDR card, purely because `#3FB592` is a bright
 * green and `#2F75BC` is a deep blue — the cards were not the same
 * KIND of card, so they should not be the same LEVEL of card.
 *
 * The wash colours below are the identity hues carried at a MATCHED
 * relative luminance (0.139–0.141 measured), so a green DPS card and a
 * blue savings card have the same depth and differ only in HUE. The
 * wash's own top stop then lands at L 0.126–0.128 for every tone —
 * the same level of card across the family.
 *
 * The identity colours themselves are untouched: the seal, the amount
 * and the pip still wear the full-saturation token, so the card's
 * colour identity is exactly as strong as before.
 */
const WASH_COLOR: Record<CardTone, string> = {
  primary: 'rgb(41, 117, 94)',
  danger:  'rgb(161, 81, 71)',
  accent:  'rgb(136, 97, 41)',
  warn:    'rgb(133, 99, 32)',
  success: 'rgb(52, 117, 77)',
  info:    'rgb(43, 107, 172)',
  muted:   'rgb(96, 107, 101)',
  cyan:    'rgb(16, 118, 104)',
};

/**
 * Returns the warm-gradient wash + bg tint for a card surface. Used by
 * the Accounts list card and every Investment card (real list,
 * planned list, planner detail hero) — the two surfaces that benefit
 * from a "this card is part of a story" wash without flattening the
 * visual hierarchy. Other card surfaces (Debts, Loan plans, etc.)
 * intentionally leave the wash off so they read as quieter rows.
 *
 *   - an 8%-opaque page-background tint (so the card sits a touch
 *     deeper than the page — gives the wash somewhere to anchor)
 *   - a top-down linear gradient using the tone colour at 32% at
 *     the top edge, 24% by 35%, fading to transparent by 80%. The
 *     gradient stops blend against `transparent` (not `var(--bg)`)
 *     so the tone colour lands at full saturation against the dark
 *     surface — the card carries a clear "this is part of a story"
 *     tint in both light and dark modes.
 *
 * Use as `style={cardSurfaceStyle(tone)}` on any `.card` element.
 */
export function cardSurfaceStyle(tone: CardTone): CSSProperties {
  const toneVar = TONE_VAR[tone];
  return {
    // Same wash math as the original account-card treatment: a
    // 14%-bg page tint anchors the card, and a top-down gradient
    // blends the tone colour against `var(--bg)` so it darkens in
    // dark mode and tints deeper in light mode. Strength comes from
    // the tone tokens themselves, not from the gradient percentages.
    backgroundColor: 'color-mix(in srgb, var(--bg) 14%, transparent)',
    backgroundImage: `linear-gradient(to bottom, color-mix(in srgb, ${toneVar} 10%, var(--bg)) 0%, color-mix(in srgb, ${toneVar} 8%, transparent) 35%, transparent 80%)`,
  };
}

/**
 * Tailwind class for the 3px left accent bar. Apply on a sibling
 * `<span>` positioned absolutely inside the card.
 */
export function leftBarClass(tone: CardTone): string {
  return BAR_CLASS[tone];
}

/**
 * The CSS custom properties a certificate surface needs: `--tone`
 * for the identity colour (the seal, the figures, the pip) and
 * `--wash` for the luminance-matched colour the background gradient
 * mixes in.
 *
 * Set them together so the two can never drift apart:
 *
 *   style={certificateSurfaceStyle(tone)}
 *
 * The gradient uses `--wash`, never `--tone`. Mixing the raw token
 * into the wash made the gradient's LEVEL depend on how bright that
 * particular token happened to be — the green DPS card came out 32%
 * lighter than the loan card for no reason the reader could see.
 */
export function certificateSurfaceStyle(tone: CardTone): CSSProperties {
  return {
    ['--tone' as string]: TONE_VAR[tone],
    ['--wash' as string]: WASH_COLOR[tone],
  };
}

/**
 * Per-domain tone mapping. The whole app (debt, investment, loan,
 * etc.) routes its existing discriminators through one of these so
 * every card carries the same color identity end-to-end (wash + bar
 * + bold figures + pills). Per-category: all DPS share one tone, all
 * FDR share another, and so on.
 *
 *   Debt direction:
 *     i_owe       → danger    (you owe — red, regardless of kind)
 *     owed_to_me  → primary   (you are owed — green)
 *   Investment type:
 *     dps         → primary   (green)
 *     fdr         → accent    (gold)
 *     savings     → info      (cool blue)
 *   Loan plan (Loan Calculator):
 *     any         → danger    (cost / interest)
 *
 * Debt `kind` is ignored for tone: a loan you took out still reads
 * red ("you owe"), and money owed to you still reads green
 * ("you'd receive it back"). The Loan pill on the card surface
 * still distinguishes the loan-kind sub-type.
 */
export function debtTone(direction: DebtDirection, _kind: DebtKind | undefined): CardTone {
  return direction === 'i_owe' ? 'danger' : 'primary';
}

export function investmentTone(type: InvestmentType): CardTone {
  switch (type) {
    case 'dps':     return 'primary';
    case 'fdr':     return 'accent';
    case 'savings': return 'info';
    default:        return 'muted';
  }
}

export function loanPlanTone(): CardTone {
  return 'danger';
}

/**
 * Tailwind class helpers for tone-themed sub-elements inside a card.
 * Use these so the wash + bar + bold figure + pill all share one color
 * family.
 */
const TONE_SOFT_BG: Record<CardTone, string> = {
  primary: 'bg-primary-soft text-primary',
  danger:  'bg-danger-soft text-danger',
  accent:  'bg-accent-soft text-accent',
  warn:    'bg-warn-soft text-warn',
  success: 'bg-success-soft text-success',
  info:    'bg-info-soft text-info',
  muted:   'bg-surface-2 text-muted',
  cyan:    'bg-cyan-soft text-cyan',
};

const TONE_TEXT: Record<CardTone, string> = {
  primary: 'text-primary',
  danger:  'text-danger',
  accent:  'text-accent',
  warn:    'text-warn',
  success: 'text-success',
  info:    'text-info',
  muted:   'text-muted',
  cyan:    'text-cyan',
};

const TONE_FILL: Record<CardTone, string> = {
  primary: 'bg-primary',
  danger:  'bg-danger',
  accent:  'bg-accent',
  warn:    'bg-warn',
  success: 'bg-success',
  info:    'bg-info',
  muted:   'bg-muted',
  cyan:    'bg-cyan',
};

/** `bg-*-soft text-*` classes — for icon tiles and pill backgrounds. */
export function toneTileClass(tone: CardTone): string {
  return TONE_SOFT_BG[tone];
}

/** `text-*` class — for the bold figure, the title colour, etc. */
export function toneTextClass(tone: CardTone): string {
  return TONE_TEXT[tone];
}

/** `bg-*` class — for solid-fill chips / progress bars. */
export function toneFillClass(tone: CardTone): string {
  return TONE_FILL[tone];
}
