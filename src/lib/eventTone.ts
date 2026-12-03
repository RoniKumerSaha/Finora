/**
 * eventTone.ts — the OCCASION TONE of an event plan.
 *
 * 2026-12-03. An event plan is a document about a KIND of occasion —
 * a wedding, a trip, a birthday, a festival, a project. Each of
 * those five has its own colour in this app, and the colour is the
 * one thing that says at a glance which kind of event you are
 * looking at.
 *
 *   WEDDING   (rose)   — the wedding
 *   TRIP      (sky)    — the trip
 *   RELIGIOUS (violet) — Eid, puja, the holy days
 *   PARTY     (amber)  — the birthday, the party
 *   GENERAL   (jade)   — everything else
 *
 * The card's paper stays NEUTRAL. A wash of the occasion's colour on
 * every card turned the grid into a sweetbox and cost the money
 * figures their contrast — at 13% the muted labels dropped to 4.0:1.
 * So the tone enters the card as INK, not as a fill: the stamp in the
 * corner carries it, the accent figures carry it, the hover edge
 * carries it, and the paper itself carries nothing.
 *
 * WHERE THE TONE COMES FROM. From the event's NAME. The create form
 * used to open an emoji picker beside the name field, and it was a
 * second, louder way of saying the same thing the name already says
 * — "this is a wedding" — in a form the user had to open a panel to
 * answer. Worse, it defaulted to a beach: every event the user never
 * gave an icon to was stamped JOURNEY and coloured sky, whether it
 * was a tax filing or a project review.
 *
 * So the picker is gone, and the NAME decides. An event called
 * "Cox's Bazar trip" is TRIP; "Rahim & Ayesha wedding" is WEDDING;
 * "Durga Puja" is RELIGIOUS; "Toma birthday party" is PARTY; and
 * anything the name says nothing about — "Tax return" — is the
 * plain GENERAL.
 *
 * Older plans still carry an emoji, and it is still consulted — but
 * only when the name says nothing at all.
 *
 * The derivation is pure and deterministic: the same event always
 * gets the same tone, and it never needs storing, migrating or
 * syncing.
 *
 * The tone colours live in `theme.css` as `--tone-<name>` so both
 * themes (and any future light mode) can retune them in one place.
 */
import type { CSSProperties } from 'react';

/**
 * The tone keys an event can carry. One per KIND of occasion — the
 * same five the app's preset kits name, so a card's stamp and the
 * kit that fills it are the same colour.
 */
export type EventTone = 'rose' | 'sky' | 'amber' | 'violet' | 'jade';

/**
 * The CSS custom property that holds each tone's colour. Injected
 * inline as `--tone` on the card, then read by the CSS through
 * `color-mix(in srgb, var(--tone) N%, …)`.
 */
const TONE_VAR: Record<EventTone, string> = {
  rose:   'var(--tone-rose)',
  sky:    'var(--tone-sky)',
  amber:  'var(--tone-amber)',
  violet: 'var(--tone-violet)',
  jade:   'var(--tone-jade)',
};

/**
 * Emoji → tone. The glyph is the user's own signal about the event,
 * so it is the primary key.
 *
 *   rose   — weddings, rings, hearts, flowers: the union
 *   sky   — travel, sea, sky, journeys
 *   amber — birthdays, parties, cake, celebration
 *   violet— religious, puja, lamps, night
 *   jade  — money, growth, the default: an ordinary occasion
 */
