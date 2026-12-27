// Whether a stage is open, won or lost, written from these sections of https://developers.freshworks.com/crm/api/:
// #deals (deal_reason_id: only "if the deal is in Lost stage")
// #list_all_deal_fields (the stages Won and Lost, both with choice_type 4; the others with 1 or 2)
import type { Stage } from '@gimble/server';

const names = [
  ['won', /\bwon\b/i],
  ['lost', /\blost\b/i],
] as const;

/** What an account says of a stage in `forecast_type`, which the docs do not show. Seen on 2026-12-27. */
const forecasts: ReadonlyMap<string, Stage['outcome']> = new Map([
  ['Open', 'open'],
  ['Closed Won', 'won'],
  ['Closed Lost', 'lost'],
]);

/**
 * The outcome of a stage: what the CRM says it is, or else what its name says. Undefined for one that closes a deal and
 * is named neither won nor lost.
 */
export function outcomeOf(
  { name, forecast }: { readonly name: string; readonly forecast?: string | null | undefined },
  closes: boolean | undefined,
): Stage['outcome'] | undefined {
  const said = forecasts.get(forecast ?? '');
  if (said !== undefined) return said;
  if (closes === false) return 'open';
  const named = names.find(([, pattern]) => pattern.test(name))?.[0];
  return named ?? (closes === true ? undefined : 'open');
}
