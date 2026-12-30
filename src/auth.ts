// The check of an API key, written from these sections of https://developers.freshworks.com/crm/api/:
// #authentication (Authorization: Token token=<key>)
// #admin_configuration (selector/owners; no address names the account, so its address is its id)
import { type ConnectorAuth, Credentials, fail, type HttpRequest, SignedIn } from '@gimble/core/connector';
import { bundleAliasOf, urlOf } from './api.js';
import { classify } from './classify.js';
import { apiKey, bundleAlias } from './profile.js';
import { Owners } from './vendor/config.js';

const apply: ConnectorAuth['apply'] = (credentials) => ({
  headers: { authorization: `Token token=${credentials.kind === 'api_key' ? credentials.apiKey : ''}` },
});

const refuse = (path: string, message: string) => fail('validation_failed', message, { issues: [{ path, message }] });

/** The one way to sign in: with the API key of a user, which one call checks. */
export const auth = {
  apply,
  key: {
    fields: [bundleAlias, apiKey],
    signIn: async (ctx, values) => {
      const alias = bundleAliasOf(values[bundleAlias.key] ?? '');
      const given = values[apiKey.key]?.trim() ?? '';
      if (alias === undefined) {
        return refuse(bundleAlias.key, 'Enter the bundle alias, such as example.myfreshworks.com.');
      }
      if (given === '') return refuse(apiKey.key, 'Enter the API key.');
      const credentials = Credentials.parse({ kind: 'api_key', apiKey: given, attributes: { bundleAlias: alias } });
      const request: HttpRequest = {
        method: 'GET',
        url: urlOf(credentials, 'selector/owners'),
        operation: 'setup.verify',
        retrySafe: true,
        auth: 'none',
        ...apply(credentials),
      };
      const got = await ctx.http.json(request, Owners, classify);
      if (!got.ok) return got;
      return { ok: true, value: SignedIn.parse({ credentials, tenant: { tenantId: alias, attributes: {} } }) };
    },
  },
} satisfies ConnectorAuth;
