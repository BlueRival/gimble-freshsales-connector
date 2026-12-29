// The search of contacts by phone number, written from this section of https://developers.freshworks.com/crm/api/:
// #filtered_search (POST filtered_search/contact, an exact match; per_page is at most 100)
// Seen in an account on 2026-12-28: a number is kept as its digits, with a plus sign when it was given with one, and is
// found in that form only. `value` takes a list. Two rules must both match, so each field is a request of its own. A
// field the CRM does not know finds every contact. The rows leave out the group `phone_numbers`.
import type { Contact, Page, SearchQuery } from '@gimble/server';
import { type CallContext, type Outcome, phoneDigits } from '@gimble/server/connector';
import { entry, invalid, text } from './map/record.js';
import { answerOf, request, sending } from './request.js';
import { pageOf, type Row } from './vendor/record.js';

const attributes = ['mobile_number', 'work_number', 'phone_numbers'] as const;
const pageSize = 100;
const pageFormat = /^[1-9]\d{0,5}$/;

type Found = (ctx: CallContext, rows: readonly Row[]) => Promise<Outcome<readonly Contact[]>>;

/** A page of the contacts with one of the digits' forms in one field. Reading twice does no harm, so it is safe. */
function pageWith(ctx: CallContext, attribute: string, { digits, page }: { digits: string; page: string }) {
  const rule = { attribute, operator: 'is_in', value: [`+${digits}`, digits] };
  const target = sending(request(ctx, 'contact.search', 'filtered_search/contact'), 'POST', { filter_rule: [rule] });
  const query = { page, per_page: String(pageSize) };
  return answerOf(ctx, { ...target, retrySafe: true, query }, pageOf('contacts'));
}

/** The rows of a page from each field. A contact with the number in several fields comes with the first of them. */
async function rowsWith(ctx: CallContext, asked: { readonly digits: string; readonly page: string }) {
  const rows: Row[] = [];
  let isFull = false;
  for (const [index, attribute] of attributes.entries()) {
    const got = await pageWith(ctx, attribute, asked);
    if (!got.ok) return got;
    const earlier = attributes.slice(0, index);
    const isNew = (row: Row) => !earlier.some((key) => phoneDigits(text(row, key) ?? '') === asked.digits);
    rows.push(...got.value.rows.filter(isNew));
    isFull ||= got.value.rows.length >= pageSize;
  }
  return { ok: true, value: { rows, isFull } } as const;
}

/** Finds the contacts with a number of exactly the digits asked for. */
export const byPhone =
  (found: Found) =>
  async (ctx: CallContext, { value, cursor }: SearchQuery): Promise<Outcome<Page<Contact>>> => {
    const page = cursor ?? '1';
    if (!pageFormat.test(page))
      return invalid('cursor', 'This cursor is not from this search. Start again without one.');
    const digits = phoneDigits(value);
    if (digits === '') return { ok: true, value: { items: [] } };
    const got = await rowsWith(ctx, { digits, page });
    if (!got.ok) return got;
    const read = await found(ctx, got.value.rows);
    if (!read.ok) return read;
    const items = read.value.filter(({ phones }) => phones.some(({ number }) => phoneDigits(number) === digits));
    const next = got.value.isFull ? String(Number(page) + 1) : undefined;
    return { ok: true, value: { items, ...entry('nextCursor', next) } };
  };