const EMOJI_TONE: Record<string, EventTone> = {
  // ── rose — the union ──
  '💍': 'rose', '💒': 'rose', '💐': 'rose', '🌹': 'rose', '🌸': 'rose',
  '💗': 'rose', '💘': 'rose', '🩷': 'rose', '🎀': 'rose', '👰': 'rose',
  '🤵': 'rose', '💑': 'rose', '💞': 'rose', '🌷': 'rose', '🕊️': 'rose',
  // ── sky — the journey ──
  '🏖️': 'sky', '✈️': 'sky', '🛳️': 'sky', '🚢': 'sky', '🏝️': 'sky',
  '🌊': 'sky', '🏔️': 'sky', '🗼': 'sky', '🚄': 'sky', '🚌': 'sky',
  '🚂': 'sky', '🚗': 'sky', '🛵': 'sky', '🎒': 'sky', '🧳': 'sky',
  '🌅': 'sky', '🏄': 'sky', '🎿': 'sky', '⛵': 'sky', '🏄‍♂️': 'sky',
  // ── amber — the festival ──
  '🎂': 'amber', '🎉': 'amber', '🎊': 'amber', '🥳': 'amber', '🎈': 'amber',
  '🎁': 'amber', '🍰': 'amber', '🧁': 'amber', '🎆': 'amber', '🎇': 'amber',
  '🥂': 'amber', '🍾': 'amber', '🎵': 'amber', '🎶': 'amber', '🎤': 'amber',
  '🎧': 'amber', '📸': 'amber', '📷': 'amber', '🪅': 'amber', '🎺': 'amber',
  '🕺': 'amber', '💃': 'amber', '🪩': 'amber', '🍻': 'amber',
  '🎭': 'amber', '🎪': 'amber', '🥇': 'amber', '🎗️': 'amber',
  // ── violet — the sacred, the season ──
  '🕌': 'violet', '🪔': 'violet', '✨': 'violet', '🌙': 'violet', '🌕': 'violet',
  '🔮': 'violet', '🧿': 'violet', '💫': 'violet', '⭐': 'violet', '🌟': 'violet',
  '⚡': 'violet', '🔥': 'violet', '🌌': 'violet', '🦋': 'violet',
  // ── jade — the plain occasion, money, growth ──
  '💰': 'jade', '💵': 'jade', '💸': 'jade', '💳': 'jade', '🪙': 'jade',
  '📈': 'jade', '📊': 'jade', '🎯': 'jade', '📌': 'jade',
  '🏢': 'jade', '🏠': 'jade', '🏛️': 'jade', '🗓️': 'jade', '📅': 'jade',
  '📋': 'jade', '🧾': 'jade', '📦': 'jade', '🛠️': 'jade', '⚙️': 'jade',
};

/**
 * Name keywords → tone. Used when the emoji is missing, or when it
 * is one we have no opinion about (the fallback '＋', a custom glyph).
 *
 * Matched as substrings, lower-cased, so "Rahim's birthday" finds
 * 'birthday' and "Cox's Bazar trip" finds 'trip'.
 *
 * THE ORDER IS THE PRIORITY, and it matters. A name can name more
 * than one thing — "Eid ul Fitr celebration" is a SACRED day that is
 * also a celebration — and the FIRST match wins. So the specific
 * occasions come first (Eid before celebration), and the broad
 * words come last: 'celebration' and 'event' are true of nearly
 * every occasion and so they say almost nothing.
 */
const NAME_TONE: ReadonlyArray<readonly [string, EventTone]> = [
  // violet — the sacred, the season. FIRST, because these are the
  // most specific claims a name can make: "Eid ul Fitr celebration"
  // is a sacred day that happens to be a celebration, not a party.
  ['eid', 'violet'], ['puja', 'violet'], ['pooja', 'violet'], ['ramadan', 'violet'],
  ['iftar', 'violet'], ['durga', 'violet'], ['religious', 'violet'], ['milad', 'violet'],
  ['christmas', 'violet'], ['diwali', 'violet'], ['holi', 'violet'], ['vesak', 'violet'],
  ['navratri', 'violet'], ['holy prayer', 'violet'],
  // rose — the union
  ['wedding', 'rose'], ['marriage', 'rose'], ['shaadi', 'rose'], ['shadi', 'rose'],
  ['honeymoon', 'rose'], ['engagement', 'rose'], ['mehndi', 'rose'], ['holud', 'rose'],
  ['reception', 'rose'], ['valoya', 'rose'], ['bridal', 'rose'],
  // sky — the journey
  ['trip', 'sky'], ['travel', 'sky'], ['tour', 'sky'], ['flight', 'sky'],
  ['holiday', 'sky'], ['vacation', 'sky'], ['visit', 'sky'], ['journey', 'sky'],
  ['picnic', 'sky'], ['outing', 'sky'], ['resort', 'sky'], ['beach', 'sky'],
  // amber — the festival
  ['birthday', 'amber'], ['party', 'amber'], ['anniversary', 'amber'],
  ['baby shower', 'amber'], ['mehfil', 'amber'], ['program', 'amber'],
  // The broad words LAST — they say the least, so they must not
  // pre-empt a name that says more.
  ['celebration', 'amber'], ['event', 'amber'],
];

