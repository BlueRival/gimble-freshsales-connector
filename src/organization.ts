// Accounts as unified organizations. Written from these sections of https://developers.freshworks.com/crm/api/:
// #accounts (the related records an account is read with)
// #forget_account (a hard delete is a call of its own, so a delete can be undone)
import type { Organization, OrganizationCreate, OrganizationUpdate } from '@gimble/core';
import type { FeatureOf, ObjectHandler } from '@gimble/core/connector';
import { common, createOnly, readOnly, readWrite, required, unreadable } from './features.js';
import { organizationOf, organizationSent } from './map/organization.js';
import { byView } from './pages.js';
import { recordHandlers } from './records.js';
import { searchOf } from './search.js';

const names = { objectType: 'organization', path: 'sales_accounts', name: 'sales_account' } as const;
const { found, ...handlers } = recordHandlers<Organization, OrganizationUpdate>({
  ...names,
  include: 'owner,industry_type',
  lister: byView(),
  needs: ['custom_field', 'address'],
  read: organizationOf,
  sent: organizationSent,
});

export const organizations = {
  ...handlers,
  search: searchOf({ ...names, searchFields: ['name'], found }),
} satisfies ObjectHandler<Organization, OrganizationCreate, OrganizationUpdate>;

export const organizationFeatures: FeatureOf<'organization'> = {
  types: [{ key: 'company', label: 'Company' }],
  ...common,
  deletion: 'recoverable',
  searchFields: ['name'],
  searchConsistency: 'eventual',
  customFields: true,
  fields: {
    type: createOnly,
    name: required,
    // Freshsales has no field for the domain. It is read from the website and written to it.
    domain: { ...readWrite, writtenThrough: 'website' },
    website: readWrite,
    industry: readWrite,
    description: unreadable,
    employeeCount: unreadable,
    annualRevenue: readWrite,
    emails: unreadable,
    phones: readWrite,
    addresses: readWrite,
    parentOrganizationId: readWrite,
    ownerId: readWrite,
    status: readOnly,
  },
};
