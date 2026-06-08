import { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

export interface UserProfile {
  username: string;
  lowercase_username: string;
  code: string;
  createdAt: number;
  updatedAt: number;
  partyId?: string;
  weaponTier?: number;
  shieldTier?: number;
  isPartySync?: boolean;
  partyFloor?: number;
  partyX?: number;
  partyY?: number;
  partyFacing?: string;
  pvpHp?: number;
  pvpKills?: number;
  xp?: number;
  rank?: string;
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        try {
          const docRef = doc(db, 'users', firebaseUser.uid);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            const data = docSnap.data() as UserProfile;
            if (!data.code) {
              const generatedCode = Math.floor(100000 + Math.random() * 900000).toString();
              const updatedProfile = {
                ...data,
                code: generatedCode,
                updatedAt: Date.now()
              };
              await setDoc(docRef, updatedProfile);
              setProfile(updatedProfile);
            } else {
              setProfile(data);
            }
          } else {
            setProfile(null);
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.GET, `users/${firebaseUser.uid}`);
        }
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const createProfile = async (username: string) => {
    if (!user) return;
    try {
      const generatedCode = Math.floor(100000 + Math.random() * 900000).toString();
      const newProfile: UserProfile = {
        username,
        lowercase_username: username.toLowerCase(),
        code: generatedCode,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      await setDoc(doc(db, 'users', user.uid), newProfile);
      setProfile(newProfile);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}`);
    }
  };

  return { user, profile, loading, createProfile };
}
