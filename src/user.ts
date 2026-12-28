// Users can only be read, from the one list that holds them all. Written from this section of
// https://developers.freshworks.com/crm/api/:
// #admin_configuration (selector/owners: all users; an account answers with email and is_active for each)
import { type Page, type RemoteId, type SearchQuery, User } from '@gimble/server';
import {
  type CallContext,
  fail,
  type FeatureOf,
  normalizeEmail,
  normalizeName,
  type ObjectHandler,
  type Outcome,
} from '@gimble/server/connector';
import { readOnly, unreadable } from './features.js';
import { answerOf, notFound, request } from './request.js';
import { type Owner, Owners } from './vendor/config.js';

const searchFields = ['email', 'name'] as const;

export const userOf = ({ id, display_name: shown, name, email, is_active: active }: Owner): User =>
  User.parse({
    id,
    customFields: {},
    name: [shown, name].find((each) => each && each.trim() !== '') ?? id,
    ...(email ? { email } : {}),
    status: active === false ? 'archived' : 'active',
  });

async function every(ctx: CallContext, operation: string): Promise<Outcome<readonly User[]>> {
  const got = await answerOf(ctx, request(ctx, `user.${operation}`, 'selector/owners'), Owners);
  return got.ok ? { ok: true, value: got.value.users.map(userOf) } : got;
}

async function list(ctx: CallContext): Promise<Outcome<Page<User>>> {
  const items = await every(ctx, 'list');
  return items.ok ? { ok: true, value: { items: items.value } } : items;
}

async function get(ctx: CallContext, id: RemoteId): Promise<Outcome<User>> {
  const items = await every(ctx, 'get');
  if (!items.ok) return items;
  const found = items.value.find((user) => user.id === id);
  return found === undefined ? notFound() : { ok: true, value: found };
}

const matches: Partial<Record<SearchQuery['field'], (user: User, value: string) => boolean>> = {
  email: ({ email }, value) => email !== undefined && normalizeEmail(email) === normalizeEmail(value),
  name: ({ name }, value) => normalizeName(name) === normalizeName(value),
};

async function search(ctx: CallContext, { field, value }: SearchQuery): Promise<Outcome<Page<User>>> {
  const match = matches[field];
  if (match === undefined) return fail('unsupported', `This CRM searches a user by ${searchFields.join(' or ')} only.`);
  const items = await every(ctx, 'search');
  return items.ok ? { ok: true, value: { items: items.value.filter((user) => match(user, value)) } } : items;
}

export const users = { list, get, search } satisfies ObjectHandler<User, never, never>;

export const userFeatures: FeatureOf<'user'> = {
  modifiedSince: 'none',
  searchFields,
  searchConsistency: 'immediate',
  customFields: false,
  optimisticConcurrency: false,
  fields: {
    name: readOnly,
    firstName: unreadable,
    lastName: unreadable,
    email: readOnly,
    status: readOnly,
    timeZone: unreadable,
  },
};
