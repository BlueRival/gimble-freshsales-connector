// The facts about Freshsales that do not depend on the options, from:
// https://developers.freshworks.com/crm/api/#authentication (one API key for each user)
// https://crmsupport.freshworks.com/support/solutions/articles/50000010025 (the limits by plan)
import type { InputField, LimitRule } from '@gimble/core/connector';

const minuteMs = 60 * 1000;

export const displayName = 'Freshsales';

/** What to ask a person who signs in with a key. */
export const bundleAlias: InputField = {
  key: 'bundleAlias',
  label: 'Bundle alias',
  help: 'Shown below the API key in Freshsales, such as example.myfreshworks.com.',
  type: 'text',
  required: true,
};

export const apiKey: InputField = {
  key: 'apiKey',
  label: 'API key',
  help: 'In Freshsales, click your profile picture, then Profile Settings, then the API Settings tab.',
  type: 'secret',
  required: true,
};

/** The hosts that credentials go to. */
export const allowedHosts = ['*.myfreshworks.com', '*.freshworks.com'] as const;

/**
 * The limits of the lowest plans. The option `limits` replaces them.
 */
export const limits: readonly LimitRule[] = [
  { kind: 'rate', scope: 'tenant', limit: 400, windowMs: minuteMs },
  { kind: 'rate', scope: 'tenant', limit: 1000, windowMs: 60 * minuteMs },
];
