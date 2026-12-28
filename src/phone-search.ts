// The search of contacts by phone number, written from this section of https://developers.freshworks.com/crm/api/:
// #filtered_search (POST filtered_search/contact, an exact match; per_page is at most 100)
// Seen in an account on 2026-12-28: a number is kept as its digits, with a plus sign when it was given with one, and is
// found in that form only. `value` takes a list. Two rules must both match, so each field is a request of its own. A
// field the CRM does not know finds every contact.
import type { Page, SearchQuery } from '@gimble/server';
import { type CallContext, type Outcome, phoneDigits } from '@gimble/server/connector';
import { entry, invalid, text } from './map/record.js';
import { answerOf, request, sending } from './request.js';
import { pageOf, type Row } from './vendor/record.js';

const pageSize = 100;
const pageFormat = /^[1-9]\d{0,5}$/;

type Found<Unified> = (ctx: CallContext, rows: readonly Row[]) => Promise<Outcome<readonly Unified[]>>;

/** A page of the contacts with one of the digits' forms in one field. Reading twice does no harm, so it is safe. */
function pageWith(ctx: CallContext, attribute: string, { digits, page }: { digits: string; page: string }) {
  const rule = { attribute, operator: 'is_in', value: [`+${digits}`, digits] };
  const target = sending(request(ctx, 'contact.search', 'filtered_search/contact'), 'POST', { filter_rule: [rule] });
  const query = { page, per_page: String(pageSize) };
  return answerOf(ctx, { ...target, retrySafe: true, query }, pageOf('contacts'));
}

/** Finds the contacts whose work or mobile number has exactly the digits asked for. */
export const byPhone =
  <Unified>(found: Found<Unified>) =>
  async (ctx: CallContext, { value, cursor }: SearchQuery): Promise<Outcome<Page<Unified>>> => {
    const page = cursor ?? '1';
    if (!pageFormat.test(page))
      return invalid('cursor', 'This cursor is not from this search. Start again without one.');
    const digits = phoneDigits(value);
    if (digits === '') return { ok: true, value: { items: [] } };
    const mobile = await pageWith(ctx, 'mobile_number', { digits, page });
    if (!mobile.ok) return mobile;
    const work = await pageWith(ctx, 'work_number', { digits, page });
    if (!work.ok) return work;
    const has = (row: Row, key: string) => phoneDigits(text(row, key) ?? '') === digits;
    // One with the number in both fields comes with its mobile number, which the search by work number leaves out.
    const rows = [
      ...mobile.value.rows.filter((row) => has(row, 'mobile_number')),
      ...work.value.rows.filter((row) => has(row, 'work_number') && !has(row, 'mobile_number')),
    ];
    const items = await found(ctx, rows);
    if (!items.ok) return items;
    const isFull = [mobile, work].some((each) => each.value.rows.length >= pageSize);
    return {
      ok: true,
      value: { items: items.value, ...entry('nextCursor', isFull ? String(Number(page) + 1) : undefined) },
    };
  };
