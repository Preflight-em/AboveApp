import {
  NO_LICENSE_VALUE,
} from '@/constants/licenseOptions';
import {
  ADD_DRONE_ROUTE,
  getStartupDestination,
  hasCompatibleRegistrationProfile,
  HOME_ROUTE,
  isRegistrationComplete,
  ONBOARDING_SETUP_ROUTE,
  resolveStartupRedirect,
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

describe('startup redirect guard', () => {
  test('missing-registration user is sent to setup', () => {
    expect(
      resolveStartupRedirect({ destination: 'registration', pathname: HOME_ROUTE }),
    ).toBe(ONBOARDING_SETUP_ROUTE);
  });

  test('missing-registration user already on setup is not redirected (no loop)', () => {
    expect(
      resolveStartupRedirect({
        destination: 'registration',
        pathname: ONBOARDING_SETUP_ROUTE,
      }),
    ).toBeNull();
  });

  test('registered user without drones is sent to add drone', () => {
    expect(
      resolveStartupRedirect({ destination: 'drone-setup', pathname: HOME_ROUTE }),
    ).toBe(`${ADD_DRONE_ROUTE}?source=setup`);
  });

  test('drone-setup user already on /drone/new is not redirected (no loop)', () => {
    expect(
      resolveStartupRedirect({ destination: 'drone-setup', pathname: ADD_DRONE_ROUTE }),
    ).toBeNull();
  });

  test('fully set up user stays on Home during startup', () => {
    expect(
      resolveStartupRedirect({ destination: 'home', pathname: HOME_ROUTE }),
    ).toBeNull();
  });

  test('fully set up user may navigate to Add Drone manually', () => {
    expect(
      resolveStartupRedirect({ destination: 'home', pathname: ADD_DRONE_ROUTE }),
    ).toBeNull();
  });

  test('fully set up user may navigate to Edit Drone manually', () => {
    // usePathname() strips the ?id=… query, so an edit route arrives as
    // ADD_DRONE_ROUTE — it must still be allowed.
    expect(
      resolveStartupRedirect({ destination: 'home', pathname: ADD_DRONE_ROUTE }),
    ).toBeNull();
  });

  test('fully set up user is allowed on other app routes', () => {
    for (const pathname of ['/profile', '/flight/analysis', '/history', '/drone/manage']) {
      expect(resolveStartupRedirect({ destination: 'home', pathname })).toBeNull();
    }
  });

  test('fully set up user stranded on setup is rescued to Home', () => {
    expect(
      resolveStartupRedirect({ destination: 'home', pathname: ONBOARDING_SETUP_ROUTE }),
    ).toBe(HOME_ROUTE);
  });

  test('no redirect loop occurs from /drone/new for any destination', () => {
    // Whatever the destination, landing on /drone/new must not bounce the user
    // straight back off it on the next guard pass.
    expect(
      resolveStartupRedirect({ destination: 'drone-setup', pathname: ADD_DRONE_ROUTE }),
    ).toBeNull();
    expect(
      resolveStartupRedirect({ destination: 'home', pathname: ADD_DRONE_ROUTE }),
    ).toBeNull();
  });
});
