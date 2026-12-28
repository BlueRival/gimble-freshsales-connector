import { PhoneNumber, RemoteId } from '@gimble/server';
import { describe, expect, it } from 'vitest';
import { contactPhonesOf, contactPhonesSent } from '../../src/map/contact-phones.js';

const phone = (number: string, kind: string) => PhoneNumber.parse({ number, kind, primary: kind === 'work' });
const group = [
  { id: 1, value: '+15550103', label: 'Home' },
  { id: 2, value: '+15550104', label: 'Personal' },
  { id: 3, value: '+15550105', label: 'fax' },
  { id: 4, value: '+15550106', label: null },
];
const record = { id: RemoteId.parse('9'), work_number: '+15550101', mobile_number: null, phone_numbers: group };

describe('the numbers of a contact', () => {
  it('are the work and mobile number, then the others with the kind their label names', () => {
    const kinds = contactPhonesOf(record).map(({ number, kind, primary }) => [number, kind, primary]);
    expect(kinds).toEqual([
      ['+15550101', 'work', true],
      ['+15550103', 'home', false],
      ['+15550104', 'other', false],
      ['+15550105', 'fax', false],
      ['+15550106', 'other', false],
    ]);
  });

  it('go back as they were read, with their ids and labels', () => {
    const sent = contactPhonesSent(contactPhonesOf(record), record);
    expect(sent).toEqual({ ok: true, value: { work_number: '+15550101', mobile_number: null, phone_numbers: group } });
  });

  it('replace all the contact has, with the labels every account starts with', () => {
    const phones = [phone('1', 'mobile'), phone('2', 'home'), phone('3', 'other')];
    const others = [
      { value: '2', label: 'Home' },
      { value: '3', label: 'Other' },
    ];
    expect(contactPhonesSent(phones, record)).toEqual({
      ok: true,
      value: { work_number: null, mobile_number: '1', phone_numbers: others },
    });
    const none = { work_number: null, mobile_number: null, phone_numbers: [] };
    expect(contactPhonesSent([], record)).toEqual({ ok: true, value: none });
  });

  it.each([[[phone('1', 'fax')]], [[phone('1', 'work'), phone('2', 'work')]]])(
    'are refused when a new label would be needed: %#',
    (phones) => {
      expect(contactPhonesSent(phones, record)).toMatchObject({ ok: false, error: { issues: [{ path: 'phones' }] } });
    },
  );
});
