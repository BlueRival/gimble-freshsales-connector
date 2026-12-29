// How a contact keeps its phone numbers, written from this section of https://developers.freshworks.com/crm/api/:
// #contacts (work_number, mobile_number and the group phone_numbers)
// Seen in an account on 2026-12-28: a write of the group replaces it, and a member sent with its id is kept; a number
// that comes twice is kept once; a label the account does not have is added to its settings, so only a label that every
// account starts with, or one the number already has, is ever sent.
import { type JsonObject, PhoneNumber } from '@gimble/server';
import { phoneDigits } from '@gimble/server/connector';
import { z } from 'zod';
import { Id, type Row } from '../vendor/record.js';
import { invalid, type Part, valueAt } from './record.js';
import { phonesOf } from './points.js';

const own = { work: 'work_number', mobile: 'mobile_number' } as const;
const newLabels = new Map<string, string>([
  ['home', 'Home'],
  ['other', 'Other'],
]);
const labelled: ReadonlySet<string> = new Set(['work', 'mobile', 'home', 'fax']);

const Group = z.array(z.looseObject({ id: Id, value: z.string(), label: z.string().nullish() }));
const groupOf = (record: Row | undefined) => (record && Group.safeParse(valueAt(record, 'phone_numbers')).data) ?? [];

function kindOf(label: string | null | undefined): string {
  const kind = label?.toLowerCase() ?? '';
  return labelled.has(kind) ? kind : 'other';
}

/** The numbers of a contact: the work number, the mobile number, and those in the group. */
export function contactPhonesOf(record: Row): readonly PhoneNumber[] {
  const others = groupOf(record).flatMap(
    ({ value, label }) => PhoneNumber.safeParse({ number: value, kind: kindOf(label), primary: false }).data ?? [],
  );
  return [...phonesOf(record, own), ...others];
}

/** A number as a member of the group, or undefined when the account has no label for its kind. */
function memberOf({ number, kind }: PhoneNumber, held: ReturnType<typeof groupOf>): JsonObject | undefined {
  const same = held.find(({ label, value }) => kindOf(label) === kind && phoneDigits(value) === phoneDigits(number));
  if (same !== undefined) return { id: Number(same.id), value: number, label: same.label ?? null };
  const label = newLabels.get(kind);
  return label === undefined ? undefined : { value: number, label };
}

/** The numbers to send. They replace all the contact has. */
export function contactPhonesSent(phones: readonly PhoneNumber[] | undefined, current: Row | undefined): Part {
  if (phones === undefined) return { ok: true, value: {} };
  const work = phones.find(({ kind }) => kind === 'work');
  const mobile = phones.find(({ kind }) => kind === 'mobile');
  const others = phones.filter((phone) => phone !== work && phone !== mobile);
  const held = groupOf(current);
  const group = others.flatMap((phone) => memberOf(phone, held) ?? []);
  if (group.length < others.length) {
    const message = 'This CRM keeps one work and one mobile number. Give every other number the kind home or other.';
    return invalid('phones', message);
  }
  const value = { work_number: work?.number ?? null, mobile_number: mobile?.number ?? null, phone_numbers: group };
  return { ok: true, value };
}
