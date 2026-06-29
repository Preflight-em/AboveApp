import type { Drone } from '@/types/drone';

export const AIRCRAFT_REGISTRATION_WEIGHT_THRESHOLD_GRAMS = 250;
export const AIRCRAFT_REGISTRATION_REQUIRED_TITLE = 'נדרש מספר כלי';
export const AIRCRAFT_REGISTRATION_REQUIRED_MESSAGE =
  'לכלי במשקל מעל 250 גרם נדרש מספר רישום לפני שמירת הטיסה.';
export const AIRCRAFT_REGISTRATION_NOTICE_MESSAGE =
  'לכלי במשקל מעל 250 גרם נדרש מספר רישום. אפשר להמשיך ולשמור את הכלי, אך יש להשלים את מספר הרישום לפני הטסה.';

export type AircraftRegistrationValidation =
  | { ok: true }
  | {
      ok: false;
      title: string;
      message: string;
      reason: 'missing-registration-for-over-250g';
    };

type AircraftRegistrationFields = Pick<Drone, 'weightGrams' | 'registrationNumber'>;

export function hasAircraftRegistrationNumber(value: unknown): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

export function requiresAircraftRegistration(
  aircraft: Pick<Drone, 'weightGrams'> | null | undefined,
): boolean {
  const weightGrams = aircraft?.weightGrams;
  return (
    typeof weightGrams === 'number' &&
    Number.isFinite(weightGrams) &&
    weightGrams > AIRCRAFT_REGISTRATION_WEIGHT_THRESHOLD_GRAMS
  );
}

export function isMissingRequiredAircraftRegistration(
  aircraft: AircraftRegistrationFields | null | undefined,
): boolean {
  return requiresAircraftRegistration(aircraft) &&
    !hasAircraftRegistrationNumber(aircraft?.registrationNumber);
}

export function getMissingAircraftRegistrationNotice(
  aircraft: AircraftRegistrationFields | null | undefined,
): { title: string; message: string } | null {
  if (!isMissingRequiredAircraftRegistration(aircraft)) return null;
  return {
    title: AIRCRAFT_REGISTRATION_REQUIRED_TITLE,
    message: AIRCRAFT_REGISTRATION_NOTICE_MESSAGE,
  };
}

export function validateAircraftRegistrationForFlight(
  aircraft: AircraftRegistrationFields | null | undefined,
): AircraftRegistrationValidation {
  if (!isMissingRequiredAircraftRegistration(aircraft)) return { ok: true };

  return {
    ok: false,
    title: AIRCRAFT_REGISTRATION_REQUIRED_TITLE,
    message: AIRCRAFT_REGISTRATION_REQUIRED_MESSAGE,
    reason: 'missing-registration-for-over-250g',
  };
}
