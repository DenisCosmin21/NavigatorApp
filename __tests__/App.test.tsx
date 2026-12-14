/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';

// Native/Firebase modules cannot load in the Jest environment.
jest.mock('../services/firebase', () => ({
  auth: {currentUser: null},
  saveProfile: jest.fn(() => Promise.resolve()),
  rememberDestination: jest.fn(() => Promise.resolve()),
}));
jest.mock('firebase/auth', () => ({
  // Signed-out user: callback gets null, unsubscribe is a no-op.
  onAuthStateChanged: (_auth: unknown, cb: (user: null) => void) => {
    cb(null);
    return () => {};
  },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {getItem: jest.fn(() => Promise.resolve(null)), setItem: jest.fn(() => Promise.resolve())},
}));
jest.mock('@expo/vector-icons', () => ({MaterialCommunityIcons: () => null}));
jest.mock('../components/GoogleMap', () => ({GoogleMap: () => null}));
jest.mock('../components/auth/AuthScreen', () => ({AuthScreen: () => null}));

import App from '../App';

test('renders correctly', async () => {
  // The splash animation runs on timers: fake them, and unmount before the test ends.
  jest.useFakeTimers();
  let tree: ReactTestRenderer.ReactTestRenderer | undefined;
  await ReactTestRenderer.act(() => {
    tree = ReactTestRenderer.create(<App />);
  });
  await ReactTestRenderer.act(() => {
    jest.runOnlyPendingTimers();
  });
  await ReactTestRenderer.act(() => {
    tree?.unmount();
  });
  jest.useRealTimers();
});
