/**
 * JyotishaSutra Admin Dashboard — Firebase Auth Setup.
 */

import { initializeApp, getApps, getApp } from 'firebase/app';
import { 
  getAuth, 
  signInWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  User
} from 'firebase/auth';

// Firebase Client SDK Configuration matching the main application
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyBngPVS1uH69_QbIUVZr_Dpu7jNcngUe7U",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "astrosutraai-b524e.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "astrosutraai-b524e",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "astrosutraai-b524e.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "29791277131",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:29791277131:web:641a2e6b6216b959d43dce",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "G-59WZT4JJQY"
};

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Provider for Google sign-in
const googleProvider = new GoogleAuthProvider();

export async function loginWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function logoutAdmin(): Promise<void> {
  await signOut(auth);
}

export { onAuthStateChanged, signInWithEmailAndPassword };
export type { User };
