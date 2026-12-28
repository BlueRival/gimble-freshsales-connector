// The shapes of the settings of an account, from these sections of https://developers.freshworks.com/crm/api/:
// #admin_configuration (the selectors and what each gives: an id, a name, a currency code, deal_pipeline_id)
// #list_all_deal_fields (fields with choices; choice_type is 4 for the stages that close a deal)
// #lookup_field (lookup_type)
// #list_all_fields_in_custom_modules (GET settings/:entity_type/forms; it answers for contacts, accounts and deals too)
import { z } from 'zod';
import { Id } from './record.js';

export const Owners = z.looseObject({
  users: z.array(
    z.looseObject({
      id: Id,
      display_name: z.string().nullish(),
      name: z.string().nullish(),
      email: z.string().nullish(),
      is_active: z.boolean().nullish(),
    }),
  ),
});
export type Owner = z.infer<typeof Owners>['users'][number];

export const Currencies = z.looseObject({
  currencies: z.array(z.looseObject({ id: Id, currency_code: z.string(), is_active: z.boolean().nullish() })),
});
export type Currency = z.infer<typeof Currencies>['currencies'][number];

export const VendorPipelines = z.looseObject({
  deal_pipelines: z.array(z.looseObject({ id: Id, name: z.string().nullish() })),
});
export type VendorPipeline = z.infer<typeof VendorPipelines>['deal_pipelines'][number];

export const VendorStages = z.looseObject({
  deal_stages: z.array(
    z.looseObject({
      id: Id,
      name: z.string().nullish(),
      deal_pipeline_id: Id.nullish(),
      /** `Open`, `Closed Won` or `Closed Lost`. */
      forecast_type: z.string().nullish(),
    }),
  ),
});
export type VendorStage = z.infer<typeof VendorStages>['deal_stages'][number];

/** A number for a choice an account can edit, and a word such as `Task` or a time zone for one it cannot. */
const ChoiceId = z.union([z.number(), z.string().min(1)]).transform(String);

const Choice = z.looseObject({
  id: ChoiceId,
  value: z.string().nullish(),
  choice_type: z.number().nullish(),
  is_active: z.boolean().nullish(),
});

export const VendorField = z.looseObject({
  name: z.string().min(1),
  label: z.string().nullish(),
  type: z.string().nullish(),
  /** Whether the field comes with the product. */
  default: z.boolean().nullish(),
  required: z.boolean().nullish(),
  choices: z.array(Choice).nullish(),
  lookup_type: z.string().nullish(),
});
export type VendorField = z.infer<typeof VendorField>;

export const VendorFields = z.looseObject({ fields: z.array(VendorField) });

/** A field as a form holds it, with its exact type. A section, or a choice with fields of its own, holds others. */
export const FormField = z.looseObject({
  name: z.string().min(1),
  type: z.string().nullish(),
  field_options: z.looseObject({ lookup_type: z.string().nullish() }).nullish(),
  fields: z.array(z.json()).nullish(),
});
export type FormField = z.infer<typeof FormField>;
export const Forms = z.looseObject({ forms: z.array(z.looseObject({ fields: z.array(z.json()).nullish() })) });
export type Forms = z.infer<typeof Forms>;
