import {
  OrganizationCreate,
  OrganizationUpdate,
  ContactCreate,
  ContactUpdate,
  DealCreate,
  DealUpdate,
  type JsonObject,
  RemoteId,
} from '@gimble/core';
import { fail, UsageError } from '@gimble/core/connector';
import { describe, expect, it } from 'vitest';
import { organizations } from '../../src/organization.js';
import { contacts } from '../../src/contact.js';
import { deals } from '../../src/deal.js';
import { Freshsales } from '../../src/index.js';
import { notes } from '../../src/note.js';
import { account, at, bodyOf, cacheOf, codeOf, dealFields, id, pathOf, paths, run } from './helpers.js';

const views = {
  filters: [
    { id: 3, name: 'New Contacts' },
    { id: 4, name: 'All Contacts' },
  ],
};
const contact = (n: number, more: JsonObject = {}): JsonObject => ({
  id: n,
  display_name: `Person ${String(n)}`,
  address: null,
  custom_field: {},
  sales_accounts: [],
  phone_numbers: [],
  updated_at: at(n),
  ...more,
});
const deal = (more: JsonObject = {}): JsonObject => ({
  id: 9,
  name: 'First order',
  amount: '1200.5',
  currency_id: 5,
  deal_pipeline_id: 1,
  deal_stage_id: 1,
  sales_account_id: 10,
  contact_ids: [20],
  custom_field: {},
  ...more,
});

describe('options', () => {
  it('refuses an option it does not know', () => {
    expect(() => new Freshsales({ timeoutMs: 0 })).toThrow(UsageError);
  });
});

describe('a list of records', () => {
  it('reads the view of all records, and the next page of the same view without looking it up again', async () => {
    const { ctx, sent } = run([
      views,
      { contacts: [contact(1)], meta: { total: 130 } },
      { contacts: [], meta: { total: 30 } },
    ]);
    const first = await contacts.list(ctx, {});
    expect(first).toMatchObject({ ok: true, value: { items: [{ id: '1' }], nextCursor: '4:2x100:1' } });
    await contacts.list(ctx, { cursor: '4:2' });
    expect(paths(sent)).toEqual(['GET contacts/filters', 'GET contacts/view/4', 'GET contacts/view/4']);
    expect(sent[2]?.query).toMatchObject({ page: '2' });
  });

  it('asks for the page size the caller wants, up to 100, and keeps it on the pages after', async () => {
    const full = { contacts: [contact(1)], meta: { total: 300 } };
    const { ctx, sent } = run([views, full, views, full, full]);
    expect(await contacts.list(ctx, { pageSize: 1000 })).toMatchObject({ value: { nextCursor: '4:2x100:1' } });
    expect(await contacts.list(ctx, { pageSize: 40 })).toMatchObject({ value: { nextCursor: '4:2x40:1' } });
    await contacts.list(ctx, { cursor: '4:2x40:1', pageSize: 10 });
    expect(sent.map(({ query }) => query?.['per_page'])).toEqual([undefined, '100', undefined, '40', '40']);
  });

  it('stops at the first record that is older than the time asked for', async () => {
    const { ctx, sent } = run([views, { contacts: [contact(3), contact(2), contact(1)], meta: { total: 90 } }]);
    const got = await contacts.list(ctx, { modifiedSince: at(2) });
    expect(got).toMatchObject({ ok: true, value: { items: [{ id: '3' }, { id: '2' }] } });
    expect(got.ok && got.value).not.toHaveProperty('nextCursor');
    expect(sent[1]?.query).toMatchObject({ sort: 'updated_at', sort_type: 'desc' });
  });

  it('reads a record in full when the list leaves out some of it, and drops one that is gone', async () => {
    const partial = { id: 1, display_name: 'Person 1', partial: true };
    const { ctx, sent } = run([
      views,
      { contacts: [partial, contact(2)], meta: { total: 2 } },
      { contact: contact(1, { job_title: 'Engineer' }) },
    ]);
    const got = await contacts.list(ctx, {});
    expect(got).toMatchObject({ ok: true, value: { items: [{ id: '1', title: 'Engineer' }, { id: '2' }] } });
    expect(paths(sent)).toContain('GET contacts/1');
  });

  it('leaves out a record that is marked deleted, which is not found on its own', async () => {
    const gone = contact(1, { is_deleted: true });
    const { ctx } = run([views, { contacts: [gone], meta: { total: 1 } }, { contact: gone }]);
    expect(await contacts.list(ctx, {})).toMatchObject({ ok: true, value: { items: [] } });
    expect(codeOf(await contacts.get(ctx, id(1), {}))).toBe('not_found');
  });

  it('gives the same cursor again when the account answers with the same page, so that the walk stops', async () => {
    const { ctx } = run([{ contacts: [contact(1)] }]);
    expect(await contacts.list(ctx, { cursor: '4:2:1' })).toMatchObject({
      ok: true,
      value: { nextCursor: '4:2x25:1' },
    });
  });

  it('says so when the account has no view of all records', async () => {
    const { ctx } = run([{ filters: [{ id: 3, name: 'My Accounts' }] }]);
    expect(codeOf(await organizations.list(ctx, {}))).toBe('unsupported');
  });

  it.each(['x', '4:0', '4:2x0', '4:2x101', '4:2:1:1', '../1:1'])('refuses the cursor "%s"', async (cursor) => {
    const { ctx, sent } = run([]);
    expect(codeOf(await contacts.list(ctx, { cursor }))).toBe('validation_failed');
    expect(sent).toEqual([]);
  });
});

