import { describe, expect, it } from 'vitest';
import { users } from '../../src/user.js';
import { codeOf, id, paths, run } from './helpers.js';

const people = {
  users: [
    { id: 1, display_name: 'Ada Example', email: 'Ada@example.test', is_active: true },
    { id: 2, display_name: 'Bo Example', email: null, is_active: false },
    { id: 3, name: 'Cy Example' },
  ],
};

describe('users', () => {
  it('gets one user from the list of all', async () => {
    const { ctx, sent } = run([people]);
    const got = await users.get(ctx, id(1));
    expect(got).toMatchObject({ ok: true, value: { id: '1', email: 'Ada@example.test', status: 'active' } });
    expect(paths(sent)).toEqual(['GET selector/owners']);
  });

  it('says not found for a user the list does not hold', async () => {
    expect(codeOf(await users.get(run([people]).ctx, id(9)))).toBe('not_found');
  });

  it('reads a deactivated user as archived, and one that does not say as active', async () => {
    const got = await users.list(run([people]).ctx);
    expect(got.ok && got.value.items.map(({ status }) => status)).toEqual(['active', 'archived', 'active']);
  });

  it.each([
    ['email', ' ada@EXAMPLE.test ', ['1']],
    ['name', ' Cy Example ', ['3']],
    ['email', 'ada', []],
  ] as const)('finds a user by its whole %s: %s', async (field, value, expected) => {
    const got = await users.search(run([people]).ctx, { field, value });
    expect(got.ok && got.value.items.map((user) => user.id)).toEqual(expected);
  });

  it('refuses a search by a field users do not have', async () => {
    const { ctx, sent } = run([]);
    expect(codeOf(await users.search(ctx, { field: 'phone', value: '1' }))).toBe('unsupported');
    expect(sent).toEqual([]);
  });

  it.each(['get', 'search'] as const)('passes on a failure of the list: %s', async (name) => {
    const { ctx } = run([null]);
    const got = await (name === 'get' ? users.get(ctx, id(1)) : users.search(ctx, { field: 'name', value: 'x' }));
    expect(codeOf(got)).toBe('response_invalid');
  });
});
