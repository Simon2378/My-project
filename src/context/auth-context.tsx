// Makes "who's logged in right now" available to every screen via useAuth(),
// instead of every screen having to read AsyncStorage itself.
//
// How the auto-login/logout redirect works: this context doesn't navigate
// anywhere itself. src/app/_layout.tsx watches `user` — when it's null it
// shows the (auth) screens, when it's set it shows the (app) screens. So
// signIn/signUp/signOut just need to update `user`, and the screen swap
// happens automatically.

import { makeRedirectUri } from "expo-auth-session";
import * as WebBrowser from "expo-web-browser";
import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Platform } from "react-native";

import { ensureSeeded } from "@/data/seed";
import {
  findAccountById,
  signUp as signUpAccount,
  SignUpInput,
  updateAccount,
  verifyCredentials,
} from "@/data/users-repository";
import { supabase } from "@/types/lib/supabase";
import { Account } from "@/types/models";

type AuthContextValue = {
  user: Account | null;
  isLoading: boolean; // true while we're still checking AsyncStorage for a saved session
  signIn: (email: string, password: string) => Promise<void>;
  signInWithProvider: (provider: "google" | "apple") => Promise<void>;
  signUp: (input: SignUpInput) => Promise<Account>;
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
    let isMounted = true;

    async function initializeAuth() {
      await WebBrowser.maybeCompleteAuthSession();
      await ensureSeeded();
      const {
        data: { session },
        error,
      } = await supabase.auth.getSession();

      if (error) {
        console.warn("Supabase auth initialization failed:", error.message);
      }

      if (session?.user?.id) {
        const account = await findAccountById(session.user.id);
        if (isMounted) {
          setUser(account ?? null);
        }
      }

      if (isMounted) {
        setIsLoading(false);
      }
    }

    initializeAuth();

    const { data: authListener } = supabase.auth.onAuthStateChange(
      async (_event, session) => {
        if (!isMounted) return;
        if (session?.user?.id) {
          const account = await findAccountById(session.user.id);
          setUser(account ?? null);
        } else {
          setUser(null);
        }
      },
    );

    return () => {
      isMounted = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  // useMemo just avoids rebuilding this object on every render — the actual
  // logic is straightforward: each function calls the matching
  // users-repository function, then updates `user` and/or the saved session id.
  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      async signIn(email, password) {
        const normalizedEmail = email.trim().toLowerCase();
        const account = await verifyCredentials(normalizedEmail, password);
        setUser(account);
      },
      async signInWithProvider(provider) {
        const redirectTo = makeRedirectUri({
          scheme: "myproject",
        });

        const { data, error } = await supabase.auth.signInWithOAuth({
          provider,
          options: {
            redirectTo,
          },
        });

        if (error) {
          throw new Error(error.message);
        }

        const authUrl = data?.url;
        if (!authUrl) {
          throw new Error("Unable to start OAuth flow.");
        }

        if (Platform.OS === "web" && typeof window !== "undefined") {
          window.location.assign(authUrl);
          return;
        }

        await WebBrowser.openBrowserAsync(authUrl);
      },
      async signUp(input) {
        return signUpAccount(input);
      },
      async signOut() {
        const { error } = await supabase.auth.signOut();
        if (error) throw new Error(error.message);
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
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
