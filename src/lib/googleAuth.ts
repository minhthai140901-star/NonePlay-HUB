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

// --- Android app: Google Play services signs in on the phone itself, no Firebase and no server ---
interface ApkShell {
  googleToken(options: { ask: boolean; email?: string | null }): Promise<string>;
}
const APK_PROFILE_KEY = 'noneplay_apk_google_profile';
const APK_TOKEN_REFRESH_MS = 40 * 60 * 1000; // Google tokens last about one hour
let apkTokenAt = 0;
let apkListener: ((user: GoogleUserProfile | null) => void) | null = null;

function apkShell(): ApkShell | null {
  return (window as Window & { __npShell?: ApkShell }).__npShell ?? null;
}

function readApkProfile(): GoogleUserProfile | null {
  try {
    const p = JSON.parse(window.localStorage.getItem(APK_PROFILE_KEY) || 'null');
    return p && typeof p.uid === 'string' ? p : null;
  } catch {
    return null;
  }
}

async function apkRefreshToken(ask: boolean, email: string | null | undefined): Promise<void> {
  cachedAccessToken = await apkShell()!.googleToken({ ask, email });
  cachedHasYouTubeScope = true;
  apkTokenAt = Date.now();
}

async function apkSignIn(
  email: string | null | undefined
): Promise<{ profile: GoogleUserProfile; accessToken: string | null }> {
  await apkRefreshToken(true, email);
  const resp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${cachedAccessToken}` },
  }).catch(() => {
    throw { code: 'auth/network-request-failed' };
  });
  if (!resp.ok) throw { code: 'noneplay/userinfo' };
  const info = await resp.json();
  const profile: GoogleUserProfile = {
    uid: `google-${info.sub}`,
    displayName: info.name ?? null,
    email: info.email ?? null,
    photoURL: sanitizePhotoUrl(info.picture),
    emailVerified: Boolean(info.email_verified),
  };
  window.localStorage.setItem(APK_PROFILE_KEY, JSON.stringify(profile));
  window.setTimeout(() => apkListener?.(profile), 0); // same order as Firebase: listener after the caller
  return { profile, accessToken: cachedAccessToken };
}

function apkSubscribe(onChange: (user: GoogleUserProfile | null) => void): () => void {
  apkListener = onChange;
  const saved = readApkProfile();
  if (!saved) {
    onChange(null);
  } else {
    // Quiet renewal; if Google wants the user again, the app shows its "sync" button instead.
    apkRefreshToken(false, saved.email)
      .catch(() => {})
      .then(() => apkListener === onChange && onChange(saved));
  }
  const renew = () => {
    const profile = readApkProfile();
    if (profile && cachedAccessToken && !document.hidden && Date.now() - apkTokenAt > APK_TOKEN_REFRESH_MS) {
      apkRefreshToken(false, profile.email).catch(() => clearGoogleAccessToken());
    }
  };
  const timer = window.setInterval(renew, 60_000);
  document.addEventListener('visibilitychange', renew);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', renew);
    if (apkListener === onChange) apkListener = null;
  };
}

export function subscribeGoogleAuthState(
  onChange: (user: GoogleUserProfile | null) => void
): () => void {
  if (apkShell()) return apkSubscribe(onChange);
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

  if (code === 'noneplay/cancelled') return 'Bạn chưa hoàn tất đăng nhập Google.';
  if (code === 'noneplay/not-registered') {
    return 'Google chưa nhận ra bản NonePlay này. Nếu vừa khai báo xong, hãy thử lại sau vài giờ.';
  }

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
  if (apkShell()) return apkSignIn(options?.forceConsent ? readApkProfile()?.email : null);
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
  if (apkShell()) {
    window.localStorage.removeItem(APK_PROFILE_KEY);
    return;
  }
  const auth = getFirebaseAuth();
  await signOut(auth);
}
