import {
  AIRCRAFT_REGISTRATION_REQUIRED_TITLE,
  getMissingAircraftRegistrationNotice,
} from '@/utils/aircraftRegistration';
import { isNoLicense } from '@/utils/license';
import type { NewDroneInput } from '@/stores/droneStore';

export type AddDroneNoticeKind = 'no-license' | 'missing-aircraft-registration';

export interface AddDroneNotice {
  kind: AddDroneNoticeKind;
  title: string;
  message: string;
  acknowledgeLabel: string;
}

export const NO_LICENSE_NOTICE_TITLE = 'אין רישיון הטסה';
export const NO_LICENSE_NOTICE_MESSAGE =
  'אפשר להמשיך ולשמור את הכלי, אך יש להשלים רישיון מתאים לפני הטסה לפי דרישות החוק.';

export function getAddDroneSaveNotices(input: {
  droneDraft: Pick<NewDroneInput, 'weightGrams' | 'registrationNumber'>;
  licenseType: string | null | undefined;
}): AddDroneNotice[] {
  const notices: AddDroneNotice[] = [];

  if (isNoLicense(input.licenseType)) {
    notices.push({
      kind: 'no-license',
      title: NO_LICENSE_NOTICE_TITLE,
      message: NO_LICENSE_NOTICE_MESSAGE,
      acknowledgeLabel: 'הבנתי',
    });
  }

  const registrationNotice = getMissingAircraftRegistrationNotice(input.droneDraft);
  if (registrationNotice) {
    notices.push({
      kind: 'missing-aircraft-registration',
      title: AIRCRAFT_REGISTRATION_REQUIRED_TITLE,
      message: registrationNotice.message,
      acknowledgeLabel: 'הבנתי',
    });
  }

  return notices;
}
