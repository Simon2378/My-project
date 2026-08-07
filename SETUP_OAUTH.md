OAuth setup notes for Google and Apple (Supabase + Expo)

Overview
- Supabase handles OAuth sign-in but requires you to register provider credentials (client ID + secret) in the Supabase dashboard (Auth → Settings → External OAuth Providers).
- You must also register redirect URIs in the provider console (Google Cloud Console / Apple Developer).
- This project uses `makeRedirectUri({ scheme: 'myproject', useProxy: Platform.OS !== 'web' })` to build the redirect URI.

1) Google (recommended flow)
- Create OAuth credentials in Google Cloud Console (OAuth 2.0 Client IDs).
  - Create two clients if you want both web and native support: a "Web application" client and an "iOS/Android" client (optional).
- In Google Cloud, add the redirect URI(s):
  - Web: https://<your-supabase-project>.supabase.co/auth/v1/callback
  - Expo (with proxy): the URL returned by `makeRedirectUri({ useProxy: true })`, often of the form `https://auth.expo.io/@your-username/<slug>`
  - Native (scheme): your app scheme `myproject://` (Expo's `makeRedirectUri({ scheme: 'myproject', useProxy: false })`). Confirm the exact value by printing `makeRedirectUri()` in a small script or in the app logs.
- Copy the Google client ID and secret into Supabase (Auth → Settings → External OAuth Providers → Google).
- On web, clicking the Google button will redirect to Supabase/Google. On native, `supabase.auth.signInWithOAuth({ provider, options: { redirectTo } })` opens the browser and Supabase completes the flow.

2) Apple (important notes)
- Sign In with Apple requires a paid Apple Developer account and configuration (Services ID, key, private key, etc.). Follow Apple docs to create the key and configure the redirect.
- In Supabase, paste the Apple client id + secret (JWT generated per Apple docs) under the Apple provider section.
- Apple generally requires a custom dev build to work on iOS (Expo Go does not support it). Use `eas build` / custom dev client for native testing.
- Redirect URIs: same as Google — add the Supabase callback and your native scheme as allowed redirect URIs.

3) Redirect URI quick checks
- For Supabase callback: the default is `https://<project-ref>.supabase.co/auth/v1/callback`. Add this in provider consoles.
- For Expo web: use `https://<project-ref>.supabase.co/auth/v1/callback` or your production domain if you host the web app.
- For Expo native testing: either use the Expo proxy redirect (`useProxy: true`) or configure your app scheme + the Supabase callback entries as instructed by provider docs.

4) Code notes (already applied in this repo)
- `src/context/auth-context.tsx` uses:
  - `WebBrowser.maybeCompleteAuthSession()` during init to finish in-app redirects when necessary.
  - `makeRedirectUri({ scheme: 'myproject', useProxy: Platform.OS !== 'web' })` to construct the `redirectTo` value passed to `supabase.auth.signInWithOAuth`.
- `src/components/social-sign-in-button.tsx` now calls `useAuth().signInWithProvider(provider)` and handles basic platform differences.

5) Testing checklist (quick)
- Web:
  - Run `expo start --web`, open the browser, click "Continue with Google" and confirm you are redirected and signed in.
- Native (Android/iOS):
  - Google usually works via `expo-auth-session` in Expo Go when using the Expo proxy redirect; Apple requires a custom dev build.
  - Build or run a dev client if testing Apple sign-in: `eas build --profile development --platform ios` (or use a custom dev client flow).

6) Troubleshooting
- If OAuth flow opens a browser but the app does not receive the callback:
  - Verify redirect URIs configured in Google/Apple match the URIs used by `makeRedirectUri()`.
  - Check Supabase Auth settings contain the provider IDs/secrets.
  - For Apple, ensure the Services ID and key JWT are correct.

If you want, I can:
- Add example environment placeholders (e.g. `.env.example`) and helper code to surface the actual `makeRedirectUri()` output during development.
- Help generate the exact redirect URIs for your Expo username/slug and add sample Google Cloud/Apple steps with exact values.
