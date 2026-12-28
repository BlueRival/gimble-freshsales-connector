// Logged calls. Written from this section of https://developers.freshworks.com/crm/api/:
// #phone_calls (POST phone_calls logs a call that was made)
// Seen in an account on 2026-12-28: GET and PUT phone_calls/{id} read and change one. None lists or deletes them.
import type { Call, CallCreate, CallUpdate } from '@gimble/server';
import {
  type CallContext,
  fail,
  type FeatureOf,
  type HttpRequest,
  type ObjectHandler,
  type Outcome,
} from '@gimble/server/connector';
import { common, kept, maxLinks, readWrite, required, unreadable } from './features.js';
import { callOf, callSent } from './map/call.js';
import { answerOf, notFound, request, sending } from './request.js';
import { CallAnswer } from './vendor/call.js';
import { numeric } from './vendor/record.js';

async function answered(ctx: CallContext, sent: HttpRequest): Promise<Outcome<Call>> {
  const got = await answerOf(ctx, sent, CallAnswer);
  if (!got.ok) return got;
  const call = callOf(got.value);
  return call === undefined
    ? fail('response_invalid', 'The CRM sent a call that does not say when it was.')
    : { ok: true, value: call };
}

async function write(
  ctx: CallContext,
  { changes, clear }: { readonly changes: CallUpdate; readonly clear: readonly string[] },
  target: { readonly request: HttpRequest; readonly method: 'POST' | 'PUT' },
): Promise<Outcome<Call>> {
  const found = changes.outcome === undefined ? undefined : await ctx.fields.definitions('call');
  if (found?.ok === false) return found;
  const body = callSent(changes, found?.value ?? [], { clear });
  return body.ok ? answered(ctx, sending(target.request, target.method, { phone_call: body.value })) : body;
}

export const calls = {
  create: (ctx, changes) =>
    write(ctx, { changes, clear: [] }, { request: request(ctx, 'call.create', 'phone_calls'), method: 'POST' }),
  get: async (ctx, id) =>
    numeric.test(id) ? answered(ctx, request(ctx, 'call.get', `phone_calls/${id}`)) : notFound(),
  update: async (ctx, id, { changes, options }) => {
    if (!numeric.test(id)) return notFound();
    const target = { request: request(ctx, 'call.update', `phone_calls/${id}`), method: 'PUT' } as const;
    return write(ctx, { changes, clear: options.clear ?? [] }, target);
  },
} satisfies ObjectHandler<Call, CallCreate, CallUpdate>;

export const callFeatures: FeatureOf<'call'> = {
  ...common,
  modifiedSince: 'none',
  searchFields: [],
  customFields: false,
  maxLinks,
  fields: {
    subject: unreadable,
    body: readWrite,
    bodyHtml: unreadable,
    ownerId: kept,
    at: required,
    // The CRM takes a call without a direction as an outgoing one.
    direction: required,
    // The CRM ignores an empty duration or outcome.
    durationSeconds: kept,
    outcome: kept,
    phone: unreadable,
    links: required,
  },
};
