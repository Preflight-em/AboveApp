import {
  NO_LICENSE_VALUE,
} from '@/constants/licenseOptions';
import {
  getStartupDestination,
  hasCompatibleRegistrationProfile,
  isRegistrationComplete,
  shouldStartHomeGuidedTour,
} from '../startupRouting';
import type { User } from '@/types/user';

const registeredUser: User = {
  id: 'local-user',
  username: 'pilot',
  firstName: 'אורן',
  lastName: 'בונט',
  name: 'אורן בונט',
  email: 'oren@example.com',
  licenseType: 'מטיסן',
  droneModel: '',
};

describe('startup routing', () => {
  test('new user sees registration first', () => {
    expect(
      getStartupDestination({
        hasCompletedRegistration: false,
        user: null,
        droneCount: 0,
      }),
    ).toBe('registration');
  });

  test('registered user without drone is sent to add drone', () => {
    expect(
      getStartupDestination({
        hasCompletedRegistration: true,
        user: registeredUser,
        droneCount: 0,
      }),
    ).toBe('drone-setup');
  });

  test('registered user with drone sees Home', () => {
    expect(
      getStartupDestination({
        hasCompletedRegistration: true,
        user: registeredUser,
        droneCount: 1,
      }),
    ).toBe('home');
  });

  test('Home guided tour appears only after first drone setup', () => {
    expect(
      shouldStartHomeGuidedTour({
        destination: 'drone-setup',
        hasCompletedHomeGuidedTour: false,
      }),
    ).toBe(false);

    expect(
      shouldStartHomeGuidedTour({
        destination: 'home',
        hasCompletedHomeGuidedTour: false,
      }),
    ).toBe(true);
  });

  test('Home guided tour does not appear again after completion or skip', () => {
    expect(
      shouldStartHomeGuidedTour({
        destination: 'home',
        hasCompletedHomeGuidedTour: true,
      }),
    ).toBe(false);
  });

  test('compatible persisted users are treated as registered', () => {
    const legacyUserWithoutUsername = {
      ...registeredUser,
      username: undefined,
    };

    expect(hasCompatibleRegistrationProfile(legacyUserWithoutUsername)).toBe(true);
    expect(
      isRegistrationComplete({
        hasCompletedRegistration: false,
        user: legacyUserWithoutUsername,
      }),
    ).toBe(true);
  });

  test('registration flag alone does not bypass missing profile data', () => {
    expect(
      getStartupDestination({
        hasCompletedRegistration: true,
        user: null,
        droneCount: 0,
      }),
    ).toBe('registration');
  });

  test('no-license selection is a complete registration profile', () => {
    const noLicenseUser = {
      ...registeredUser,
      licenseType: NO_LICENSE_VALUE,
    };

    expect(hasCompatibleRegistrationProfile(noLicenseUser)).toBe(true);
    expect(
      getStartupDestination({
        hasCompletedRegistration: true,
        user: noLicenseUser,
        droneCount: 0,
      }),
    ).toBe('drone-setup');
  });
});
