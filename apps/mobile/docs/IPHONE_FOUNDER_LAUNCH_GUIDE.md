# iPhone Founder Launch Guide (No Mac Required)

This guide takes SoberOnly v1.0 from the `mobile/launch-v1` branch to Apple TestFlight / App Store and Google Play Internal Testing / Production using only your iPhone browser and cloud builds. No Xcode or Android Studio is needed.

## 1. Prerequisites

Have these three accounts ready on your iPhone:
1. **Apple Developer Program** (paid annual membership, required for App Store, TestFlight, Face ID, Associated Domains, and Push Notifications).
2. **Google Play Console** (developer account for Android `.aab` uploads).
3. **Expo account** (connect it to GitHub repo `nsysops/soberonly` and set the project root directory to `apps/mobile`).

Also confirm you created one **non-founder** reviewer test account on `soberonly.com` for store review (never put your founder credentials into store review forms).

## 2. Run Cloud Builds (Zero Mac Steps)

Option A (one-tap from GitHub on iPhone):
1. In GitHub on your iPhone, open **Settings > Secrets and variables > Actions** and add two repository secrets:
   - `EXPO_TOKEN`: create an access token in your Expo account settings.
   - `EAS_PROJECT_ID`: copy the project UUID created in the Expo dashboard (or from running `eas init` once).
2. Open **Actions > SoberOnly Mobile CI & EAS Build > Run workflow**.
3. Pick branch `mobile/launch-v1` and choose `testflight-and-android-preview` (or any single target such as `ios-testflight` or `android-preview`).
4. Leave `wait_for_build` off to save Actions minutes. Optionally toggle `auto_submit_ios` on once Apple credentials are saved in Expo.

Option B (Expo web dashboard): open the Expo web dashboard in Safari, connect `nsysops/soberonly` branch `mobile/launch-v1` with root directory `apps/mobile`, and start cloud builds using the `production` or `preview` profile defined in `apps/mobile/eas.json`.

Option C (from any cloud terminal):
```bash
cd apps/mobile
eas init
eas build --platform ios --profile production
eas build --platform android --profile production
```

Let EAS manage signing certificates, provisioning profiles, and the Android upload keystore automatically in the cloud.

Record your generated EAS Project ID as `EAS_PROJECT_ID` in both GitHub Actions secrets and EAS environment variables so `app.config.ts` picks it up automatically on builds.

## 3. Replace the Two Association File Placeholders

Before merging to `main` (which deploys `soberonly.com`), replace the two placeholder strings so Universal Links and App Links verify cleanly:

1. **iOS Apple Team ID**
   - Find your 10-character Team ID in Apple Developer Membership details.
   - Replace `REPLACE_WITH_APPLE_TEAM_ID` in `public/.well-known/apple-app-site-association`.
2. **Android App Signing SHA-256 Fingerprint**
   - After uploading your first `.aab` to Google Play Internal Testing, open **Setup > App signing** in Google Play Console and copy the **SHA-256 certificate fingerprint** (App signing key certificate).
   - Replace `REPLACE_WITH_GOOGLE_PLAY_APP_SIGNING_SHA256_FINGERPRINT` in `public/.well-known/assetlinks.json`.

When merged to `main`, `public/.nojekyll` ensures GitHub Pages serves both `.well-known/` files and `public/privacy.html` at:
- `https://soberonly.com/.well-known/apple-app-site-association`
- `https://soberonly.com/.well-known/assetlinks.json`
- `https://soberonly.com/privacy.html`

## 4. App Store Connect Steps (Safari on iPhone)

1. Open **App Store Connect > My Apps > + > New App**.
   - Platform: iOS
   - Name: `SoberOnly`
   - Primary Language: English (U.S.)
   - Bundle ID: `com.soberonly.app`
   - SKU: `soberonly-ios-v1`
2. Enable Capabilities on `com.soberonly.app` (Apple Developer portal or automatic via EAS): **Associated Domains**, **Push Notifications**, and **App Groups** (`group.com.soberonly.app`).
3. Submit the finished iOS build from the Expo dashboard (or `eas submit --platform ios --profile production`) to TestFlight.
4. Install **TestFlight** on your iPhone and verify:
   - Light theme lock, rising-sun mark, and all 5 tabs render cleanly.
   - Sign in, password recovery, biometric lock, app-switcher blur, and discreet icon picker work.
   - Omaha meetings load offline; non-Omaha city shows Coming Soon.
   - Calendar handoff, discreet local reminder, Quick Support, Reading Shelf bookmarks, Free Tonight, Go Together, Crews, Chat, and Account Deletion sheet open properly.
5. In App Store Connect, paste copy from `apps/mobile/docs/STORE_LISTING_COPY.md`.
6. Fill **App Privacy** using the exact answers in `apps/mobile/docs/STORE_COMPLIANCE_CHECKLIST.md`.
7. Set Age Rating (17+ / adult 18+ community), paste Reviewer Notes with the non-founder demo account, upload iPhone screenshots, and tap **Add for Review**.

## 5. Google Play Console Steps (Safari on iPhone)

1. Open **Google Play Console > Create app**.
   - App name: `SoberOnly`
   - Package name: `com.soberonly.app`
   - App or game: App
   - Free or paid: Free
2. Upload the `.aab` produced by `eas build --platform android --profile production` to **Testing > Internal testing** as a draft release (matching `eas.json` `submit.production.android`).
3. Complete **App content**:
   - **Privacy policy:** `https://soberonly.com/privacy.html`
   - **Data safety:** Copy exact answers from `apps/mobile/docs/STORE_COMPLIANCE_CHECKLIST.md`
   - **Delete account URL:** `https://soberonly.com/privacy.html#account-deletion`
   - **Target audience:** 18 and over
   - **Ads:** No, my app does not contain ads
   - **Content rating:** Complete the IARC questionnaire
4. Paste copy from `apps/mobile/docs/STORE_LISTING_COPY.md` into **Main store listing**.
5. Grab the **App signing SHA-256 fingerprint** (see Section 3) and update `public/.well-known/assetlinks.json`.
6. Test the Internal Testing release on an Android device, then promote to **Production** (complete Closed Testing first if required for a personal Play Console account).

## 6. Post-Approval Flip on soberonly.com

Keep `APP_STORES.live = false` in `packages/core/src/config.js` while either store is still in review.

ONLY after **both** Apple App Store and Google Play approve and both public URLs are live:
1. Edit `packages/core/src/config.js`:
   - Set `live: true`
   - Set `iosUrl` to the live Apple App Store link
   - Set `androidUrl` to the live Google Play link
2. Run `npm run test:guardrails` and `npm run build`.
3. Merge to `main` so `soberonly.com` automatically activates its smart store banner and download buttons.
