import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import {
  auth,
  BLUEPRINT_LIMITS,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleAuthProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';

export interface CloudUserProfile {
  uid: string;
  displayName: string;
  flatNumber: string;
  role: 'resident' | 'guard' | 'admin';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CloudUserPrivateInfo {
  uid: string;
  email: string;
  phone: string;
  updatedAt?: Timestamp;
}

interface FirebaseContextValue {
  firebaseUser: User | null;
  firebaseReady: boolean;
  profile: CloudUserProfile | null;
  privateInfo: CloudUserPrivateInfo | null;
  isCloudAdmin: boolean;
  signInWithGoogle: () => Promise<User>;
  signOutGoogle: () => Promise<void>;
  updateCloudProfile: (input: {
    displayName: string;
    flatNumber: string;
    phone: string;
  }) => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

async function ensureUserDocuments(user: User): Promise<void> {
  const userDocPath = `users/${user.uid}`;
  const privateDocPath = `users/${user.uid}/private/info`;
  const adminDocPath = `admins/${user.uid}`;
  const isBootstrappedAdmin =
    Boolean(user.emailVerified) && user.email === BOOTSTRAPPED_ADMIN_EMAIL;

  const userRef = doc(db, 'users', user.uid);
  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userDocPath);
  }

  const displayName = (user.displayName || user.email?.split('@')[0] || 'Resident').slice(
    0,
    BLUEPRINT_LIMITS.maxDisplayName
  );

  if (!snap.exists()) {
    try {
      await setDoc(userRef, {
        uid: user.uid,
        displayName,
        flatNumber: '',
        role: isBootstrappedAdmin ? 'admin' : 'resident',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, userDocPath);
    }
  }

  const privateRef = doc(db, 'users', user.uid, 'private', 'info');
  let privateSnap;
  try {
    privateSnap = await getDoc(privateRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, privateDocPath);
  }

  if (!privateSnap.exists()) {
    try {
      await setDoc(privateRef, {
        uid: user.uid,
        email: (user.email || 'user@smartstay.app').slice(0, 160),
        phone: '',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, privateDocPath);
    }
  }

  if (isBootstrappedAdmin) {
    const adminRef = doc(db, 'admins', user.uid);
    try {
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) {
        await setDoc(adminRef, {
          uid: user.uid,
          email: user.email!,
          createdAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, adminDocPath);
    }
  }
}

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [firebaseReady, setFirebaseReady] = useState(false);
  const [profile, setProfile] = useState<CloudUserProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<CloudUserPrivateInfo | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setFirebaseReady(true);
      if (!user) {
        setProfile(null);
        setPrivateInfo(null);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!firebaseReady || !firebaseUser) return;

    let unsubProfile: (() => void) | undefined;
    let unsubPrivate: (() => void) | undefined;
    let active = true;

    void ensureUserDocuments(firebaseUser)
      .then(() => {
        if (!active) return;
        const userDocPath = `users/${firebaseUser.uid}`;
        const privateDocPath = `users/${firebaseUser.uid}/private/info`;

        unsubProfile = onSnapshot(
          doc(db, 'users', firebaseUser.uid),
          (snap) => {
            if (snap.exists()) {
              setProfile(snap.data() as CloudUserProfile);
            }
          },
          (error) => {
            handleFirestoreError(error, OperationType.GET, userDocPath);
          }
        );

        unsubPrivate = onSnapshot(
          doc(db, 'users', firebaseUser.uid, 'private', 'info'),
          (snap) => {
            if (snap.exists()) {
              setPrivateInfo(snap.data() as CloudUserPrivateInfo);
            }
          },
          (error) => {
            handleFirestoreError(error, OperationType.GET, privateDocPath);
          }
        );
      })
      .catch((err) => {
        console.error('Failed to sync Firestore profile:', err);
      });

    return () => {
      active = false;
      unsubProfile?.();
      unsubPrivate?.();
    };
  }, [firebaseReady, firebaseUser]);

  const signInWithGoogle = async () => {
    const result = await signInWithPopup(auth, googleAuthProvider);
    await ensureUserDocuments(result.user);
    return result.user;
  };

  const signOutGoogle = async () => {
    await signOut(auth);
  };

  const updateCloudProfile = async (input: {
    displayName: string;
    flatNumber: string;
    phone: string;
  }) => {
    if (!firebaseUser) throw new Error('Sign in with Google first.');
    const cleanName = input.displayName.trim().slice(0, BLUEPRINT_LIMITS.maxDisplayName);
    const cleanFlat = input.flatNumber.trim().toUpperCase().replace(/\s+/g, '');
    const cleanPhone = input.phone.trim();

    if (!cleanName) throw new Error('Display name is required.');
    if (!BLUEPRINT_LIMITS.optionalFlatPattern.test(cleanFlat)) {
      throw new Error('Flat number must be 2–20 uppercase letters/numbers/hyphens (e.g. A-101).');
    }
    if (!BLUEPRINT_LIMITS.phonePattern.test(cleanPhone)) {
      throw new Error('Enter a valid phone number (7–20 digits).');
    }

    const userDocPath = `users/${firebaseUser.uid}`;
    const privateDocPath = `users/${firebaseUser.uid}/private/info`;

    try {
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        displayName: cleanName,
        flatNumber: cleanFlat,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, userDocPath);
    }

    try {
      await updateDoc(doc(db, 'users', firebaseUser.uid, 'private', 'info'), {
        email: firebaseUser.email || privateInfo?.email || 'user@smartstay.app',
        phone: cleanPhone,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, privateDocPath);
    }
  };

  const isCloudAdmin = Boolean(
    profile?.role === 'admin' ||
      (firebaseUser?.emailVerified && firebaseUser.email === BOOTSTRAPPED_ADMIN_EMAIL)
  );

  return (
    <FirebaseContext.Provider
      value={{
        firebaseUser,
        firebaseReady,
        profile,
        privateInfo,
        isCloudAdmin,
        signInWithGoogle,
        signOutGoogle,
        updateCloudProfile,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase() {
  const ctx = useContext(FirebaseContext);
  if (!ctx) throw new Error('useFirebase must be used inside FirebaseProvider');
  return ctx;
}
