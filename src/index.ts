import { type ConnectorVersion, type CrmConnector, UsageError } from '@gimble/core/connector';
import { API_VERSION } from './api.js';
import { auth } from './auth.js';
import { callFeatures, calls } from './call.js';
import { organizations, organizationFeatures } from './organization.js';
import { contactFeatures, contacts } from './contact.js';
import { dealFeatures, deals } from './deal.js';
import { taskFeatures, tasks } from './task.js';
import { meetingFeatures, meetings } from './meeting.js';
import { noteFeatures, notes } from './note.js';
import { fields } from './fields.js';
import { type FreshsalesOptions, Options } from './options.js';
import { pipelineFeatures, pipelines } from './pipeline.js';
import { allowedHosts, displayName, limits } from './profile.js';
import { userFeatures, users } from './user.js';

export type { FreshsalesOptions } from './options.js';

const version: ConnectorVersion = {
  features: {
    user: userFeatures,
    organization: organizationFeatures,
    contact: contactFeatures,
    deal: dealFeatures,
    task: taskFeatures,
    meeting: meetingFeatures,
    call: callFeatures,
    note: noteFeatures,
    pipeline: pipelineFeatures,
  },
  objects: {
    user: users,
    organization: organizations,
    contact: contacts,
    deal: deals,
    pipeline: pipelines,
    task: tasks,
    meeting: meetings,
    call: calls,
    note: notes,
  },
  fields,
};

function checked(given: FreshsalesOptions): Options {
  const parsed = Options.safeParse(given);
  if (parsed.success) return parsed.data;
  const problems = parsed.error.issues.map(({ path, message }) => `${path.join('.') || 'options'}: ${message}`);
  throw new UsageError(`The connector options are not valid. ${problems.join(' ')}`);
}

/** The Freshsales connector, for `connectors` of `createCore`. Options that are wrong throw a `UsageError`. */
export class Freshsales implements CrmConnector {
  readonly name = 'freshsales';
  readonly displayName = displayName;
  readonly allowedHosts = allowedHosts;
  readonly versions = { [API_VERSION]: version };
  readonly defaultVersion: string;
  readonly auth = auth;
  readonly limits: CrmConnector['limits'];
  readonly timeoutMs: number | undefined;

  constructor(options: FreshsalesOptions = {}) {
    const given = checked(options);
    this.defaultVersion = given.defaultVersion ?? API_VERSION;
    this.limits = given.limits ?? limits;
    this.timeoutMs = given.timeoutMs;
  }
}
