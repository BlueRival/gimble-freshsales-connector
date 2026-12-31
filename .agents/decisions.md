# Decisions about Freshsales

What this connector does where Freshsales leaves a choice, and what is not settled yet. "The contract", "the spec" and section
numbers without a file name mean the documents in https://github.com/BlueRival/gimble/tree/main/.agents.

- Notes: `vendors/freshsales.md`. The vendor's reference is one page with inconsistent samples, so more items than
  usual are unsettled, and this connector is built last.
- API: REST, unversioned. `apiBase` is `https://<bundle alias>/crm/sales/api`.
- Sign-in: `key` only. The vendor documents no OAuth for apps outside its marketplace. Each user has one key, sent as
  `Authorization: Token token=<key>`. The sign-in asks for the API key and `bundleAlias` (the host name shown under
  the key, for example `example.myfreshworks.com`); one call to the owners selector checks it.
  No revoke. A `401` is `auth_required`, and the grant then needs a new
  key.
- One account per sign-in. One key reaches the CRM account named by the bundle alias, and the vendor offers no
  account id endpoint, so `tenant.tenantId` is the bundle alias in lower case.
- allowedHosts: `*.myfreshworks.com` and `*.freshworks.com`. A bundle alias outside them is `validation_failed`.
- Objects:
  - user: the owners selector, the one list of all users. `get` and the search by email or name read that list and pick
    from it. Each user has an email address and `is_active` (seen in an account on 2026-12-28; the reference shows an id
    and a name). A user that is not active is `archived`.
  - organization: `type` is always `company`, the one kind this connector gives. `sales_accounts`. contact: `contacts`; `organizationId` is the entry of `sales_accounts` with `is_primary`. A
    write of it keeps the other links. Those are not read until many to many links exist (roadmap).
  - organization `domain`: read from `website` and written to it by core's `domainToWebsite`. There is no field for a
    description.
  - lead: not declared. The reference has no lead endpoint; a lead is a contact in the stage Lead, where every new contact
    starts. Gimble does not fake leads from contacts with a status.
  - deal: `deals`. `amount` and `currency_id` (code from the currencies selector, cached per tenant); `closeDate` is
    `expected_close`; `organizationId` is `sales_account_id`. `contactIds` is written as the difference against the current
    list (`contacts_added_list`, `contacts_removed_list`), so an update that changes it reads first. How contacts are
    read on a deal is unsettled: they are taken from `contact_ids`, from `contacts` in the deal, or from `contacts`
    beside a single deal.
  - pipeline: the deal pipelines selector and each pipeline's stages. Closed stages carry `choice_type` 4. Only the
    name tells a won stage from a lost one: the word Won or Lost. A closed stage with neither is `response_invalid`,
    never a guess. The default pipeline is the one whose stages `selector/deal_stages` gives. No stage probability.
  - task: `tasks`. The list endpoint needs one filter, so `list` runs the open and the completed filter in turn. A
    task's due is an instant. meeting: `appointments`, the same way; attendees are contacts or users and
    `create_only`, since an update adds to them; `ownerId` is `creater_id`, read only. Each links to one contact,
    organization or deal. note: `notes`, `create`, `update` and `delete` only (the reference has no read). call:
    `phone_calls`, `create`, `get` and `update` only. email: not declared.
- Sync: there is no list without a view and no modified-since filter. `list` uses the view whose name starts with All,
  or for deals the view Recent Deals, which the vendor names for it (unsettled). With `modifiedSince` it sorts by
  `updated_at` descending and stops at the first older record; without, by `created_at` ascending. Tasks and
  appointments have no order to ask for, so all of them are read and the older ones left out. A listed record that
  lacks fields the model needs is read on its own. Records updated while a sync pages can move between pages, so
  `modifiedSince: best_effort`. A page holds what the caller asks for, up to 100 in a view and 25
  in a list of tasks or appointments: Freshsales gives that many when asked for more, with no error (seen in the test
  account). The cursor holds the size, so the pages after count the same. An answer does not name its page, so the
  cursor holds the first record of the page before, and a page that starts with it again repeats the cursor.
- Deletes: `delete` is declared, `recoverable` for contacts, organizations and deals (inferred: the hard delete is a call
  of its own) and `permanent` for the others. `list_deleted` is not declared: the vendor has no deleted-records list.
