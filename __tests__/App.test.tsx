/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';

// Native/Firebase modules cannot load in the Jest environment.
jest.mock('../services/authService', () => ({
  watchAuthUser: (cb: (user: null) => void) => {
    cb(null);
    return () => {};
  },
  syncUserProfile: jest.fn(() => Promise.resolve()),
}));
jest.mock('../services/preferencesService', () => ({
  shouldShowOnboarding: jest.fn(() => Promise.resolve(false)),
  markOnboardingDone: jest.fn(() => Promise.resolve()),
  pinHomeScreenWidget: jest.fn(() => Promise.resolve('unsupported')),
}));
jest.mock('@expo/vector-icons', () => ({MaterialCommunityIcons: () => null}));
jest.mock('../components/GoogleMap', () => ({GoogleMap: () => null}));
jest.mock('../components/auth/AuthScreen', () => ({AuthScreen: () => null}));

import App from '../App';

test('renders correctly', async () => {
  // The splash animation runs on timers: fake them, and unmount before the test ends.
  jest.useFakeTimers();
  let tree: ReactTestRenderer.ReactTestRenderer | undefined;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<App />);
    await Promise.resolve();
  });
  await ReactTestRenderer.act(() => {
    jest.runOnlyPendingTimers();
  });
  await ReactTestRenderer.act(() => {
    tree?.unmount();
  });
  jest.useRealTimers();
});
