import {
  AIRCRAFT_REGISTRATION_NOTICE_MESSAGE,
  AIRCRAFT_REGISTRATION_REQUIRED_MESSAGE,
  AIRCRAFT_REGISTRATION_REQUIRED_TITLE,
  getMissingAircraftRegistrationNotice,
  isMissingRequiredAircraftRegistration,
  requiresAircraftRegistration,
  validateAircraftRegistrationForFlight,
} from '../aircraftRegistration';

describe('requiresAircraftRegistration', () => {
  test('requires registration only above the 250g threshold', () => {
    expect(requiresAircraftRegistration({ weightGrams: 251 })).toBe(true);
    expect(requiresAircraftRegistration({ weightGrams: 250 })).toBe(false);
    expect(requiresAircraftRegistration({ weightGrams: 249 })).toBe(false);
    expect(requiresAircraftRegistration(null)).toBe(false);
  });

  test('detects missing required registration numbers', () => {
    expect(isMissingRequiredAircraftRegistration({
      weightGrams: 251,
      registrationNumber: ' ',
    })).toBe(true);
    expect(isMissingRequiredAircraftRegistration({
      weightGrams: 251,
      registrationNumber: 'IL-12345',
    })).toBe(false);
  });

  test('builds a non-blocking Add Drone notice for heavy aircraft without registration', () => {
    expect(getMissingAircraftRegistrationNotice({
      weightGrams: 251,
      registrationNumber: null,
    })).toEqual({
      title: AIRCRAFT_REGISTRATION_REQUIRED_TITLE,
      message: AIRCRAFT_REGISTRATION_NOTICE_MESSAGE,
    });

    expect(getMissingAircraftRegistrationNotice({
      weightGrams: 251,
      registrationNumber: 'IL-12345',
    })).toBeNull();
  });
});

describe('validateAircraftRegistrationForFlight', () => {
  test('blocks aircraft above 250g when the registration number is missing', () => {
    expect(validateAircraftRegistrationForFlight({
      weightGrams: 251,
      registrationNumber: null,
    })).toEqual({
      ok: false,
      title: AIRCRAFT_REGISTRATION_REQUIRED_TITLE,
      message: AIRCRAFT_REGISTRATION_REQUIRED_MESSAGE,
      reason: 'missing-registration-for-over-250g',
    });

    expect(validateAircraftRegistrationForFlight({
      weightGrams: 900,
      registrationNumber: '   ',
    }).ok).toBe(false);
  });

  test('allows aircraft above 250g when the registration number exists', () => {
    expect(validateAircraftRegistrationForFlight({
      weightGrams: 251,
      registrationNumber: 'IL-12345',
    })).toEqual({ ok: true });
  });

  test('does not require a registration number for aircraft at or below 250g', () => {
    expect(validateAircraftRegistrationForFlight({
      weightGrams: 250,
      registrationNumber: null,
    })).toEqual({ ok: true });

    expect(validateAircraftRegistrationForFlight({
      weightGrams: 249,
      registrationNumber: '',
    })).toEqual({ ok: true });
  });

  test('does not block when no aircraft profile is available', () => {
    expect(validateAircraftRegistrationForFlight(null)).toEqual({ ok: true });
  });
});
