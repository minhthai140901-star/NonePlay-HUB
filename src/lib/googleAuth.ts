import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export interface GoogleUserProfile {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  emailVerified: boolean;
}

const GOOGLE_OAUTH_SCOPES = [
  'https://www.googleapis.com/auth/userinfo.profile',
  'https://www.googleapis.com/auth/userinfo.email',
] as const;

// Strictly in-memory OAuth access token cache (never written to localStorage/sessionStorage).
let cachedAccessToken: string | null = null;

function sanitizePhotoUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function toProfile(user: User | null): GoogleUserProfile | null {
  if (!user) return null;
  return {
    uid: user.uid,
    displayName: user.displayName,
    email: user.email,
    photoURL: sanitizePhotoUrl(user.photoURL),
    emailVerified: user.emailVerified,
  };
}

let cachedAuth: Auth | null = null;

function getFirebaseAuth(): Auth {
  if (cachedAuth) return cachedAuth;
  const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  cachedAuth = getAuth(app);
  return cachedAuth;
}

function createGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  GOOGLE_OAUTH_SCOPES.forEach((scope) => provider.addScope(scope));
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

export function subscribeGoogleAuthState(
  onChange: (user: GoogleUserProfile | null) => void
): () => void {
  const auth = getFirebaseAuth();
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedAccessToken = null;
    }
    onChange(toProfile(user));
  });
}

export function getGoogleAccessToken(): string | null {
  return cachedAccessToken;
}

export function formatGoogleAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';

  switch (code) {
    case 'auth/popup-blocked':
      return 'Trình duyệt đang chặn cửa sổ đăng nhập Google. Vui lòng bật cho phép cửa sổ bật lên (pop-up) rồi thử lại.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Bạn đã đóng cửa sổ đăng nhập Google trước khi hoàn tất.';
    case 'auth/unauthorized-domain':
      return 'Tên miền hiện tại chưa được cấp phép xác thực Google.';
    case 'auth/network-request-failed':
      return 'Không thể kết nối tới máy chủ Google. Vui lòng kiểm tra mạng và thử lại.';
    case 'auth/account-exists-with-different-credential':
      return 'Tài khoản email này đã được liên kết bằng phương thức đăng nhập khác.';
    default:
      return 'Đăng nhập Google chưa thành công. Vui lòng thử lại.';
  }
}

export async function signInWithGoogle(): Promise<GoogleUserProfile> {
  const auth = getFirebaseAuth();
  const provider = createGoogleProvider();
  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  cachedAccessToken = credential?.accessToken ?? null;

  const profile = toProfile(result.user);
  if (!profile) {
    throw new Error('Không lấy được thông tin tài khoản Google.');
  }
  return profile;
}

export async function signOutGoogle(): Promise<void> {
  cachedAccessToken = null;
  const auth = getFirebaseAuth();
  await signOut(auth);
}