describe('ids', () => {
  it('never puts a strange id in an address', async () => {
    const { ctx, sent } = run([]);
    const strange = RemoteId.parse('1/../../settings');
    expect(codeOf(await contacts.get(ctx, strange, {}))).toBe('not_found');
    expect(codeOf(await contacts.delete(ctx, strange))).toBe('not_found');
    expect(codeOf(await notes.update(ctx, strange, { changes: { body: 'x' }, options: {} }))).toBe('not_found');
    expect(sent).toEqual([]);
  });

  it('refuses a link that is not an id of this CRM', async () => {
    const { ctx } = run([]);
    const got = await contacts.create(ctx, ContactCreate.parse({ lastName: 'Example', ownerId: 'ada' }));
    expect(pathOf(got)).toBe('ownerId');
  });
});

describe('a contact', () => {
  it('names the record it made when it cannot read it back', async () => {
    const { ctx } = run([{ contact: { id: 7 } }, { contact: null }]);
    const got = await contacts.create(ctx, ContactCreate.parse({ lastName: 'Example' }));
    expect(got).toMatchObject({ ok: false, error: { partial: [{ objectType: 'contact', id: '7' }] } });
  });

  it('keeps its other organizations when the primary one changes', async () => {
    const held = [
      { id: 10, is_primary: true },
      { id: 11, is_primary: false },
    ];
    const { ctx, sent } = run([{ contact: contact(1, { sales_accounts: held }) }, {}, { contact: contact(1) }]);
    await contacts.update(ctx, id(1), { changes: ContactUpdate.parse({ organizationId: '12' }), options: {} });
    expect(bodyOf(sent[1])).toEqual({
      contact: {
        sales_accounts: [
          { id: 12, is_primary: true },
          { id: 11, is_primary: false },
        ],
      },
    });
  });

  it('replaces its email addresses: keeps one by its id, adds one, removes one', async () => {
    const held = [
      { id: 1, value: 'ada@example.test', is_primary: true, label: null },
      { id: 2, value: 'old@example.test', is_primary: false, label: null },
    ];
    const { ctx, sent } = run([{ contact: contact(1, { emails: held }) }, {}, { contact: contact(1) }]);
    const emails = [
      { address: 'new@example.test', kind: 'work', primary: true },
      { address: 'Ada@example.test', kind: 'other', primary: false },
    ];
    await contacts.update(ctx, id(1), { changes: ContactUpdate.parse({ emails }), options: {} });
    expect(bodyOf(sent[1])).toEqual({
      contact: {
        emails: [
          { value: 'new@example.test', is_primary: true, label: 'work' },
          { id: 1, value: 'Ada@example.test', is_primary: false, label: null },
          { id: 2, value: 'old@example.test', _destroy: true },
        ],
      },
    });
  });

  it('reads the kinds of its addresses, which Freshsales answers with a capital letter', async () => {
    const held = ['Work', 'Personal', 'Other', null, 'Home'].map((label, index) => ({
      id: index,
      value: `ada${String(index)}@example.test`,
      is_primary: index === 0,
      label,
    }));
    const { ctx } = run([{ contact: contact(1, { emails: held }) }]);
    const got = await contacts.get(ctx, id(1), {});
    const kinds = got.ok ? got.value.emails.map(({ kind }) => kind) : got;
    expect(kinds).toEqual(['work', 'personal', 'other', 'other', 'other']);
  });

  it('refuses to be left without an address, before the write', async () => {
    const { ctx, sent } = run([{ contact: contact(1) }]);
    expect(pathOf(await contacts.create(ctx, ContactCreate.parse({ lastName: 'Example', emails: [] })))).toBe('emails');
    const edit = { changes: ContactUpdate.parse({ emails: [] }), options: {} };
    expect(pathOf(await contacts.update(ctx, id(1), edit))).toBe('emails');
    expect(sent.every(({ method }) => method === 'GET')).toBe(true);
  });

  it('refuses a kind of phone number it has no place for', async () => {
    const { ctx } = run([]);
    const phones = [{ number: '1', kind: 'fax', primary: true }];
    expect(pathOf(await contacts.create(ctx, ContactCreate.parse({ lastName: 'Example', phones })))).toBe('phones');
  });

  it('finds only exact matches', async () => {
    const found = [contact(1, { email: 'ada@example.test' }), contact(2, { email: 'ada@example.test.other' })];
    const { ctx, sent } = run([{ contacts: { contacts: found } }]);
    const got = await contacts.search(ctx, { field: 'email', value: 'ADA@example.test' });
    expect(got).toMatchObject({ ok: true, value: { items: [{ id: '1' }] } });
    expect(sent[0]?.query).toEqual({ q: 'ADA@example.test', f: 'email', entities: 'contact' });
    expect(codeOf(await contacts.search(ctx, { field: 'domain', value: '1' }))).toBe('unsupported');
  });
});

