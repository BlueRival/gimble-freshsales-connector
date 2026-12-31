// Field definitions and the settings of the account, written from these sections of
// https://developers.freshworks.com/crm/api/:
// #list_all_contact_fields, #list_all_account_fields and #list_all_deal_fields
// #list_all_fields_in_custom_modules (settings/:entity_type/forms, for the exact type and the target of a lookup)
// #admin_configuration (selector/currencies: an id and the currency code; the outcomes of each type of activity)
// No address names the main currency of an account, so it is known only when the account has one currency.
import type { FieldDefinition, Page } from '@gimble/core';
import { type FieldsContext, fail, type FieldsHandler, type Outcome, TenantSettings } from '@gimble/core/connector';
import { callUnified } from './map/call.js';
import { organizationUnified } from './map/organization.js';
import { contactUnified } from './map/contact.js';
import { dealUnified } from './map/deal.js';
import { definitionOf, withExactTypes } from './map/fields.js';
import { answerOf, request } from './request.js';
import { readStages } from './stages.js';
import { ActivityOutcomes, ActivityTypes } from './vendor/call.js';
import { Currencies, type Currency, Forms, type VendorField, VendorFields } from './vendor/config.js';

const sources = {
  organization: { path: 'sales_accounts', unified: organizationUnified },
  contact: { path: 'contacts', unified: contactUnified },
  deal: { path: 'deals', unified: dealUnified },
} as const;
const hasSource = (type: string): type is keyof typeof sources => Object.hasOwn(sources, type);
/** The objects of this connector that have no fields to list. */
const without: ReadonlySet<string> = new Set(['user', 'pipeline', 'task', 'meeting', 'note']);

async function currenciesOf(ctx: FieldsContext, operation: string): Promise<Outcome<readonly Currency[]>> {
  const got = await answerOf(ctx, request(ctx, operation, 'selector/currencies'), Currencies);
  return got.ok ? { ok: true, value: got.value.currencies } : got;
}

type Choices = NonNullable<VendorField['choices']>;

/** The choices of the currency, the pipeline and the stage of a deal, over all pipelines. */
async function dealChoices(ctx: FieldsContext): Promise<Outcome<Readonly<Record<string, Choices>>>> {
  const currencies = await currenciesOf(ctx, 'fields.deal');
  if (!currencies.ok) return currencies;
  const staged = await readStages(ctx, 'fields.deal');
  if (!staged.ok) return staged;
  return {
    ok: true,
    value: {
      currency_id: currencies.value.map(({ id, currency_code: value, is_active }) => ({ id, value, is_active })),
      deal_pipeline_id: staged.value.map(({ pipeline: { id, name } }) => ({ id, value: name })),
      deal_stage_id: staged.value.flatMap(({ stages }) => stages.map(({ id, name }) => ({ id, value: name }))),
    },
  };
}

/** The fields of a deal, with every choice of its currency, pipeline and stage, which mapping a deal needs. */
async function withChoices(
  ctx: FieldsContext,
  fields: readonly VendorField[],
): Promise<Outcome<readonly VendorField[]>> {
  const choices = await dealChoices(ctx);
  if (!choices.ok) return choices;
  const own = Object.entries(choices.value).map(([name, listed]): VendorField => {
    const field = fields.find((each) => each.name === name);
    return { label: name, ...field, name, type: 'dropdown', default: true, choices: listed };
  });
  return { ok: true, value: [...fields.filter(({ name }) => !Object.hasOwn(choices.value, name)), ...own] };
}

/** The fields with their exact types. An API key that may not see the forms gets the types of the list. */
async function exactFields(
  ctx: FieldsContext,
  objectType: keyof typeof sources,
  fields: readonly VendorField[],
): Promise<Outcome<readonly VendorField[]>> {
  const sent = request(ctx, `fields.${objectType}`, `settings/${sources[objectType].path}/forms`);
  const got = await answerOf(ctx, sent, Forms);
  if (got.ok) return { ok: true, value: withExactTypes(fields, got.value) };
  return got.error.code === 'permission_denied' ? { ok: true, value: fields } : got;
}

async function fieldsOf(ctx: FieldsContext, objectType: keyof typeof sources): Promise<Outcome<Page<FieldDefinition>>> {
  const { path, unified } = sources[objectType];
  const sent = request(ctx, `fields.${objectType}`, `settings/${path}/fields`);
  const got = await answerOf(ctx, sent, VendorFields);
  if (!got.ok) return got;
  const typed = await exactFields(ctx, objectType, got.value.fields);
  if (!typed.ok) return typed;
  const listed = typed.value;
  const every = objectType === 'deal' ? await withChoices(ctx, listed) : { ok: true as const, value: listed };
  if (!every.ok) return every;
  return { ok: true, value: { items: every.value.map((field) => definitionOf(objectType, field, unified)) } };
}

/** The outcomes an account has for calls, as the one field of a call. */
async function callFields(ctx: FieldsContext): Promise<Outcome<Page<FieldDefinition>>> {
  const types = await answerOf(ctx, request(ctx, 'fields.call', 'selector/sales_activity_types'), ActivityTypes);
  if (!types.ok) return types;
  const phone = types.value.sales_activity_types.find(({ internal_name: name }) => name === 'phone')?.id;
  const sent = request(ctx, 'fields.call', 'selector/sales_activity_outcomes');
  const outcomes = await answerOf(ctx, sent, ActivityOutcomes);
  if (!outcomes.ok) return outcomes;
  const choices = outcomes.value.sales_activity_outcomes
    .filter(({ sales_activity_type_id: type }) => phone !== undefined && type === phone)
    .map(({ id, name }) => ({ id, value: name }));
  const field: VendorField = { name: 'outcome_id', label: 'Outcome', type: 'dropdown', default: true, choices };
  return { ok: true, value: { items: [definitionOf('call', field, callUnified)] } };
}

export const fields = {
  list: async (ctx, objectType) => {
    if (hasSource(objectType)) return fieldsOf(ctx, objectType);
    if (objectType === 'call') return callFields(ctx);
    if (without.has(objectType)) return { ok: true, value: { items: [] } };
    return fail('unsupported', `This connection has no fields for ${objectType}.`);
  },
  settings: async (ctx) => {
    const got = await currenciesOf(ctx, 'settings');
    if (!got.ok) return got;
    const active = got.value.filter((currency) => currency.is_active !== false);
    const [only, another] = active;
    const main = only !== undefined && another === undefined ? { defaultCurrency: only.currency_code } : {};
    return { ok: true, value: TenantSettings.parse({ ...main, multiCurrency: active.length > 1 }) };
  },
} satisfies FieldsHandler;
