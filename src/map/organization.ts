// How accounts become unified organizations and back, written from these sections of
// https://developers.freshworks.com/crm/api/:
// #accounts (the fields; number_of_employees is a band such as 11 to 50, so it is no count)
import { Organization, type OrganizationUpdate, type JsonObject } from '@gimble/core';
import { domainToWebsite, normalizeDomain, type Outcome } from '@gimble/core/connector';
import type { Row } from '../vendor/record.js';
import type { UnifiedFields } from './fields.js';
import { addressesOf, addressesSent, addressUnified, phonesOf, phonesSent } from './points.js';
import {
  baseOf,
  clearedSent,
  customSent,
  decimalAt,
  type Edit,
  entry,
  idPart,
  invalid,
  joinParts,
  linkedId,
  type Part,
  text,
  type View,
  wholePart,
} from './record.js';

const phones = { work: 'phone' } as const;

export const organizationUnified: UnifiedFields = {
  id: 'id',
  created_at: 'createdAt',
  updated_at: 'updatedAt',
  name: 'name',
  website: 'website',
  industry_type_id: 'industry',
  annual_revenue: 'annualRevenue',
  parent_sales_account_id: 'parentOrganizationId',
  owner_id: 'ownerId',
  phone: 'phones',
  ...addressUnified,
};

function revenueOf(record: Row, { settings }: View) {
  const amount = decimalAt(record, 'annual_revenue');
  return amount === undefined ? undefined : { amount, ...entry('currency', settings.defaultCurrency) };
}

export function organizationOf(record: Row, view: View): Organization {
  const website = text(record, 'website');
  return Organization.parse({
    type: 'company',
    ...baseOf(record, view),
    name: text(record, 'name') ?? record.id,
    ...entry('website', website),
    ...entry('domain', website === undefined ? undefined : normalizeDomain(website) || undefined),
    ...entry('industry', linkedId(record, 'industry_type_id')),
    ...entry('annualRevenue', revenueOf(record, view)),
    ...entry('parentOrganizationId', linkedId(record, 'parent_sales_account_id')),
    ...entry('ownerId', linkedId(record, 'owner_id')),
    emails: [],
    phones: phonesOf(record, phones),
    addresses: addressesOf(record, 'other'),
    status: 'active',
  });
}

/** The revenue to send. It has no currency of its own, so it can only be in that of the account. */
function revenueSent(revenue: OrganizationUpdate['annualRevenue'], { settings }: View): Part {
  if (revenue === undefined) return { ok: true, value: {} };
  if (revenue.currency !== undefined && revenue.currency !== settings.defaultCurrency) {
    return invalid('annualRevenue', 'This CRM keeps a revenue without its currency. Give it without one.');
  }
  return wholePart('annualRevenue', 'annual_revenue', revenue.amount);
}

export function organizationSent(given: OrganizationUpdate, view: View, edit: Edit): Outcome<JsonObject> {
  const written = domainToWebsite({ changes: given, clear: edit.clear });
  if (!written.ok) return written;
  const { changes, clear } = written.value;
  return joinParts([
    clearedSent(organizationUnified, clear),
    { ok: true, value: { ...entry('name', changes.name), ...entry('website', changes.website) } },
    idPart('industry', 'industry_type_id', changes.industry),
    revenueSent(changes.annualRevenue, view),
    idPart('parentOrganizationId', 'parent_sales_account_id', changes.parentOrganizationId),
    idPart('ownerId', 'owner_id', changes.ownerId),
    phonesSent(changes.phones, phones),
    addressesSent(changes.addresses),
    customSent(changes.customFields, view),
  ]);
}
