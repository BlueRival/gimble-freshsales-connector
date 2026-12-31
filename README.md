# @gimble/freshsales

<img src="https://bluerival.com/oss/gimble/_assets/_mascot/icon_center_300.png" alt="The gimble gibbon" width="180" align="right">

[![Release](https://github.com/BlueRival/gimble-freshsales-connector/actions/workflows/release.yml/badge.svg)](https://github.com/BlueRival/gimble-freshsales-connector/actions/workflows/release.yml)
[![codecov](https://codecov.io/gh/BlueRival/gimble-freshsales-connector/branch/main/graph/badge.svg)](https://codecov.io/gh/BlueRival/gimble-freshsales-connector)
[![Quality Gate Status](https://sonarqube.us/api/project_badges/measure?project=BlueRival_gimble-freshsales-connector&metric=alert_status)](https://sonarqube.us/summary/new_code?id=BlueRival_gimble-freshsales-connector)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/BlueRival/gimble-freshsales-connector/badge)](https://scorecard.dev/viewer/?uri=github.com/BlueRival/gimble-freshsales-connector)
[![Socket Badge](https://badge.socket.dev/npm/package/@gimble/freshsales)](https://badge.socket.dev/npm/package/@gimble/freshsales)

**The Freshsales connector of [gimble](https://github.com/BlueRival/gimble), which puts one interface in front of many CRM systems.**

[Documentation](https://bluerival.com/oss/gimble/crms#freshsales) &middot; [Change log](https://github.com/BlueRival/gimble-freshsales-connector/blob/main/CHANGELOG.md)

<br clear="right">

## Setup

There is no app to register. Each account is linked with the API key of one of its users.

### 1. Install

```sh
npm install @gimble/core @gimble/freshsales @gimble/express @gimble/storage-postgres
```

### 2. Find the API key and the bundle alias

From Freshworks: [Authentication](https://developers.freshworks.com/crm/api/#authentication).

1. In Freshsales, click your profile picture and select **Profile Settings**.
2. Open the **API Settings** tab. It shows the API key, and below it the bundle alias, such as
   `example.myfreshworks.com/crm/sales`.

### 3. Options

`new Freshsales(options)` takes these.

None of them is required.

| Option           | Required | What it is                                                                                      |
| ---------------- | -------- | ----------------------------------------------------------------------------------------------- |
| `defaultVersion` | no       | The version of Freshsales's API for new connections. There is one so far, which is the default. |
| `limits`         | no       | The request limits, in place of the ones under [Request limits](#request-limits).               |
| `timeoutMs`      | no       | How long one try of a request may take, in milliseconds. The default is 30,000.                 |

### 4. Add it to the core

```js
import { createCore } from '@gimble/core';
import { ExpressTransport } from '@gimble/express';
import { Freshsales } from '@gimble/freshsales';
import { PostgresStorage } from '@gimble/storage-postgres';

const core = createCore({
  encryptionKey: process.env.GIMBLE_KEY,
  storage: new PostgresStorage({ url: process.env.DATABASE_URL }),
  transport: new ExpressTransport({
    app,
    publicUrl: 'https://app.example.com/api/crm',
    userId: (request) => request.session.userId,
  }),
  connectors: [new Freshsales()],
});
await core.start();
const freshsales = core.connector('freshsales');
```

### 5. Link an account

Ask the person for the two values, and keep the `id` with your customer:

```js
const made = await freshsales.auth.key.create({ bundleAlias: 'example.myfreshworks.com', apiKey: '...' });
// { ok: true, id: '...' }
```

Then read and write:

```js
const crm = await freshsales.connect(id);
const page = await crm.contacts.list({ pageSize: 50 });
```

What each of these does is in the [README of `@gimble/core`](https://github.com/BlueRival/gimble#readme).

### 6. What your customer does

They copy the two values into your form. The link has the rights of the user whose key it is.

## Request limits

The connector paces requests to the limits of the Free and Growth plans: 400 in a minute and 1,000 in an hour for each
account. The Pro plan allows 2,000 in an hour and the Enterprise plan 5,000. For those, pass both limits:

```js
new Freshsales({
  limits: [
    { kind: 'rate', scope: 'tenant', limit: 400, windowMs: 60_000 },
    { kind: 'rate', scope: 'tenant', limit: 2000, windowMs: 3_600_000 },
  ],
});
```

## Objects

- Users: list, get, and search by email and name. They cannot be changed.
- The `type` of every organization is `company`.
- Organizations (accounts): list, get, create, update, delete, and search by exact name.
  - The domain is that of the website. A domain that is written becomes the website, since Freshsales has one field for
    both.
  - The industry is the id of a choice, whose name is in the field definitions.
  - The number of employees is a range in Freshsales, so it is in `customFields` and not in `employeeCount`.
- Contacts: the same operations, with search by exact email, name or phone number. An email address is required, and the
  last one cannot be removed. A contact has one work and one mobile number, any count of numbers of the kinds home and
  other, and one address. A new number of another kind is refused, because Freshsales would add a label for it to the
  settings of the account. Its organization is its primary account; its other accounts are kept and not read.
- Leads: none. In Freshsales, a lead is a contact in an early lifecycle stage.
- Deals: list, get, create, update, delete, and search by exact name. An amount and an organization are required. A close date
  cannot be cleared, and neither can a probability. A probability is a whole number, and so is the revenue of an organization.
  A closed deal says when it came to its stage. Moving it from Won to Lost gives it a new time.
- Pipelines: list and get, read only.
- Tasks: list, get, create, update and delete. A subject, a due time, an owner and one link are required.
- Meetings (appointments): the same operations. The owner is the user who made the meeting and cannot be set. Attendees
  are contacts or users, and are set when the meeting is created. Freshsales adds the user who makes it to them,
  and the connector does so for a meeting without attendees.
- Calls: create, get and update. Freshsales cannot list or delete them, and Freshsales' reference describes only their
  creation. The text of a call is its note. The outcomes are those the account has for phone calls.
- Freshsales lists tasks and meetings for the user of the API key only: the tasks this user owns and the meetings this
  user attends. The others are read by their id. Use the API key of a user who is part of the work you sync.
- Notes: create, update and delete. The API cannot read a note, so its link is not returned.
- Freshsales loses some of the meetings that start at the same time while it gives a list page by page. The connector
  reads the list from both ends to get them, so a list names most meetings twice: keep one of each id. When more than 30
  meetings start at the same time, some can still be missing.
- Tasks, meetings and notes link to one contact, organization or deal.
- Freshsales keeps a website without `https://`, and a phone number without the characters between its digits. It keeps one
  address, without its kind.
- Every other field, standard or custom, is in `customFields`. The standard ones are read only. The value of a custom
  choice is its text. A lookup can be written when it points to a contact, an organization, a deal or a user.
- A custom number keeps four digits after the point; one with more is refused before it is sent, because Freshsales would
  round it. A custom checkbox is never empty: clearing it unchecks it.
- The exact type of a custom field comes from the forms in the account's settings. With an API key that may not see
  them, a date with a time is given as a date, a web address as text, and a lookup cannot be written.
- A page of a list holds up to 100 organizations, contacts or deals, and up to 25 tasks or meetings. A listed record that lacks some of its fields is read again on its own, one request
  for each.
- Organizations, contacts and deals are listed through the view of all records. The API has no filter by time of change:
  `modifiedSince` reads those three newest first until it meets an older record, and reads all tasks and meetings.
- Deleted records are not listed. A deleted organization, contact or deal can be restored in Freshsales.
- Settings: the currency, when the account has only one.

## Errors

Accounts made before 17 August 2018 answer invalid input with the status for a failure of the server, so this package
returns `unavailable` for it.

## Not yet checked against a Freshsales account

These are inferred from the documentation, or are not stated in it, and no call to the CRM has confirmed them:

- That the lists leave out the tasks and meetings of other users. The test account has one user.
- Whether the limits count for an account or for a user.
- Accounts on the older `freshsales.io` addresses. The sign-in refuses those now.

Home page: https://bluerival.com/oss/gimble/crms#freshsales

## License

Apache License 2.0. If you need a different license, write to oss@bluerival.com and we will discuss the details.

See [LICENSE](https://github.com/BlueRival/gimble-freshsales-connector/blob/main/LICENSE) and [NOTICE](https://github.com/BlueRival/gimble-freshsales-connector/blob/main/NOTICE). Versions up to 0.0.19 keep the MIT license
they were released under.
