/**
 * EventTypePicker — the strip that names an event's KIND of occasion.
 *
 * The five kinds sit on one engraved strip, each in its own tone, so
 * picking one recolours the event at the same time — the sheet says
 * what it is before the reader reads a word of it. Same pattern as
 * the Investment Planner's type strip (`.typepick` / `.typeopt`).
 *
 * The word on each option is the STAMP's word, so the choice here
 * and the mark on the card are the same word in the same colour.
 */
import { Field } from './Field';
import { EVENT_TYPES, TONE_VAR } from '../lib/eventTone';
import type { EventTone } from '../domain/types';

export function EventTypePicker({
  value,
  onChange,
  label = 'Type',
}: {
  value: EventTone;
  onChange: (tone: EventTone) => void;
  label?: string;
}) {
  return (
    // `Field` can only wire a label to a labelable control, and a
    // `<div role="radiogroup">` is not one — so the label is hidden
    // and the group names itself. Same recipe as the investment
    // strip.
    <Field label={label} hideLabel>
      <div className="typepick typepick--event" role="radiogroup" aria-label={label}>
        {EVENT_TYPES.map(t => (
          <button
            key={t.tone}
            type="button"
            role="radio"
            aria-checked={value === t.tone}
            className={`typeopt${value === t.tone ? ' on' : ''}`}
            style={{ ['--tone' as string]: TONE_VAR[t.tone] }}
            onClick={() => onChange(t.tone)}
          >
            <span className="tt">{t.label}</span>
            <span className="ts">{t.gloss}</span>
          </button>
        ))}
      </div>
    </Field>
  );
}
