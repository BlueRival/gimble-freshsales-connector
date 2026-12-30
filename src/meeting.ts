// Appointments as unified meetings. Written from these sections of https://developers.freshworks.com/crm/api/:
// #appointments (title, from_date and end_date are mandatory)
// #list_all_appointment (the filter open gives those to come. The filter past is not on the page, see below)
// #update_an_appointment (its sample sends two attendees and gets three back, so an update adds to them and removes
// none: attendees are set on create only)
import type { Meeting, MeetingCreate, MeetingUpdate } from '@gimble/core';
import type { FeatureOf, ObjectHandler } from '@gimble/core/connector';
import { common, createOnly, kept, maxLinks, readOnly, readWrite, required, unreadable } from './features.js';
import { changesTimes, makerSent, meetingJoined, meetingOf, meetingSent } from './map/meeting.js';
import { byFilter } from './pages.js';
import { recordHandlers } from './records.js';

/**
 * `past` gives every appointment, those to come too, the newest first. The filters on the vendor's page give the oldest
 * first and lose some of those that start at the same time, when they are on two pages. `past` lost none in the test
 * account. `open` follows for the day that `past` gives only what its name says. A list then names some twice.
 */
const filters = ['past', 'open'] as const;

const { found: _, ...handlers } = recordHandlers<Meeting, MeetingUpdate>({
  objectType: 'meeting',
  path: 'appointments',
  name: 'appointment',
  // One appointment comes with all of these unasked.
  include: '',
  listInclude: 'creater,targetable,appointment_attendees',
  lister: byFilter(filters),
  needs: ['targetable', 'appointment_attendee_ids'],
  join: meetingJoined,
  joinsLists: true,
  read: meetingOf,
  sent: meetingSent,
  sentAfterCreate: makerSent,
  needsCurrent: changesTimes,
  fields: false,
});

export const meetings = handlers satisfies ObjectHandler<Meeting, MeetingCreate, MeetingUpdate>;

export const meetingFeatures: FeatureOf<'meeting'> = {
  ...common,
  deletion: 'permanent',
  searchFields: [],
  customFields: false,
  maxLinks,
  fields: {
    subject: required,
    body: readWrite,
    bodyHtml: unreadable,
    // The user who made the appointment, which a write cannot set.
    ownerId: readOnly,
    startAt: required,
    endAt: required,
    allDay: kept,
    location: readWrite,
    attendees: createOnly,
    links: required,
  },
};