- Search: the lookup endpoint, exact match on one field: contacts by email and name, organizations and deals by name.
  Contacts by phone go through the filtered search. Website search is not declared (the lookup does not take it). `searchConsistency: eventual` (a guess:
  the docs do not say).
- Concurrency: `optimisticConcurrency: false`. Clearing a field sends `null`, and `false` for a custom checkbox.
- Custom fields: `settings/<entity>/fields`, with the exact type and `lookup_type` from
  `settings/<entity>/forms`; custom ones read from and written to the `custom_field` object with `cf_` keys. The key is the field's `name`. Type mapping: `text` text; `textarea` and `paragraph` textarea; `number` and
  `decimal` number; `checkbox` boolean; `date` date; `date_time` datetime; `dropdown` and `radio` enum and
  `multi_select_dropdown` multi_enum, where the option key of a custom field is the text of the choice, since the
  samples store that, and the option key of a standard field is the choice id; `auto_complete` reference by its
  `lookup_type`, and user for `user`, read only when it names neither; every other type unknown. Several choices are
  joined with semicolons. Standard fields that back no unified field are read only. The number of
  employees is a range, so it stays in `customFields`.
- Money: `amount` in the deal's currency; `base_currency_amount` goes into `customFields`.
- Limits: `rate` 400 per 60 seconds and 1,000 per 3,600 seconds per tenant (the Free and Growth plans; the option
  `limits` replaces them, with 2,000 per hour on Pro and 5,000 on Enterprise). One vendor article says the limit is per account, another
  per user; the defaults assume per account, the stricter reading.
- Errors: `{ errors: { code, message } }`. `400` is `validation_failed`, `401` is `auth_required`, `403` is
  `permission_denied`, `404` is `not_found`, `429` is `rate_limited` (no `Retry-After` is documented, so core's
  backoff applies), `500` is `unavailable`. Accounts created before 2018-08-17 return `500` for validation errors; the
  connector cannot tell those apart, which a README note says.
- Unsettled: whether limits count per account or per user; the older
  `freshsales.io` hosts; whether a free test account exists beyond the trial (14 days; no free plan was listed in December 2026).

- Seen in an account on 2026-12-27:
  - The id of a choice is a number, or a word for a list the account cannot edit (`Task`, a time zone).
  - A stage has `forecast_type` (`Open`, `Closed Won`, `Closed Lost`), in the selectors and beside a deal or a list of
    deals. The outcome comes from it; the name of the stage is used only when it is missing.
  - A stage sent with a probability gets its own probability, so the connector writes the probability in a second update.
    `null` gives the probability of the stage again. `null` as the close date is refused.
  - `annual_revenue` loses its decimals without an error, and a `probability` with decimals is refused. Both are whole.
  - `POST settings/<entity>/forms/<form id>/fields` makes custom fields on contacts, sales accounts and deals too. It takes
    text, paragraph, decimal, dropdown, checkbox, radio, date_time, auto_complete and multi_select_dropdown, and url for
    contacts and accounts. It refused textarea, number, date, email, phone and others.
  - `settings/<entity>/fields` names other types than the forms: a decimal is `number`, a paragraph `textarea`, a
    date_time `date`, a url `text`, and a lookup comes without `lookup_type`. The forms have both. Fields nest in sections
    and in other fields, four levels deep in that account.
  - A custom decimal is rounded to 4 digits after the point without an error, and more than 11 before it are refused.
  - Several choices are one text with semicolons, given back in another order. A list of choices is answered with 200 and
    changes nothing. A custom choice is kept as its text, also with a comma in it.
  - `null` empties a custom field of every type but the checkbox, which refuses it.
  - A url field takes only a web address, with or without `https://`.
  - The lists of tasks and appointments are those of the user of the API key. A task made without `owner_id` is answered
    with its maker as the owner and is in no list until the owner is sent. An appointment is in no list until the user is
    an attendee; Freshsales adds the maker only when others attend, so the connector adds the maker to one without
    attendees. That a second user's records are left out is inferred: the account has one user.
  - The task filters `open` and `completed` together give all tasks; overdue ones are open. The appointment filter
    `complete` gave every appointment, those to come included, and `open` those that have not ended.
  - Appointments come by their start only; `sort` is ignored. Those with the same start change places between pages, so a
    walk of one filter repeats some and loses others, while its count is right. Seen with 120 appointments in groups of 2,
    4, 10 and 30 at one start, on pages of 25 and 10, in the past and to come: `open` then `complete` gave 103 to 120, the
    filter `past`, which is not on the vendor's page, then `open` gave 109 to 120, and `past` then `complete` gave all 120
    in each of 14 walks. `past` holds those to come too and gives the newest first. So a list reads `past`, then
    `complete`, and names most appointments twice. With all 120 at one start no walk gave more than 72.
  - An all-day appointment is kept from 09:00Z on its first day to 18:00Z on its last, whatever its time zone.
  - A duplicate is a 400 whose message holds `is not unique`: a name of an account, an address of a contact.
  - A contact needs an email address: one without, and a write that removes the last one, are refused with `Need to fill
this Email to submit the form.`, also when the contact has a phone number and although the settings and the forms say
    `required: false`. The label of an address is taken in any case and answered as `Work`, `Personal` or `Other`; `null`
    stays empty. Several addresses can be added, changed and removed in one write.
  - A new address sent without an id takes the place of the one address a contact has. An empty list of accounts
    unlinks all of them.
  - Notes cannot be read by id (404). `contacts/<id>/notes` lists those of one contact.
  - Every answer has `per-min-x-ratelimit-limit`, `-remaining` and `-reset`, and `x-ratelimit-limit`, `-remaining` and
    `-reset`: 400 a minute and 5,000 an hour in the trial.
  - The view All Deals exists beside Recent Deals. A page holds 25 records unless `per_page` says otherwise.
  - A duplicate is a `400` with "is not unique" in the message. The other sentences come in any language.
  - The accounts sent for a contact replace the ones it has. The user who makes a meeting becomes an attendee.

