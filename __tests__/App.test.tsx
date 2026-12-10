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
jest.mock('../components/GoogleMap', () => ({GoogleMap: () => null}));
jest.mock('../components/auth/AuthScreen', () => ({AuthScreen: () => null}));

import App from '../App';

test('renders correctly', async () => {
  await ReactTestRenderer.act(() => {
    ReactTestRenderer.create(<App />);
  });
});
