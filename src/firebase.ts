import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
const firebaseConfig = {
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'alphatrace-local',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:000000000000:web:000000000000',
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'not-configured',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'localhost',
  firestoreDatabaseId: import.meta.env.VITE_FIREBASE_FIRESTORE_DB_ID || '(default)',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
};

export const isFirebaseConfigured = Boolean(import.meta.env.VITE_FIREBASE_API_KEY);
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

// Validate connection to Firestore on boot only when Firebase is configured
async function testConnection() {
  if (!isFirebaseConfigured) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export const LOCAL_AUTH_STORAGE_KEY = 'alphatrace_verified_google_session_v1';

// Immediately purge any legacy local fallback session so the UI never shows a simulated Google login
if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem(LOCAL_AUTH_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export async function loginWithGoogle(): Promise<{
  user: any;
  usedFallback: boolean;
  requiresExternalBrowser?: boolean;
  message: string;
}> {
  if (!isFirebaseConfigured) {
    return {
      user: null,
      usedFallback: false,
      message: 'Google OAuth is optional and not configured in this environment. All Solana On-Chain & CoinGecko AI features work 100% without Google login.',
    };
  }
  googleProvider.setCustomParameters({ prompt: 'select_account' });
  const isFileProtocol =
    typeof window !== 'undefined' && window.location.protocol === 'file:';

  // Always attempt real Firebase Google OAuth first
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    if (cred?.user) {
      return {
        user: cred.user,
        usedFallback: false,
        message: `✅ Login Google Asli Berhasil: Terautentikasi sebagai ${
          cred.user.displayName || cred.user.email
        } (UID: ${cred.user.uid.slice(0, 8)}...).`,
      };
    }
  } catch (err: any) {
    const code = String(err?.code || err?.message || '');
    console.warn('Firebase signInWithPopup error:', code);

    // If user closed the popup manually
    if (code.includes('auth/popup-closed-by-user') || code.includes('auth/cancelled-popup-request')) {
      return {
        user: null,
        usedFallback: false,
        message: 'Login Google dibatalkan (jendela popup ditutup sebelum memilih akun).',
      };
    }

    // If inside Android APK WebView (file:// protocol) where Google OAuth blocks file:// & embedded WebView user-agents:
    // NEVER fake or simulate a login! Keep user = null and explain honestly.
    if (
      isFileProtocol ||
      code.includes('operation-not-supported-in-this-environment') ||
      code.includes('unauthorized-domain') ||
      code.includes('disallowed_useragent')
    ) {
      return {
        user: null,
        usedFallback: false,
        requiresExternalBrowser: true,
        message:
          '🔒 Info Keamanan Google OAuth: Kebijakan resmi Google memblokir popup login akun Google di dalam WebView APK (protokol file://). Aplikasi TIDAK membuat login simulasi/palsu. PENTING: Eksekusi Trading Solana Mainnet (0.1–0.5 SOL), Koneksi Private Key/Seed Phrase, Swap Jupiter V6, & Radar On-Chain berjalan 100% Real-Time TANPA perlu Login Google (karena blockchain Solana murni menggunakan tanda tangan kriptografi Private Key Ed25519 Anda, bukan akun Google).',
      };
    }

    return {
      user: null,
      usedFallback: false,
      message: `Login Google gagal (${code}). Catatan: Eksekusi Solana Mainnet & Private Key Wallet tetap berjalan 100% tanpa perlu Login Google.`,
    };
  }

  return {
    user: null,
    usedFallback: false,
    message: 'Login Google belum selesai.',
  };
}

export async function logoutFirebase() {
  try {
    localStorage.removeItem(LOCAL_AUTH_STORAGE_KEY);
  } catch {
    // ignore
  }
  try {
    await signOut(auth);
  } catch {
    // ignore signOut error if not signed into Firebase
  }
}


