// How logged calls become unified calls and back, written from this section of
// https://developers.freshworks.com/crm/api/:
// #phone_calls (call_direction is true for an incoming call; targetable_type, outcome_id, a note with a description)
// Seen in an account on 2026-12-28: conversation_time is when the call was, and call_duration its seconds; the record
// goes in targetable, since targetable_id is ignored; a note with an empty description is removed.
import { Call, type CallUpdate, type FieldDefinition, type JsonObject, type JsonValue } from '@gimble/server';
import type { Outcome } from '@gimble/server/connector';
import type { CallAnswer } from '../vendor/call.js';
import type { Row } from '../vendor/record.js';
import { linksOf, linksSent } from './activity.js';
import type { UnifiedFields } from './fields.js';
import { baseOf, type Edit, entry, idPart, invalid, joinParts, linkedId, type Part, text, valueAt } from './record.js';
import { instantOf, timeSent } from './time.js';

export const callUnified: UnifiedFields = { outcome_id: 'outcome' };

function secondsOf(call: Row): number | undefined {
  const value = valueAt(call, 'call_duration');
  return typeof value === 'number' && value >= 0 ? Math.round(value) : undefined;
}

const directions = new Map<JsonValue | undefined, Call['direction']>([
  [true, 'inbound'],
  [false, 'outbound'],
]);

/** The text of a call, which is a note of its own. */
function noteOf({ notes }: CallAnswer): string | undefined {
  const note = notes?.[0]?.description ?? '';
  return note.trim() === '' ? undefined : note;
}

/** The unified call, or undefined for one that does not say when it was. */
export function callOf(answer: CallAnswer): Call | undefined {
  const { call, user } = answer;
  const at = instantOf(text(call, 'conversation_time'));
  if (at === undefined) return undefined;
  return Call.parse({
    ...baseOf(call, { definitions: [], settings: {} }),
    at,
    ...entry('body', noteOf(answer)),
    ...entry('ownerId', linkedId(call, 'user_id') ?? user?.[0]?.id),
    ...entry('direction', directions.get(valueAt(call, 'call_direction'))),
    ...entry('durationSeconds', secondsOf(call)),
    ...entry('outcome', linkedId(call, 'outcome_id')),
    links: linksOf(call),
  });
}

/** The record a call is about. */
function targetSent(links: CallUpdate['links']): Part {
  const sent = linksSent(links);
  if (!sent.ok || links === undefined) return sent;
  const { targetable_id: id, targetable_type: type } = sent.value;
  return { ok: true, value: { targetable_type: type ?? null, targetable: { id: id ?? null } } };
}

/** The outcome to send. The CRM takes one it does not have and drops it. */
function outcomeSent(outcome: string | undefined, definitions: readonly FieldDefinition[]): Part {
  const options = definitions.find(({ unifiedField }) => unifiedField === 'outcome')?.options ?? [];
  if (outcome === undefined || options.some(({ key }) => key === outcome)) {
    return idPart('outcome', 'outcome_id', outcome);
  }
  return invalid('outcome', 'This CRM account has no such outcome of a call. Give the key of one it lists.');
}

export function callSent(
  changes: CallUpdate,
  definitions: readonly FieldDefinition[],
  { clear }: Edit,
): Outcome<JsonObject> {
  const { at, direction, durationSeconds, body } = changes;
  const description = clear.includes('body') ? '' : body;
  const plain = {
    ...entry('conversation_time', at && timeSent(at)),
    ...entry('call_direction', direction && direction === 'inbound'),
    ...entry('call_duration', durationSeconds),
    ...entry('note', description === undefined ? undefined : { description }),
  };
  return joinParts([
    { ok: true, value: plain },
    targetSent(changes.links),
    outcomeSent(changes.outcome, definitions),
    idPart('ownerId', 'user_id', changes.ownerId),
  ]);
}
