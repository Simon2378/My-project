import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import "react-native-url-polyfill/auto";

const supabaseUrl = "https://mnpptzelysmczfautqab.supabase.co"; // Replace with your Supabase URL
const supabaseAnonKey =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1ucHB0emVseXNtY3pmYXV0cWFiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ5Nzk0NTIsImV4cCI6MjEwMDU1NTQ1Mn0.llhRhxT5cpyz6DC4zhUySlFxuhcROPa-ncrfS1m2AOI"; // Replace with your Supabase anon key

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
