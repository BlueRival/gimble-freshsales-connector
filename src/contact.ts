// Contacts. Written from these sections of https://developers.freshworks.com/crm/api/:
// #contacts (the related records a contact is read with)
// #forget_a_contact (a hard delete is a call of its own, so a delete can be undone)
import type { Contact, ContactCreate, ContactUpdate } from '@gimble/core';
import type { FeatureOf, ObjectHandler } from '@gimble/core/connector';
import { common, kept, readOnly, readWrite, required, unreadable } from './features.js';
import { contactOf, contactSent } from './map/contact.js';
import { byView } from './pages.js';
import { byPhone } from './phone-search.js';
import { recordHandlers } from './records.js';
import { searchOf } from './search.js';

const names = { objectType: 'contact', path: 'contacts', name: 'contact' } as const;
const { found, ...handlers } = recordHandlers<Contact, ContactUpdate>({
  ...names,
  include: 'owner,sales_accounts,phone_numbers',
  lister: byView(),
  needs: ['custom_field', 'address', 'sales_accounts', 'phone_numbers'],
  read: contactOf,
  sent: contactSent,
  needsCurrent: ({ organizationId, emails, phones }) =>
    [organizationId, emails, phones].some((each) => each !== undefined),
});

const lookup = searchOf({ ...names, searchFields: ['email', 'name'], found });
const phoneSearch = byPhone(found);

export const contacts = {
  ...handlers,
  search: (ctx, query) => (query.field === 'phone' ? phoneSearch(ctx, query) : lookup(ctx, query)),
} satisfies ObjectHandler<Contact, ContactCreate, ContactUpdate>;

export const contactFeatures: FeatureOf<'contact'> = {
  ...common,
  deletion: 'recoverable',
  searchFields: ['email', 'phone', 'name'],
  searchConsistency: 'eventual',
  customFields: true,
  fields: {
    name: readOnly,
    firstName: readWrite,
    lastName: kept,
    title: readWrite,
    // The settings call the field optional, but a contact without an address is refused, also with a phone number.
    emails: required,
    phones: readWrite,
    addresses: readWrite,
    // A contact with organizations must have a primary one, so it can be changed and not emptied.
    organizationId: kept,
    ownerId: readWrite,
    birthday: unreadable,
    status: readOnly,
  },
};
