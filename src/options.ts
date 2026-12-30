import { LimitRule } from '@gimble/core/connector';
import { z } from 'zod';
import { API_VERSION } from './api.js';

/** The settings of the operator, set once for every account. Each account brings its own API key. */
export const Options = z
  .strictObject({
    defaultVersion: z.enum([API_VERSION]).exactOptional(),
    /** The request limits, in place of the connector's own. For accounts on a plan that allows more. */
    limits: z.array(LimitRule).readonly().exactOptional(),
    /** How long one try of a request may take. The default is 30 seconds. */
    timeoutMs: z.number().int().positive().exactOptional(),
  })
  .readonly();
export type Options = z.infer<typeof Options>;
/** What `new Freshsales()` takes. */
export type FreshsalesOptions = z.input<typeof Options>;
