// How contacts become unified contacts and back, written from these sections of
// https://developers.freshworks.com/crm/api/:
// #contacts (the fields; email and sales_account_id are replaced by emails and sales_accounts)
// #create_contact (sales_accounts: at most ten, exactly one of them primary)
// #clone_a_contact (emails: id, value, is_primary, label, _destroy)
// How a write changes the email addresses is not stated. A list goes in the form they are read in, and one that is
// removed goes with _destroy, as for the members of a team. Seen in an account on 2026-12-27: several addresses change
// that way in one write; a label is taken in any case and answered with a capital letter; a contact without an address
// is refused.
import { Contact, type ContactUpdate, EmailAddress, type JsonObject, type JsonValue } from '@gimble/core';
import { normalizeEmail, type Outcome } from '@gimble/core/connector';
import { z } from 'zod';
import { Id, type Row } from '../vendor/record.js';
import type { UnifiedFields } from './fields.js';
import { contactPhonesOf, contactPhonesSent } from './contact-phones.js';
import { addressesOf, addressesSent, addressUnified } from './points.js';
import {
  baseOf,
  clearedSent,
  customSent,
  type Edit,
  entry,
  idPart,
  invalid,
  joinParts,
  linkedId,
  type Part,
  text,
  valueAt,
  type View,
} from './record.js';

export const contactUnified: UnifiedFields = {
  id: 'id',
  created_at: 'createdAt',
  updated_at: 'updatedAt',
  display_name: 'name',
  first_name: 'firstName',
  last_name: 'lastName',
  job_title: 'title',
  owner_id: 'ownerId',
  sales_accounts: 'organizationId',
  sales_account_id: 'organizationId',
  email: 'emails',
  emails: 'emails',
  work_number: 'phones',
  mobile_number: 'phones',
  phone_numbers: 'phones',
  ...addressUnified,
};

const HeldEmails = z.array(
  z.looseObject({ id: Id, value: z.string(), is_primary: z.boolean().nullish(), label: z.string().nullish() }),
);
const heldEmails = (record: Row | undefined) => (record && HeldEmails.safeParse(valueAt(record, 'emails')).data) ?? [];

const kinds: ReadonlySet<string> = new Set(['work', 'personal']);
function kindOf(label: string | null | undefined): string {
  const kind = label?.toLowerCase() ?? '';
  return kinds.has(kind) ? kind : 'other';
}

export function emailsOf(record: Row): readonly EmailAddress[] {
  const held = heldEmails(record);
  const primary = held.findIndex((each) => each.is_primary === true);
  const listed = held.map(({ value, label }, index) => ({
    address: value,
    kind: kindOf(label),
    primary: index === primary,
  }));
  const alone = { address: text(record, 'email'), kind: 'other', primary: true };
  return (listed.length > 0 ? listed : [alone]).flatMap((each) => EmailAddress.safeParse(each).data ?? []);
}

const HeldAccounts = z.array(z.looseObject({ id: Id, is_primary: z.boolean().nullish() }));
const heldAccounts = (record: Row | undefined) =>
  (record && HeldAccounts.safeParse(valueAt(record, 'sales_accounts')).data) ?? [];

/** The full name, as the CRM shows it. */
export const nameOf = (record: Row) =>
  text(record, 'display_name') ??
  [text(record, 'first_name'), text(record, 'last_name')].filter((part) => part !== undefined).join(' ');

export function contactOf(record: Row, view: View): Contact {
  const organization = heldAccounts(record).find((account) => account.is_primary === true)?.id;
  const [address] = emailsOf(record);
  return Contact.parse({
    ...baseOf(record, view),
    name: [nameOf(record), address?.address, record.id].find((name) => name !== undefined && name !== ''),
    ...entry('firstName', text(record, 'first_name')),
    ...entry('lastName', text(record, 'last_name')),
    ...entry('title', text(record, 'job_title')),
    ...entry('organizationId', organization),
    ...entry('ownerId', linkedId(record, 'owner_id')),
    emails: emailsOf(record),
    phones: contactPhonesOf(record),
    addresses: addressesOf(record, 'mailing'),
    status: 'active',
  });
}

/** The addresses to send: those given, with the id of one the contact already has, and the ones to remove. */
function emailsSent(emails: ContactUpdate['emails'], current: Row | undefined): Part {
  if (emails === undefined) return { ok: true, value: {} };
  if (emails.length === 0) return invalid('emails', 'This CRM keeps no contact without an email address. Give one.');
  const held = heldEmails(current);
  const primary = Math.max(
    0,
    emails.findIndex((each) => each.primary),
  );
  const wanted = new Set(emails.map(({ address }) => normalizeEmail(address)));
  const given = emails.map(({ address, kind }, index): JsonValue => {
    const known = held.find(({ value }) => normalizeEmail(value) === normalizeEmail(address));
    return {
      ...entry('id', known && Number(known.id)),
      value: address,
      is_primary: index === primary,
      label: kind === 'other' ? null : kind,
    };
  });
  const removed = held.filter(({ value }) => !wanted.has(normalizeEmail(value)));
  const gone = removed.map(({ id, value }): JsonValue => ({ id: Number(id), value, _destroy: true }));
  return { ok: true, value: { emails: [...given, ...gone] } };
}

/** The organizations to send: the new primary one, and the others the contact already has. */
function organizationSent(organizationId: string | undefined, current: Row | undefined): Part {
  const primary = idPart('organizationId', 'id', organizationId);
  if (!primary.ok || organizationId === undefined) return primary;
  const others = heldAccounts(current).filter(({ id, is_primary: was }) => id !== organizationId && was !== true);
  const kept = others.map(({ id }) => ({ id: Number(id), is_primary: false }));
  return { ok: true, value: { sales_accounts: [{ ...primary.value, is_primary: true }, ...kept] } };
}

export function contactSent(changes: ContactUpdate, view: View, { clear, current }: Edit): Outcome<JsonObject> {
  const plain = {
    ...entry('first_name', changes.firstName),
    ...entry('last_name', changes.lastName),
    ...entry('job_title', changes.title),
  };
  return joinParts([
    clearedSent(contactUnified, clear),
    { ok: true, value: plain },
    idPart('ownerId', 'owner_id', changes.ownerId),
    organizationSent(changes.organizationId, current),
    emailsSent(changes.emails, current),
    contactPhonesSent(changes.phones, current),
    addressesSent(changes.addresses),
    customSent(changes.customFields, view),
  ]);
}