- Webhooks are for version 2 of gimble (https://github.com/BlueRival/gimble/issues/80). The connector read them until
  0.0.18, whose `src/changes.ts` holds the working code. How it worked: no API makes a workflow, so an administrator makes two for each object, one for new
  records and one for new or updated ones. The secret of the watch is in the header `X-Gimble-Secret`, and the content is
  one we define. Organizations, contacts and deals only, because only their ids have a documented placeholder. Workflows have
  no trigger for a delete. An update counts only when it changes a field in the conditions of the workflow, so
  `modifiedSince` still finds the others.
- What workflows send, seen in an account on 2026-12-27 with contacts:
  - The address keeps its query, which holds the id of the watch. The id is digits only, and `Content-Type` is
    `application/json`. A request arrives within about 2 seconds.
  - A workflow for new or updated records with "Job title is changed" ran for each update of the job title, and neither
    for the new contact, which had a job title, nor for an update of its last name.
  - A workflow for new records runs once its empty first condition is removed.
  - "is changed" is offered for text, number, checkbox, choice, date, lookup and tags fields.
- Seen in an account on 2026-12-28:
  - `closed_date` of a deal is a date a user can change. `stage_updated_time` is the moment the deal came to its stage, and
    no other change moves it, so `closedAt` of a closed deal is that moment. It is in lists too.
  - `completed_date` of a task is the moment it was completed. A later change keeps it, and reopening the task empties it.
  - The filtered search finds a contact by `mobile_number`, `work_number` or `phone_numbers`. Freshsales keeps a number as
    its digits, with a plus sign when it was given with one, and finds it only in that form, so the search asks for both.
    Two rules must both match. The search by phone asks for the mobile, the work and then the other numbers. The text
    search did not find numbers. An unknown attribute finds every contact, so the hits are checked.
  - The other numbers of a contact are the group `phone_numbers`: `{ id, value, label }`. A get, a list and the lookup give
    it with `include=phone_numbers`; the filtered search never does. A write replaces the group, and a member sent with
    its `id` is kept. A number that comes twice is kept once. A label the account does not have is added to the choices
    of the field in its settings. An account starts with Personal, Home and Other, so a new number is sent as Home or
    Other, one that is there keeps its label, and any other kind is refused.
  - Calls: the reference shows only `POST phone_calls`. `GET` and `PUT phone_calls/{id}` answer too, `DELETE` and every list
    are 404. `conversation_time` and `call_duration` (seconds) are taken. The record goes in `targetable: { id }` with
    `targetable_type`; `targetable_id` is ignored, and the call then belongs to no record. A call without `call_direction`
    is an outgoing one, so `direction` is required. `null` keeps the old duration and outcome. An outcome the account does
    not have is dropped without an error, so the connector checks it. The text is a note beside the call; an empty
    description removes the note.
