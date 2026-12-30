import { describe, expect, it } from 'vitest';
import { auth } from '../../src/auth.js';
import { classify } from '../../src/classify.js';
import { authContext, fakeHttp } from './http.js';

const bundleAlias = 'example.myfreshworks.com';

const owners = { users: [{ id: 1, display_name: 'Ada Example' }] };
const { key } = auth;
const signIn = async (values: Readonly<Record<string, string>>) => {
  const { http, sent } = fakeHttp([owners]);
  return { got: await key.signIn(authContext(http), values), sent };
};

describe('the sign-in with a key', () => {
  it('asks for the bundle alias and the key', () => {
    expect(key.fields.map((field) => field.key)).toEqual(['bundleAlias', 'apiKey']);
  });

  it('checks the key with one call and names the account by its address', async () => {
    const { got, sent } = await signIn({ apiKey: ' key-1 ', bundleAlias });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      url: `https://${bundleAlias}/crm/sales/api/selector/owners`,
      headers: { authorization: 'Token token=key-1' },
      auth: 'none',
    });
    expect(got).toEqual({
      ok: true,
      value: {
        tenant: { tenantId: bundleAlias, attributes: {} },
        credentials: { kind: 'api_key', apiKey: 'key-1', attributes: { bundleAlias } },
      },
    });
  });

  it.each([` https://${bundleAlias}/crm/sales/contacts/1 `, 'Example.MyFreshworks.com', `${bundleAlias}/crm/sales`])(
    'takes the account address "%s"',
    async (typed) => {
      const { got } = await signIn({ apiKey: 'key-1', bundleAlias: typed });
      expect(got.ok && got.value.tenant.tenantId).toBe(bundleAlias);
    },
  );

  it.each([
    '',
    `http://${bundleAlias}`,
    `${bundleAlias}.evil.test`,
    `evil.test/${bundleAlias}`,
    `${bundleAlias}:8443`,
    `user@${bundleAlias}`,
    'myfreshworks.com',
  ])('sends nothing for the account address "%s"', async (typed) => {
    const { got, sent } = await signIn({ apiKey: 'key-1', bundleAlias: typed });
    expect(got.ok ? undefined : got.error.issues?.map(({ path }) => path)).toEqual(['bundleAlias']);
    expect(sent).toEqual([]);
  });

  it('refuses an empty key', async () => {
    const { got, sent } = await signIn({ apiKey: ' ', bundleAlias });
    expect(got.ok ? undefined : got.error.issues?.map(({ path }) => path)).toEqual(['apiKey']);
    expect(sent).toEqual([]);
  });
});

describe('classify', () => {
  const answer = (status: number, headers = {}, bodyText = '') => classify({ status, headers, bodyText });

  it.each([
    [400, 'validation_failed'],
    [401, 'auth_required'],
    [403, 'permission_denied'],
    [404, 'not_found'],
    [422, 'rejected'],
    [302, 'response_invalid'],
    [500, 'unavailable'],
  ])('reads status %i as %s', (status, code) => {
    expect(answer(status)).toMatchObject({ kind: 'error', error: { code, retryable: false } });
  });

  it('waits as long as a 429 asks, and leaves the wait to core when it does not', () => {
    expect(answer(429, { 'retry-after': '7' })).toMatchObject({ kind: 'retry', reason: 'rate_limited', afterMs: 7000 });
    expect(answer(429)).not.toHaveProperty('afterMs');
  });

  it('keeps the text of the CRM for the operator only', () => {
    const got = answer(400, {}, '{"errors":{"code":400,"message":["Email is wrong"]}}');
    expect(got).toMatchObject({ diagnostic: { code: '400', message: 'Email is wrong' } });
    expect(JSON.stringify(got.kind === 'error' && got.error)).not.toContain('Email');
  });
});
