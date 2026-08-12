import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { Platform } from "react-native";
import "react-native-url-polyfill/auto";

const supabaseUrl = "https://mnpptzelysmczfautqab.supabase.co"; // Replace with your Supabase URL
const supabaseAnonKey =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1ucHB0emVseXNtY3pmYXV0cWFiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ5Nzk0NTIsImV4cCI6MjEwMDU1NTQ1Mn0.llhRhxT5cpyz6DC4zhUySlFxuhcROPa-ncrfS1m2AOI"; // Replace with your Supabase anon key

// AsyncStorage's web implementation reads/writes window.localStorage.
// That's fine in an actual browser, but Expo Router's web build also
// renders once on the server (Node.js, no `window` at all) before the
// page ever reaches a browser — touching AsyncStorage during that pass
// throws "window is not defined" and crashes the whole dev server. Only
// wire up persisted-session storage when a real `window` exists.
const canPersistSession = Platform.OS !== "web" || typeof window !== "undefined";

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    ...(canPersistSession ? { storage: AsyncStorage } : {}),
    autoRefreshToken: canPersistSession,
    persistSession: canPersistSession,
    detectSessionInUrl: false,
  },
});
