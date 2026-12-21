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

const BASIC_GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/userinfo.profile',
  'https://www.googleapis.com/auth/userinfo.email',
] as const;

const YOUTUBE_READONLY_SCOPE = 'https://www.googleapis.com/auth/youtube.readonly';

// Strictly in-memory OAuth access token cache (never written to localStorage/sessionStorage).
let cachedAccessToken: string | null = null;
let cachedHasYouTubeScope = false;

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

function createGoogleProvider(options?: {
  includeYouTubeScope?: boolean;
  forceConsent?: boolean;
}): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  BASIC_GOOGLE_SCOPES.forEach((scope) => provider.addScope(scope));
  if (options?.includeYouTubeScope) {
    provider.addScope(YOUTUBE_READONLY_SCOPE);
  }
  provider.setCustomParameters({
    prompt: options?.forceConsent ? 'consent select_account' : 'select_account',
  });
  return provider;
}

export function subscribeGoogleAuthState(
  onChange: (user: GoogleUserProfile | null) => void
): () => void {
  const auth = getFirebaseAuth();
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedAccessToken = null;
      cachedHasYouTubeScope = false;
    }
    onChange(toProfile(user));
  });
}

export function getGoogleAccessToken(): string | null {
  return cachedAccessToken;
}

export function getYouTubeAccessToken(): string | null {
  return cachedHasYouTubeScope ? cachedAccessToken : null;
}

export function clearGoogleAccessToken(): void {
  cachedAccessToken = null;
  cachedHasYouTubeScope = false;
}

export function formatGoogleAuthError(error: unknown, isYouTubeSync = false): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const rawMessage =
    typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message?: unknown }).message || '')
      : '';

  if (
    isYouTubeSync &&
    (rawMessage.includes('access_denied') || code === 'auth/popup-closed-by-user')
  ) {
    return 'Google đang giới hạn quyền đọc YouTube cho email kiểm thử trong dự án. Bạn vẫn dùng đầy đủ đăng nhập NonePlay bình thường; để bật đồng bộ YouTube cho email này hãy thêm email vào mục Test Users trong Google Cloud Console.';
  }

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
      return isYouTubeSync
        ? 'Chưa đồng bộ được YouTube. Vui lòng kiểm tra quyền truy cập tài khoản thử nghiệm hoặc thử lại.'
        : 'Đăng nhập Google chưa thành công. Vui lòng thử lại.';
  }
}

export async function signInWithGoogle(options?: {
  includeYouTubeScope?: boolean;
  forceConsent?: boolean;
}): Promise<{ profile: GoogleUserProfile; accessToken: string | null }> {
  const auth = getFirebaseAuth();
  const includeYouTubeScope = Boolean(options?.includeYouTubeScope);
  const provider = createGoogleProvider({
    includeYouTubeScope,
    forceConsent: Boolean(options?.forceConsent),
  });
  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  cachedAccessToken = credential?.accessToken ?? null;
  cachedHasYouTubeScope = Boolean(includeYouTubeScope && cachedAccessToken);

  const profile = toProfile(result.user);
  if (!profile) {
    throw new Error('Không lấy được thông tin tài khoản Google.');
  }
  return { profile, accessToken: cachedAccessToken };
}

export async function signOutGoogle(): Promise<void> {
  cachedAccessToken = null;
  cachedHasYouTubeScope = false;
  const auth = getFirebaseAuth();
  await signOut(auth);
}
