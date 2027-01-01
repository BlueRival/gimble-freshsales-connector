# Change log

## 0.1.1 - 2027-01-01

- SECURITY.md says that version 0 is strictly for non-production use, and that all our software is used at your own risk and has no warranty.
- SECURITY.md no longer promises a time for an answer or a fix for version 0.

## 0.1.0 - 2026-12-31

- `companies` are now `organizations`, and every name with company in it follows, such as `organizationId`.
- Every organization has the type `company`.
- Needs `@gimble/core` 0.1.

## 0.0.22 - 2026-12-30

- Fixed: a list of meetings could miss some of those that start at the same time.

## 0.0.21 - 2026-12-30

- Lists of companies, contacts and deals have up to 100 records on a page, and `pageSize` is heeded.

## 0.0.20 - 2026-12-30

- Changed: the license is now the Apache License 2.0, which includes a patent grant. It was MIT. Versions up to 0.0.19 keep the MIT license.

## 0.0.19 - 2026-12-30

- Breaking: `Freshsales` replaces the earlier exports, and needs `@gimble/core` 0.0.208 or later.
- Breaking: reports of changes are gone until version 2 of gimble.
- Added: the `limits` option.
- Fixed: the `timeoutMs` option.

## 0.0.18 - 2026-12-29

- README: the section "Status" is gone.

## 0.0.17 - 2026-12-29

- The package now needs `@gimble/core`, the new name of `@gimble/server`. Install `@gimble/core` and change your imports to it.

## 0.0.16 - 2026-12-29

- Contacts: `phones` holds the other phone numbers too, and the search by phone finds them.
- Contacts: a write of `phones` now replaces the other phone numbers, which it left alone before.

## 0.0.15 - 2026-12-28

- Companies have a domain, read from their website and written to it.

## 0.0.14 - 2026-12-28

- Calls can be logged, read by their id and changed.

## 0.0.13 - 2026-12-28

- Contacts can be searched by their work or mobile number.

## 0.0.12 - 2026-12-28

- Closed deals and completed tasks say when that happened.

## 0.0.11 - 2026-12-28

- Users can be read one by one and searched by email and name. They give their email address and whether they are still active.

## 0.0.10 - 2026-12-27

- Fix: the steps for a watch match the words and fields of Freshsales' page.

## 0.0.9 - 2026-12-27

- Fixed: the kind of a contact's email address was always `other`.
- Changed: a contact needs an email address, as Freshsales demands.

## 0.0.8 - 2026-12-27

- Internal: the live test is removed. Every test runs against mocked answers.

## 0.0.7 - 2026-12-27

- Internal: coverage has a floor of 90 percent of each kind, and the number of tests is no longer recorded.

## 0.0.6 - 2026-12-27

- Fixed: a meeting made without attendees is found by `list` and by a sync. Its maker becomes its attendee.

## 0.0.5 - 2026-12-27

- Fixed: a custom date with a time keeps its time, a web address is of the type `url`, and a custom lookup can be written.
- Fixed: a custom number with more than four digits after the point is refused instead of rounded by Freshsales.
- Fixed: clearing a custom checkbox unchecks it instead of failing.

## 0.0.4 - 2026-12-27

- Fixed: the connector works with a real account, where the id of a choice can be a word.
- Fixed: stages with any name are read as won or lost, and a probability is kept when the stage changes.
- Fixed: a duplicate is reported as `duplicate`, and addresses of every kind are taken.

## 0.0.3 - 2026-12-26

- Internal: the install test installs exactly what the lock file names.

## 0.0.2 - 2026-12-26

- Fixed: the README gives a command for the live tests that works. `npm run test:live` takes no package name anymore.

## 0.0.1 - 2026-12-24

- Added: the Freshsales connector of gimble. It is not yet tested against a real Freshsales account.
