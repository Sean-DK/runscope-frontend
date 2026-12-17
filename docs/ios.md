# iOS app

The iOS app is the same Capacitor build as Android, in `ios/`. Live tracking
needs it to be native: a home-screen PWA on iPhone loses GPS as soon as the
screen locks or you switch apps.

## What's set up

- Swift Package Manager (no CocoaPods). Every plugin, including
  `@capacitor-community/background-geolocation`, ships a `Package.swift`.
- `Info.plist` has the two location prompts and the `location` background
  mode. With `backgroundMessage` set (see `locationService.ts`) the plugin
  keeps tracking while the phone is locked and shows the blue location pill.
- App icon and launch screen made from `public/logo.svg`.
- Bundle ID `net.stablesea.runscope`, same as Android.

## Building (needs a Mac with Xcode)

```bash
npm install
npm run build
npx cap sync ios
npx cap open ios
```

In Xcode: App target → Signing & Capabilities → pick your Team, then Run with
the phone plugged in. On iOS 16+ the phone also needs Developer Mode on
(Settings → Privacy & Security).

## Getting it onto phones

**Free Apple ID ("Personal Team" in Xcode).**
- No fee. Install straight from Xcode onto your own phone, or a friend's
  plugged into your Mac.
- Builds expire after 7 days. Run it from Xcode again to refresh.
- At most 3 sideloaded apps per phone.
- No Universal Links, so Google sign-in can't return to the app the way it
  does on Android (see below).

**No Mac.**
- Build an unsigned `.ipa` on a macOS CI runner (e.g. GitHub Actions).
- Install it with AltStore (AltServer runs on Windows or Mac) or SideStore,
  which signs it with a free Apple ID.
- Same 7-day and 3-app limits.

**Paid developer account ($99/yr).**
- TestFlight: share a link, builds last 90 days, up to 10,000 testers.
- Universal Links work.
- The App Store is optional. Review will ask why the app uses background
  location; live race tracking is an accepted reason.

## Sign-in: still to do

After Google sign-in the API redirects to
`https://runscope.stablesea.net/auth/callback?token=...`. On Android an App
Link (`AndroidManifest.xml`) opens that in the app. The iOS version of that:

- **Paid account:** Universal Links. Add the Associated Domains capability
  (`applinks:runscope.stablesea.net`) and serve
  `/.well-known/apple-app-site-association` from the site with your Team ID.
- **Free account:** a custom URL scheme (e.g. `net.stablesea.runscope://`),
  with the API redirecting there for the iOS app. Any app can claim a custom
  scheme, so the exchange should also check a secret only the app knows
  (PKCE-style) before handing over a session.