describe('an organization', () => {
  it.each([
    ['https://www.example.test/shop', 'example.test'],
    ['www.example.test', 'example.test'],
    [null, undefined],
  ])('has the domain of its website: %s', async (website, domain) => {
    const got = await organizations.get(run([{ sales_account: account(1, { website }) }], cacheOf()).ctx, id(1), {});
    expect(got.ok && got.value.domain).toBe(domain);
  });

  it('keeps a domain as its website, and refuses two that differ', async () => {
    const { ctx, sent } = run([{ sales_account: account(1) }, { sales_account: account(1) }], cacheOf());
    await organizations.create(ctx, OrganizationCreate.parse({ name: 'Example Co', domain: 'example.test' }));
    expect(bodyOf(sent[0])).toEqual({ sales_account: { name: 'Example Co', website: 'example.test' } });
    const changes = OrganizationUpdate.parse({ domain: 'example.test', website: 'https://other.test' });
    expect(pathOf(await organizations.update(ctx, id(1), { changes, options: {} }))).toBe('domain');
    expect(sent).toHaveLength(2);
  });

  it('refuses a revenue in another currency than the one of the account', async () => {
    const { ctx } = run([], cacheOf());
    const annualRevenue = { amount: '5', currency: 'EUR' };
    expect(
      pathOf(await organizations.create(ctx, OrganizationCreate.parse({ name: 'Example Co', annualRevenue }))),
    ).toBe('annualRevenue');
  });

  it('empties what a write clears', async () => {
    const { ctx, sent } = run([{}, { sales_account: account(1) }]);
    await organizations.update(ctx, id(1), {
      changes: OrganizationUpdate.parse({ phones: [], addresses: [] }),
      options: { clear: ['website'] },
    });
    expect(bodyOf(sent[0])).toEqual({
      sales_account: {
        website: null,
        phone: null,
        address: null,
        city: null,
        state: null,
        zipcode: null,
        country: null,
      },
    });
  });
});

