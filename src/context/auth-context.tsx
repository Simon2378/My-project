// Makes "who's logged in right now" available to every screen via useAuth(),
// instead of every screen having to read AsyncStorage itself.
//
// How the auto-login/logout redirect works: this context doesn't navigate
// anywhere itself. src/app/_layout.tsx watches `user` — when it's null it
// shows the (auth) screens, when it's set it shows the (app) screens. So
// signIn/signUp/signOut just need to update `user`, and the screen swap
// happens automatically.

import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';

import { ensureSeeded } from '@/data/seed';
import { getJSON, removeKey, setJSON, StorageKeys } from '@/data/storage';
import {
  findAccountById,
  SignUpInput,
  signUp as signUpAccount,
  updateAccount,
  verifyCredentials,
} from '@/data/users-repository';
import { Account } from '@/types/models';

type AuthContextValue = {
  user: Account | null;
  isLoading: boolean; // true while we're still checking AsyncStorage for a saved session
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (input: SignUpInput) => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (patch: Partial<Account>) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

// Wraps the whole app (see src/app/_layout.tsx) so every screen underneath
// it can call useAuth() to read the logged-in user or sign in/out.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Account | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Runs once when the app first opens: make sure the sample data exists,
  // then check if there's a saved "currentUserId" from a previous session
  // (this is what keeps you logged in after closing and reopening the app).
  useEffect(() => {
    (async () => {
      await ensureSeeded();
      const currentUserId = await getJSON<string | null>(StorageKeys.currentUserId, null);
      if (currentUserId) {
        const account = await findAccountById(currentUserId);
        setUser(account ?? null);
      }
      setIsLoading(false);
    })();
  }, []);

  // useMemo just avoids rebuilding this object on every render — the actual
  // logic is straightforward: each function calls the matching
  // users-repository function, then updates `user` and/or the saved session id.
  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      async signIn(email, password) {
        const account = await verifyCredentials(email, password);
        await setJSON(StorageKeys.currentUserId, account.id);
        setUser(account);
      },
      async signUp(input) {
        const account = await signUpAccount(input);
        await setJSON(StorageKeys.currentUserId, account.id);
        setUser(account);
      },
      async signOut() {
        await removeKey(StorageKeys.currentUserId);
        setUser(null);
      },
      async updateProfile(patch) {
        if (!user) return;
        const updated = await updateAccount(user.id, patch);
        setUser(updated);
      },
    }),
    [user, isLoading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// The hook every screen actually uses: `const { user, signOut } = useAuth();`
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
