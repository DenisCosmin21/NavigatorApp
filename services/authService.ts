import type {
  AuthCredentialsDto,
  AuthUserDto,
  DestinationHistoryItemDto,
  NamedPlaceDto,
  RegisterResultDto,
  RegisterUserDto,
  UnsubscribeFn,
} from '../dtos';
import {
  createAccountWithEmail,
  getCurrentAuthUser,
  saveUserProfileRecord,
  sendPasswordReset,
  signInWithEmail,
  signOutCurrentUser,
  subscribeAuthState,
  updateAuthDisplayName,
} from '../repositories/authRepository';
import {
  appendDestinationHistoryRecord,
  deleteDestinationHistoryRecord,
  fetchRecentDestinationRecords,
  readHistoryEnabledFlag,
  writeHistoryEnabledFlag,
} from '../repositories/destinationHistoryRepository';
import {unregisterPush} from './pushService';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_DISPLAY_NAME_LENGTH = 120;

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'Emailul sau parola sunt incorecte.',
  'auth/email-already-in-use':
    'Adresa este deja folosită. Încearcă să te conectezi.',
  'auth/too-many-requests': 'Prea multe încercări. Revino mai târziu.',
  'auth/network-request-failed': 'Verifică conexiunea la internet.',
  'auth/weak-password': 'Alege o parolă mai puternică.',
};

export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email.trim());
}

export function mapAuthError(error: unknown): string {
  const code = (error as {code?: string} | null)?.code;
  return (
    AUTH_ERROR_MESSAGES[code ?? ''] ??
    'Nu am putut finaliza cererea. Încearcă din nou.'
  );
}

export function getCurrentUser(): AuthUserDto | null {
  return getCurrentAuthUser();
}

export function watchAuthUser(
  onChange: (user: AuthUserDto | null) => void,
): UnsubscribeFn {
  return subscribeAuthState(onChange);
}

export async function syncUserProfile(
  uid: string,
  displayName: string,
): Promise<void> {
  const current = getCurrentAuthUser();
  if (!current || current.uid !== uid) {
    return;
  }
  const cleanName = displayName.trim().slice(0, MAX_DISPLAY_NAME_LENGTH);
  if (!cleanName) {
    return;
  }
  await saveUserProfileRecord(uid, cleanName);
}

export async function signInUser(
  credentials: AuthCredentialsDto,
): Promise<AuthUserDto> {
  return signInWithEmail(credentials.email.trim(), credentials.password);
}

export async function registerUser(
  payload: RegisterUserDto,
): Promise<RegisterResultDto> {
  const firebaseUser = await createAccountWithEmail(
    payload.email.trim(),
    payload.password,
  );
  const displayName = payload.displayName
    .trim()
    .slice(0, MAX_DISPLAY_NAME_LENGTH);

  let profileSynced = true;
  try {
    await updateAuthDisplayName(firebaseUser, displayName);
    await saveUserProfileRecord(firebaseUser.uid, displayName);
  } catch {
    profileSynced = false;
  }

  return {
    user: {
      uid: firebaseUser.uid,
      email: firebaseUser.email,
      displayName,
    },
    profileSynced,
  };
}

export async function requestPasswordReset(email: string): Promise<void> {
  await sendPasswordReset(email.trim());
}

export async function signOutUser(): Promise<void> {
  await unregisterPush();
  await signOutCurrentUser();
}

export async function isDestinationHistoryEnabled(
  uid: string,
): Promise<boolean> {
  return readHistoryEnabledFlag(uid);
}

export async function setDestinationHistoryEnabled(
  uid: string,
  enabled: boolean,
): Promise<void> {
  await writeHistoryEnabledFlag(uid, enabled);
}

export async function rememberDestination(
  uid: string,
  place: NamedPlaceDto,
): Promise<void> {
  const enabled = await readHistoryEnabledFlag(uid);
  const current = getCurrentAuthUser();
  if (!enabled || current?.uid !== uid) {
    return;
  }
  await appendDestinationHistoryRecord(uid, place);
}

export async function getRecentDestinations(
  uid: string,
): Promise<DestinationHistoryItemDto[]> {
  return fetchRecentDestinationRecords(uid, 20);
}

export async function forgetDestination(
  uid: string,
  id: string,
): Promise<void> {
  await deleteDestinationHistoryRecord(uid, id);
}
