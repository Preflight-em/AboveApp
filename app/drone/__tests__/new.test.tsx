import React from 'react';
import { Text } from 'react-native';
import { NO_LICENSE_VALUE } from '@/constants/licenseOptions';
import { useDroneStore } from '@/stores/droneStore';
import type { NewDroneInput } from '@/stores/droneStore';
import { useUserStore } from '@/stores/userStore';
import type { Drone } from '@/types/drone';
import {
  AIRCRAFT_REGISTRATION_NOTICE_MESSAGE,
  AIRCRAFT_REGISTRATION_REQUIRED_TITLE,
} from '@/utils/aircraftRegistration';
import {
  NO_LICENSE_NOTICE_MESSAGE,
  NO_LICENSE_NOTICE_TITLE,
} from '@/utils/addDroneNotices';

const mockRouterBack = jest.fn();
const mockRouterReplace = jest.fn();
const mockUseLocalSearchParams = jest.fn(() => ({}));

jest.mock('expo-router', () => ({
  router: {
    back: mockRouterBack,
    replace: mockRouterReplace,
  },
  useLocalSearchParams: () => mockUseLocalSearchParams(),
}));

jest.mock('@expo/vector-icons', () => ({
  Feather: ({ name }: { name: string }) => {
    const { Text: MockText } = require('react-native');
    return <MockText>{name}</MockText>;
  },
}));

jest.mock('@/services/droneSpecs', () => ({
  searchDroneSpecs: jest.fn(async () => [
    {
      modelName: 'DJI Air 3',
      weightGrams: 720,
      source: 'local',
    },
  ]),
}));

const { act, create } = require('react-test-renderer') as {
  act: (callback: () => void | Promise<void>) => void | Promise<void>;
  create: (element: React.ReactElement) => any;
};

const AddDroneScreen = require('../new').default as React.ComponentType;

function setUserLicense(licenseType: string) {
  useUserStore.setState({
    user: {
      id: 'user-1',
      username: 'pilot',
      name: 'Pilot User',
      firstName: 'Pilot',
      lastName: 'User',
      email: 'pilot@example.com',
      licenseType,
      droneModel: '',
      droneWeightGrams: null,
      droneRegistrationNumber: null,
    },
    isLoading: false,
  });
}

async function renderFilledAddDroneScreen(input: {
  addDrone: jest.Mock<Drone, [NewDroneInput]>;
  licenseType: string;
  weightGrams: string;
  registrationNumber?: string;
}) {
  mockUseLocalSearchParams.mockReturnValue({});
  useDroneStore.setState({
    drones: [],
    activeDroneId: null,
    justAdded: false,
    addDrone: input.addDrone,
  });
  setUserLicense(input.licenseType);

  let renderer: any;
  await act(async () => {
    renderer = create(<AddDroneScreen />);
  });

  await act(async () => {
    renderer.root.findByProps({ testID: 'add-drone-name-input' }).props.onChangeText('Main drone');
    renderer.root.findByProps({ testID: 'add-drone-model-select' }).props.onPress();
    await Promise.resolve();
  });

  await act(async () => {
    renderer.root.findByProps({ testID: 'add-drone-model-option' }).props.onPress();
  });

  await act(async () => {
    renderer.root.findByProps({ testID: 'add-drone-weight-input' }).props.onChangeText(input.weightGrams);
    renderer.root
      .findByProps({ testID: 'add-drone-registration-input' })
      .props.onChangeText(input.registrationNumber ?? '');
  });

  return renderer;
}

function expectNotice(renderer: any, title: string, message: string) {
  renderer.root.findByProps({ testID: 'add-drone-notice-dialog' });
  expect(renderer.root.findAllByType(Text).some((node: any) => node.props.children === title)).toBe(true);
  expect(renderer.root.findAllByType(Text).some((node: any) => node.props.children === message)).toBe(true);
}

describe('AddDroneScreen submit notices', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('pressing save with weight above 250g and empty registration shows registration notice before save', async () => {
    const addDrone = jest.fn<Drone, [NewDroneInput]>((drone) => ({
      ...drone,
      id: 'drone-1',
      createdAt: '2026-07-05T00:00:00.000Z',
    }));
    const renderer = await renderFilledAddDroneScreen({
      addDrone,
      licenseType: 'מטיסן',
      weightGrams: '251',
    });

    await act(async () => {
      renderer.root.findByProps({ testID: 'add-drone-save-button' }).props.onPress();
    });

    expectNotice(
      renderer,
      AIRCRAFT_REGISTRATION_REQUIRED_TITLE,
      AIRCRAFT_REGISTRATION_NOTICE_MESSAGE,
    );
    expect(addDrone).not.toHaveBeenCalled();

    await act(async () => {
      renderer.root.findByProps({ testID: 'add-drone-notice-acknowledge' }).props.onPress();
    });

    expect(addDrone).toHaveBeenCalledWith(expect.objectContaining({
      weightGrams: 251,
      registrationNumber: null,
    }));
    await act(async () => {
      renderer.unmount();
    });
  });

  test('shows no-license before missing-registration and saves only after both acknowledgements', async () => {
    const addDrone = jest.fn<Drone, [NewDroneInput]>((drone) => ({
      ...drone,
      id: 'drone-1',
      createdAt: '2026-07-05T00:00:00.000Z',
    }));
    const renderer = await renderFilledAddDroneScreen({
      addDrone,
      licenseType: NO_LICENSE_VALUE,
      weightGrams: '1000',
      registrationNumber: '   ',
    });

    await act(async () => {
      renderer.root.findByProps({ testID: 'add-drone-save-button' }).props.onPress();
    });

    expectNotice(renderer, NO_LICENSE_NOTICE_TITLE, NO_LICENSE_NOTICE_MESSAGE);
    expect(addDrone).not.toHaveBeenCalled();

    await act(async () => {
      renderer.root.findByProps({ testID: 'add-drone-notice-acknowledge' }).props.onPress();
    });

    expectNotice(
      renderer,
      AIRCRAFT_REGISTRATION_REQUIRED_TITLE,
      AIRCRAFT_REGISTRATION_NOTICE_MESSAGE,
    );
    expect(addDrone).not.toHaveBeenCalled();

    await act(async () => {
      renderer.root.findByProps({ testID: 'add-drone-notice-acknowledge' }).props.onPress();
    });

    expect(addDrone).toHaveBeenCalledWith(expect.objectContaining({
      weightGrams: 1000,
      registrationNumber: null,
    }));
    await act(async () => {
      renderer.unmount();
    });
  });
});
