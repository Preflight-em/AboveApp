// Mock the native AsyncStorage module for tests. Zustand's `persist` middleware
// imports AsyncStorage at module load, so any test that touches a persisted
// store (e.g. droneStore) needs this. Uses the package's official Jest mock.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
