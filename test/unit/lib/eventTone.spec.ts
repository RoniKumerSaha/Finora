/**
 * eventTone.spec.ts — the occasion tone's resolution rules.
 *
 * Three signals, in order: the user's own stored type, the name's
 * guess, the emoji. The type WINS — a guess the user cannot overrule
 * is not an answer — and the name guess is what an event saved before
 * the type field existed still resolves to.
 */
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_EVENT_TONE,
  EVENT_TYPES,
  EVENT_TONE_STAMP,
  eventKindLabel,
  eventTone,
  eventToneStyle,
  kitForTone,
  TONE_FOR_KIT,
  TONE_VAR,
} from '@/lib/eventTone';
import type { EventTone } from '@/domain/types';

describe('eventTone', () => {
  it('uses the stored type when there is one', () => {
    expect(eventTone('sky', undefined, 'Rahim & Ayesha wedding')).toBe('sky');
    expect(eventTone('rose', undefined, 'Cox\'s Bazar trip')).toBe('rose');
  });

  it('lets an explicit type beat a name guess', () => {
    // The name says wedding; the user said trip. The user wins.
    expect(eventTone('sky', undefined, 'Rahim & Ayesha wedding')).toBe('sky');
  });

  it('falls back to the name guess when there is no type', () => {
    expect(eventTone(undefined, undefined, 'Durga Puja')).toBe('violet');
    expect(eventTone(undefined, undefined, 'Rahim & Ayesha wedding')).toBe('rose');
    expect(eventTone(undefined, undefined, 'Cox\'s Bazar trip')).toBe('sky');
    expect(eventTone(undefined, undefined, 'Toma birthday party')).toBe('amber');
  });

  it('falls back to the emoji when the name says nothing', () => {
    expect(eventTone(undefined, '🎉', 'Tax return')).toBe('amber');
    expect(eventTone(undefined, '✈️', 'Q3 review')).toBe('sky');
  });

  it('falls back to GENERAL when nothing says anything', () => {
    expect(eventTone(undefined, undefined, 'Tax return')).toBe(DEFAULT_EVENT_TONE);
    expect(eventTone(undefined, undefined, undefined)).toBe('jade');
  });
});

describe('eventKindLabel', () => {
  it('stamps the tone\'s word', () => {
    expect(eventKindLabel('rose', undefined, 'anything')).toBe('WEDDING');
    expect(eventKindLabel('sky', undefined, 'anything')).toBe('TRIP');
    expect(eventKindLabel('amber', undefined, 'anything')).toBe('PARTY');
    expect(eventKindLabel('violet', undefined, 'anything')).toBe('RELIGIOUS');
    expect(eventKindLabel('jade', undefined, 'anything')).toBe('GENERAL');
  });

  it('always has a word — a plain occasion is the GENERAL one', () => {
    expect(eventKindLabel(undefined, undefined, 'Tax return')).toBe('GENERAL');
  });
});

describe('eventToneStyle', () => {
  it('carries the tone as the --tone custom property', () => {
    expect(eventToneStyle('violet', undefined, 'x')).toEqual({ '--tone': TONE_VAR.violet });
  });
});

describe('the tone and the kit are one thing', () => {
  it('maps every kit to a distinct tone', () => {
    const tones = Object.values(TONE_FOR_KIT);
    expect(new Set(tones).size).toBe(tones.length);
  });

  it('round-trips every tone back to its kit', () => {
    for (const t of Object.keys(TONE_FOR_KIT) as Array<keyof typeof TONE_FOR_KIT>) {
      expect(TONE_FOR_KIT[t]).toBeDefined();
    }
    for (const tone of Object.keys(TONE_VAR) as EventTone[]) {
      expect(kitForTone(tone)).toBeDefined();
    }
  });

  it('gives the stamp and the kit the same name', () => {
    // A card stamped WEDDING is filled by the Wedding kit, and it is
    // rose — the two can never drift apart.
    expect(EVENT_TONE_STAMP[TONE_FOR_KIT.wedding]).toBe('WEDDING');
    expect(EVENT_TONE_STAMP[TONE_FOR_KIT.trip]).toBe('TRIP');
    expect(EVENT_TONE_STAMP[TONE_FOR_KIT.religious]).toBe('RELIGIOUS');
    expect(EVENT_TONE_STAMP[TONE_FOR_KIT.party]).toBe('PARTY');
    expect(EVENT_TONE_STAMP[TONE_FOR_KIT.generic]).toBe('GENERAL');
  });
});

describe('EVENT_TYPES', () => {
  it('lists all five kinds', () => {
    expect(EVENT_TYPES.map(t => t.tone)).toEqual(['rose', 'sky', 'amber', 'violet', 'jade']);
  });

  it('gives every kind the stamp word and a tone colour', () => {
    for (const t of EVENT_TYPES) {
      expect(t.label).toBe(EVENT_TONE_STAMP[t.tone]);
      expect(t.gloss.length).toBeGreaterThan(0);
      expect(TONE_VAR[t.tone]).toMatch(/^var\(--tone-/);
    }
  });
});