describe('a deal', () => {
  const read = async (more: JsonObject, body: JsonObject = {}) => {
    const { ctx } = run([{ ...body, deal: deal(more) }], dealFields);
    return deals.get(ctx, id(9), {});
  };

  it.each([
    [{}, 'open'],
    [{ deal_stage_id: 2, closed_date: '2026-02-01' }, 'won'],
    [{ deal_stage_id: 3, closed_date: '2026-02-01' }, 'lost'],
  ])('with %o is %s', async (more, outcome) => {
    expect(await read(more)).toMatchObject({
      ok: true,
      value: { outcome, amount: { amount: '1200.5', currency: 'EUR' } },
    });
  });

  it('was closed when it came to its stage, and an open one was not closed', async () => {
    const stage_updated_time = '2026-02-01T09:30:00Z';
    const won = await read({ deal_stage_id: 2, closed_date: '2026-02-01', stage_updated_time });
    expect(won).toMatchObject({ value: { closeDate: '2026-02-01', closedAt: '2026-02-01T09:30:00.000Z' } });
    expect(await read({ stage_updated_time })).not.toHaveProperty('value.closedAt');
  });

  it('is not guessed to be won or lost when its closed stage says neither', async () => {
    expect(codeOf(await read({ deal_stage_id: 4, closed_date: '2026-02-01' }))).toBe('response_invalid');
  });

  it.each<[string, JsonObject, JsonObject]>([
    ['ids', { contact_ids: [20, 21] }, {}],
    ['records of its own', { contact_ids: null, contacts: [{ id: 20 }, { id: 21 }] }, {}],
    ['records beside it', { contact_ids: null }, { contacts: [{ id: 20 }, { id: 21 }] }],
  ])('has its contacts from %s', async (_from, more, body) => {
    expect(await read(more, body)).toMatchObject({ ok: true, value: { contactIds: ['20', '21'] } });
  });

  it('sends only the difference when its contacts change', async () => {
    const { ctx, sent } = run([{ deal: deal({ contact_ids: [20, 21] }) }, {}, { deal: deal() }], dealFields);
    await deals.update(ctx, id(9), { changes: DealUpdate.parse({ contactIds: ['21', '22'] }), options: {} });
    expect(bodyOf(sent[1])).toEqual({ deal: { contacts_added_list: [22], contacts_removed_list: [20] } });
  });

  it('sends the id of its currency, and refuses one the account does not have', async () => {
    const { ctx, sent } = run([{ deal: { id: 9 } }, { deal: deal() }], dealFields);
    const given = { name: 'First order', organizationId: '10', amount: { amount: '5', currency: 'EUR' } };
    await deals.create(ctx, DealCreate.parse(given));
    expect(bodyOf(sent[0])).toEqual({ deal: { name: 'First order', amount: 5, currency_id: 5, sales_account_id: 10 } });
    const other = DealCreate.parse({ ...given, amount: { amount: '5', currency: 'JPY' } });
    expect(pathOf(await deals.create(ctx, other))).toBe('amount.currency');
  });

  it('is won or lost as the CRM says of its stage, whatever the name of the stage', async () => {
    const beside = (forecast_type: string) => ({ deal_stages: [{ id: 4, name: 'Finished', forecast_type }] });
    const more = { deal_stage_id: 4, closed_date: '2026-02-01' };
    expect(await read(more, beside('Closed Won'))).toMatchObject({ ok: true, value: { outcome: 'won' } });
    expect(await read(more, beside('Closed Lost'))).toMatchObject({ ok: true, value: { outcome: 'lost' } });
  });

  it('gets its probability after its new stage, which would set another one', async () => {
    const { ctx, sent } = run([{}, {}, { deal: deal() }], dealFields);
    const changes = DealUpdate.parse({ pipelineId: '7', stageId: '2', probability: '21' });
    await deals.update(ctx, id(9), { changes, options: {} });
    expect(bodyOf(sent[0])).toMatchObject({ deal: { deal_pipeline_id: 7, deal_stage_id: 2 } });
    expect(bodyOf(sent[1])).toEqual({ deal: { probability: 21 } });
  });

  it('fails when the second of its two writes fails, and reads nothing', async () => {
    const { ctx, sent } = run([{}], dealFields);
    const text: typeof ctx.http.text = async (request, classify) =>
      sent.length === 0 ? ctx.http.text(request, classify) : fail('unavailable', 'down');
    const changes = DealUpdate.parse({ stageId: '2', probability: '21' });
    const got = await deals.update({ ...ctx, http: { ...ctx.http, text } }, id(9), { changes, options: {} });
    expect(codeOf(got)).toBe('unavailable');
    expect(sent.map(({ method }) => method)).toEqual(['PUT']);
  });

  it('refuses a probability with decimals, which the CRM would refuse or cut off', async () => {
    const { ctx, sent } = run([], dealFields);
    const changes = DealUpdate.parse({ probability: '21.5' });
    expect(pathOf(await deals.update(ctx, id(9), { changes, options: {} }))).toBe('probability');
    expect(sent).toEqual([]);
  });
});
