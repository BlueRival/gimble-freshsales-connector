import type { JsonObject } from '@gimble/server';
import { describe, expect, it } from 'vitest';
import { contacts } from '../../src/contact.js';
import { bodyOf, cacheOf, codeOf, pathOf, run } from './helpers.js';

const contact = (n: number, more: JsonObject = {}): JsonObject => ({
  id: n,
  display_name: 'Ada Example',
  email: 'ada@example.test',
  address: null,
  sales_accounts: [],
  phone_numbers: [],
  custom_field: {},
  ...more,
});
const page = (...rows: readonly JsonObject[]) => ({ contacts: rows, meta: { total: rows.length } });
const search = (value: string, bodies: readonly (object | null)[], cursor?: string) => {
  const { ctx, sent } = run(bodies, cacheOf());
  return { sent, got: contacts.search(ctx, { field: 'phone', value, ...(cursor === undefined ? {} : { cursor }) }) };
};

describe('contacts by phone', () => {
  it('are asked for by the mobile, the work and the other numbers, in the forms the CRM keeps', async () => {
    const { sent, got } = search('+1 (555) 010-0102', [
      page(contact(1, { mobile_number: '+15550100102' })),
      page(),
      page(),
    ]);
    expect(await got).toMatchObject({ ok: true, value: { items: [{ id: '1' }] } });
    const value = ['+15550100102', '15550100102'];
    expect(sent.map(bodyOf)).toEqual([
      { filter_rule: [{ attribute: 'mobile_number', operator: 'is_in', value }] },
      { filter_rule: [{ attribute: 'work_number', operator: 'is_in', value }] },
      { filter_rule: [{ attribute: 'phone_numbers', operator: 'is_in', value }] },
    ]);
    expect(sent.every(({ retrySafe }) => retrySafe)).toBe(true);
  });

  it('are read on their own when the number is one of the others, which the search leaves out', async () => {
    const { phone_numbers: _left, ...short } = contact(1);
    const whole = contact(1, { phone_numbers: [{ id: 5, value: '5550102', label: 'Home' }] });
    const { sent, got } = search('555 0102', [page(), page(), page({ ...short, partial: true }), { contact: whole }]);
    expect(await got).toMatchObject({ ok: true, value: { items: [{ id: '1', phones: [{ kind: 'home' }] }] } });
    expect(sent).toHaveLength(4);
  });

  it('come once when both numbers are the same, and only with the whole number', async () => {
    const both = contact(1, { mobile_number: '5550102', work_number: '5550102' });
    const rows = [both, contact(2, { work_number: '5550102' }), contact(3, { work_number: '15550102' })];
    const got = await search('555 0102', [page(both, contact(4)), page(...rows), page(both)]).got;
    expect(got.ok && got.value.items.map(({ id }) => id)).toEqual(['1', '2']);
  });

  it('go on after a full page', async () => {
    const full = Array.from({ length: 100 }, (_each, n) => contact(n + 1, { work_number: '5550102' }));
    const { sent, got } = search('5550102', [page(), page(...full), page()], '2');
    expect(await got).toMatchObject({ ok: true, value: { nextCursor: '3' } });
    expect(sent[0]?.query).toEqual({ page: '2', per_page: '100' });
  });

  it('are none for a text without digits, with no request', async () => {
    const { sent, got } = search('none', []);
    expect(await got).toEqual({ ok: true, value: { items: [] } });
    expect(sent).toEqual([]);
  });

  it('refuse a cursor of another list', async () => {
    expect(pathOf(await search('5550102', [], 'open:2').got)).toBe('cursor');
  });

  it.each([[[null]], [[page(), null]]])('pass on a failed request: %#', async (bodies) => {
    expect(codeOf(await search('5550102', bodies).got)).toBe('response_invalid');
  });
});
