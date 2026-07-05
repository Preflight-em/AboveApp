import {
  AIRCRAFT_REGISTRATION_NOTICE_MESSAGE,
  AIRCRAFT_REGISTRATION_REQUIRED_TITLE,
} from '@/utils/aircraftRegistration';
import {
  NO_LICENSE_NOTICE_MESSAGE,
  NO_LICENSE_NOTICE_TITLE,
} from '@/utils/addDroneNotices';
import { NO_LICENSE_VALUE } from '@/constants/licenseOptions';
import { submitAddDroneForm, type AddDroneFormData } from '../addDroneSubmit';

const baseForm: AddDroneFormData = {
  name: 'Main drone',
  makeModel: 'DJI Air 3',
  weightGrams: '251',
  registrationNumber: '',
};

describe('submitAddDroneForm', () => {
  test('triggers the registration notice before saving for a heavy drone without a tail number', () => {
    const saveDrone = jest.fn();
    const showNotices = jest.fn();

    const result = submitAddDroneForm({
      form: baseForm,
      isEditing: false,
      licenseType: 'מטיסן',
      saveDrone,
      showNotices,
    });

    expect(result.status).toBe('notices');
    expect(showNotices).toHaveBeenCalledTimes(1);
    expect(showNotices.mock.calls[0][0]).toEqual([
      {
        kind: 'missing-aircraft-registration',
        title: AIRCRAFT_REGISTRATION_REQUIRED_TITLE,
        message: AIRCRAFT_REGISTRATION_NOTICE_MESSAGE,
        acknowledgeLabel: 'הבנתי',
      },
    ]);
    expect(saveDrone).not.toHaveBeenCalled();

    showNotices.mock.calls[0][1]();
    expect(saveDrone).toHaveBeenCalledWith({
      name: 'Main drone',
      manufacturer: 'DJI',
      model: 'Air 3',
      weightGrams: 251,
      registrationNumber: null,
    });
  });

  test('saves directly without the missing-registration notice for a heavy drone with a tail number', () => {
    const saveDrone = jest.fn();
    const showNotices = jest.fn();

    const result = submitAddDroneForm({
      form: {
        ...baseForm,
        weightGrams: '1000',
        registrationNumber: ' IL-12345 ',
      },
      isEditing: false,
      licenseType: 'מטיסן',
      saveDrone,
      showNotices,
    });

    expect(result.status).toBe('saved');
    expect(showNotices).not.toHaveBeenCalled();
    expect(saveDrone).toHaveBeenCalledWith({
      name: 'Main drone',
      manufacturer: 'DJI',
      model: 'Air 3',
      weightGrams: 1000,
      registrationNumber: 'IL-12345',
    });
  });

  test('passes no-license before missing-registration when both apply', () => {
    const saveDrone = jest.fn();
    const showNotices = jest.fn();

    const result = submitAddDroneForm({
      form: {
        ...baseForm,
        weightGrams: '1000',
        registrationNumber: '   ',
      },
      isEditing: false,
      licenseType: NO_LICENSE_VALUE,
      saveDrone,
      showNotices,
    });

    expect(result.status).toBe('notices');
    expect(showNotices.mock.calls[0][0]).toEqual([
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
    expect(saveDrone).not.toHaveBeenCalled();
  });
});
