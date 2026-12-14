import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {set} from 'firebase/database';

import type {
  AuthSessionTokensDto,
  AuthUserDto,
  UnsubscribeFn,
} from '../dtos';
import {firebaseAuth, userDbRef} from './firebaseClient';

function mapUser(user: User | null): AuthUserDto | null {
  if (!user) {
    return null;
  }
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
  };
}

export function getCurrentAuthUser(): AuthUserDto | null {
  return mapUser(firebaseAuth.currentUser);
}

export async function getCurrentIdToken(): Promise<string | null> {
  const user = firebaseAuth.currentUser;
  if (!user) {
    return null;
  }
  return user.getIdToken();
}

export async function getCurrentSessionTokens(
  expectedUid: string,
): Promise<AuthSessionTokensDto | null> {
  const user = firebaseAuth.currentUser;
  if (!user || user.uid !== expectedUid) {
    return null;
  }
  return {
    uid: user.uid,
    idToken: await user.getIdToken(),
    refreshToken: user.refreshToken,
  };
}

export function subscribeAuthState(
  callback: (user: AuthUserDto | null) => void,
): UnsubscribeFn {
  return onAuthStateChanged(firebaseAuth, user => {
    callback(mapUser(user));
  });
}

export async function signInWithEmail(
  email: string,
  password: string,
): Promise<AuthUserDto> {
  const credential = await signInWithEmailAndPassword(
    firebaseAuth,
    email,
    password,
  );
  return {
    uid: credential.user.uid,
    email: credential.user.email,
    displayName: credential.user.displayName,
  };
}

export async function createAccountWithEmail(
  email: string,
  password: string,
): Promise<User> {
  const credential = await createUserWithEmailAndPassword(
    firebaseAuth,
    email,
    password,
  );
  return credential.user;
}

export async function updateAuthDisplayName(
  user: User,
  displayName: string,
): Promise<void> {
  await updateProfile(user, {displayName});
}

export async function saveUserProfileRecord(
  uid: string,
  displayName: string,
): Promise<void> {
  await set(userDbRef(uid, 'profile'), {displayName});
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(firebaseAuth, email);
}

export async function signOutCurrentUser(): Promise<void> {
  await signOut(firebaseAuth);
}
