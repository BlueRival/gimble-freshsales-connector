// The shapes of a logged call and of its outcomes, from these sections of https://developers.freshworks.com/crm/api/:
// #phone_calls (POST phone_calls; the note of a call comes beside it)
// #admin_configuration (selector/sales_activity_types and selector/sales_activity_outcomes)
// Seen in an account on 2026-12-28: a write answers with the call in phone_calls, and a read with it in call.
import { z } from 'zod';
import { Id, Row } from './record.js';

const Beside = {
  notes: z.array(z.looseObject({ description: z.string().nullish() })).nullish(),
  user: z.array(z.looseObject({ id: Id })).nullish(),
};
const Written = z.looseObject({ ...Beside, phone_calls: z.tuple([Row]).rest(Row) });
const Read = z.looseObject({ ...Beside, call: Row });

/** One call with what comes beside it: the text of its note, and the user who made it. */
export const CallAnswer = z.union([
  Written.transform(({ phone_calls: [call], notes, user }) => ({ call, notes, user })),
  Read.transform(({ call, notes, user }) => ({ call, notes, user })),
]);
export type CallAnswer = z.infer<typeof CallAnswer>;

const Named = { id: Id, name: z.string().nullish() };
export const ActivityTypes = z.looseObject({
  sales_activity_types: z.array(z.looseObject({ ...Named, internal_name: z.string().nullish() })),
});
export const ActivityOutcomes = z.looseObject({
  sales_activity_outcomes: z.array(z.looseObject({ ...Named, sales_activity_type_id: Id.nullish() })),
});
