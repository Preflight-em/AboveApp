import { NO_LICENSE_VALUE } from '@/constants/licenseOptions';
import {
  getAddDroneSaveNotices,
  NO_LICENSE_NOTICE_MESSAGE,
  NO_LICENSE_NOTICE_TITLE,
} from '../addDroneNotices';
import {
  AIRCRAFT_REGISTRATION_NOTICE_MESSAGE,
  AIRCRAFT_REGISTRATION_REQUIRED_TITLE,
} from '../aircraftRegistration';

describe('getAddDroneSaveNotices', () => {
  test('does not show a registration notice for a light drone without a tail number', () => {
    expect(getAddDroneSaveNotices({
      licenseType: 'מטיסן',
      droneDraft: {
        weightGrams: 249,
        registrationNumber: null,
      },
    })).toEqual([]);
  });

  test('shows the aircraft registration notice for a heavy drone without a tail number', () => {
    expect(getAddDroneSaveNotices({
      licenseType: 'מטיסן',
      droneDraft: {
        weightGrams: 251,
        registrationNumber: '',
      },
    })).toEqual([
      {
        kind: 'missing-aircraft-registration',
        title: AIRCRAFT_REGISTRATION_REQUIRED_TITLE,
        message: AIRCRAFT_REGISTRATION_NOTICE_MESSAGE,
        acknowledgeLabel: 'הבנתי',
      },
    ]);
  });

  test('treats a whitespace-only tail number as missing for a heavy drone', () => {
    expect(getAddDroneSaveNotices({
      licenseType: 'מטיסן',
      droneDraft: {
        weightGrams: 1000,
        registrationNumber: '   ',
      },
    })).toEqual([
      {
        kind: 'missing-aircraft-registration',
        title: AIRCRAFT_REGISTRATION_REQUIRED_TITLE,
        message: AIRCRAFT_REGISTRATION_NOTICE_MESSAGE,
        acknowledgeLabel: 'הבנתי',
      },
    ]);
  });

  test('does not show a registration notice at the 250g threshold', () => {
    expect(getAddDroneSaveNotices({
      licenseType: 'מטיסן',
      droneDraft: {
        weightGrams: 250,
        registrationNumber: '',
      },
    })).toEqual([]);
  });

  test('does not show the missing-registration notice for a heavy drone with a tail number', () => {
    expect(getAddDroneSaveNotices({
      licenseType: 'מטיסן',
      droneDraft: {
        weightGrams: 900,
        registrationNumber: 'IL-12345',
      },
    })).toEqual([]);
  });

  test('shows no-license before missing-registration when both apply', () => {
    expect(getAddDroneSaveNotices({
      licenseType: NO_LICENSE_VALUE,
      droneDraft: {
        weightGrams: 900,
        registrationNumber: null,
      },
    })).toEqual([
      {
        kind: 'no-license',
        title: NO_LICENSE_NOTICE_TITLE,
        message: NO_LICENSE_NOTICE_MESSAGE,
        acknowledgeLabel: 'הבנתי',
      },
      {
        kind: 'missing-aircraft-registration',
        title: AIRCRAFT_REGISTRATION_REQUIRED_TITLE,
        message: AIRCRAFT_REGISTRATION_NOTICE_MESSAGE,
        acknowledgeLabel: 'הבנתי',
      },
    ]);
  });
});
