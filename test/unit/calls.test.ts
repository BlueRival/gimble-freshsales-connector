import { CallCreate, CallUpdate, type JsonObject, RemoteId } from '@gimble/core';
import { describe, expect, it } from 'vitest';
import { calls } from '../../src/call.js';
import { fields } from '../../src/fields.js';
import { bodyOf, cacheOf, choices, codeOf, definition, id, pathOf, paths, run } from './helpers.js';

const outcomes = cacheOf(
  definition('outcome_id', 'enum', {
    objectType: 'call',
    custom: false,
    unifiedField: 'outcome',
    options: choices(['5', 'No response']),
  }),
);
const call = (more: JsonObject = {}): JsonObject => ({
  id: 7,
  call_direction: true,
  call_duration: null,
  conversation_time: '2026-02-01T10:00:00+01:00',
  outcome_id: null,
  targetable: { type: 'sales_account', id: 10 },
  ...more,
});
const input = {
  at: '2026-02-01T09:00:00.000Z',
  direction: 'outbound',
  links: [{ objectType: 'organization', id: '10' }],
} as const;
const get = (body: object | null) => calls.get(run([body]).ctx, id(7));
const update = (changes: object, clear: readonly string[] = []) => {
  const { ctx, sent } = run([{ phone_calls: [call()] }], outcomes);
  return { sent, got: calls.update(ctx, id(7), { changes: CallUpdate.parse(changes), options: { clear } }) };
};

describe('calls', () => {
  it('are logged with the record in the form the CRM reads', async () => {
    const { ctx, sent } = run([{ phone_calls: [call({ call_direction: false, user_id: 3 })], notes: [] }]);
    expect(await calls.create(ctx, CallCreate.parse(input))).toMatchObject({
      ok: true,
      value: { id: '7', ...input, ownerId: '3' },
    });
    expect(bodyOf(sent[0])).toEqual({
      phone_call: {
        conversation_time: '2026-02-01T09:00:00Z',
        call_direction: false,
        targetable_type: 'SalesAccount',
        targetable: { id: 10 },
      },
    });
  });

  it('are read with their note and their user, which come beside them', async () => {
    const body = {
      call: call({ call_duration: 0, outcome_id: 5 }),
      notes: [{ id: 1, description: 'Hi' }],
      user: [{ id: 3 }],
    };
    expect(await get(body)).toMatchObject({
      ok: true,
      value: { body: 'Hi', ownerId: '3', direction: 'inbound', durationSeconds: 0, outcome: '5' },
    });
  });

  it('leave out what the CRM does not say', async () => {
    const got = await get({ call: call({ call_direction: null, targetable: null }) });
    expect(got).toEqual({
      ok: true,
      value: { id: '7', customFields: {}, at: '2026-02-01T09:00:00.000Z', links: [] },
    });
  });

  it('are not read without a time, or from another answer', async () => {
    expect(codeOf(await get({ call: call({ conversation_time: null }) }))).toBe('response_invalid');
    expect(codeOf(await get({ phone_calls: [] }))).toBe('response_invalid');
  });

  it('lose their note when the body is cleared, and keep what a change leaves out', async () => {
    const { sent, got } = update({ durationSeconds: 30 }, ['body']);
    expect(codeOf(await got)).toBe('ok');
    expect(paths(sent)).toEqual(['PUT phone_calls/7']);
    expect(bodyOf(sent[0])).toEqual({ phone_call: { call_duration: 30, note: { description: '' } } });
  });

  it('take an outcome of the account only, since the CRM drops another', async () => {
    const known = update({ outcome: '5' });
    expect(codeOf(await known.got)).toBe('ok');
    expect(bodyOf(known.sent[0])).toEqual({ phone_call: { outcome_id: 5 } });
    const unknown = update({ outcome: '6' });
    expect(pathOf(await unknown.got)).toBe('outcome');
    expect(unknown.sent).toEqual([]);
  });

  it('refuse a link to a user, and an id that is no number', async () => {
    expect(pathOf(await update({ links: [{ objectType: 'user', id: '1' }] }).got)).toBe('links.0');
    const { ctx } = run([]);
    const other = RemoteId.parse('abc');
    expect(codeOf(await calls.get(ctx, other))).toBe('not_found');
    expect(codeOf(await calls.update(ctx, other, { changes: {}, options: {} }))).toBe('not_found');
  });

  it.each([[[null]], [[{ sales_activity_types: [] }, null]]])(
    'fail when the outcomes cannot be read: %#',
    async (bodies) => {
      expect(codeOf(await fields.list(run(bodies).ctx, 'call'))).toBe('response_invalid');
    },
  );
});