/** The tone an event gets when nothing else says otherwise: plain money. */
export const DEFAULT_EVENT_TONE: EventTone = 'jade';

/**
 * The WORD each tone is stamped with.
 *
 * The stamp names the KIND of occasion, in the same words the preset
 * kits use — so a card stamped WEDDING is filled by the Wedding kit,
 * a card stamped TRIP by the Trip kit, and the stamp's colour and
 * the kit's colour are the same colour.
 *
 * The word and the colour travel together, so a screen of events
 * reads as five colours down the right edge.
 */
export const EVENT_TONE_STAMP: Record<EventTone, string> = {
  rose:   'WEDDING',
  sky:    'TRIP',
  amber:  'PARTY',
  violet: 'RELIGIOUS',
  jade:   'GENERAL',
};

/**
 * The tone the NAME claims, if any.
 *
 * A name hit only counts when the tone is a specific one — the name
 * must actually name an occasion, not just contain a word that
 * happens to be on the list.
 */
function toneFromName(name: string | undefined): EventTone | null {
  if (!name) return null;
  const lower = name.toLowerCase();
  for (const [needle, tone] of NAME_TONE) {
    if (lower.includes(needle)) return tone;
  }
  return null;
}

/**
 * The tone the EMOJI claims, if any.
 *
 * The picker stores single glyphs, but a compound glyph can carry
 * variation selectors — try the base codepoint too.
 */
function toneFromEmoji(emoji: string | undefined): EventTone | null {
  if (!emoji) return null;
  const hit = EMOJI_TONE[emoji];
  if (hit) return hit;
  const base = Array.from(emoji)[0];
  if (base && EMOJI_TONE[base]) return EMOJI_TONE[base];
  return null;
}

/**
 * Resolve an event's tone from its name and emoji.
 *
 * THE NAME IS THE PRIMARY SIGNAL. The create form has no emoji
 * picker any more — the picker asked the user to answer a question
 * the name already answered, and a wrong default answer was worse
 * than no answer at all. So the name decides, and the emoji (which
 * older plans still carry) is only consulted when the name says
 * nothing.
 */
export function eventTone(emoji: string | undefined, name: string | undefined): EventTone {
  const byName = toneFromName(name);
  if (byName) return byName;
  const byEmoji = toneFromEmoji(emoji);
  if (byEmoji) return byEmoji;
  return DEFAULT_EVENT_TONE;
}

/**
 * The WORD for the event's stamp.
 *
 * Always present: there are five kinds of occasion and a plain event
 * is the GENERAL one. A stamp that says "GENERAL" is true of every
 * event that is not one of the four specific kinds, and unlike a
 * stamp built from the event's own name ("ASD", "TAX RETURN") it is
 * never nonsense.
 */
export function eventKindLabel(
  emoji: string | undefined,
  name: string | undefined,
): string {
  return EVENT_TONE_STAMP[eventTone(emoji, name)];
}

/**
 * The inline style for a surface that carries the tone. Applied to
 * the `.event-card` / `.event-ticket` element; the CSS then mixes it
 * into the accent figures, the rules and the stamp.
 */
export function eventToneStyle(emoji: string | undefined, name: string | undefined): CSSProperties {
  const tone = eventTone(emoji, name);
  return { ['--tone' as string]: TONE_VAR[tone] } as CSSProperties;
}
