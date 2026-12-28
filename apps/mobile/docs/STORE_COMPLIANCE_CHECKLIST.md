# SoberOnly Store Compliance Checklist (Launch v1.0)

This checklist maps Apple App Store and Google Play requirements directly to the verified files in `apps/mobile/` and `public/`.

## 1. Safety, Age Gate, and User-Generated Content (UGC)

| Requirement | Status | Implementation Reference |
| :--- | :--- | :--- |
| 18+ self-attestation gate at signup | Complete | `apps/mobile/src/components/AuthModal.tsx` sends `{ adult: true, rules: '2026-12-26' }` and requires checkbox confirmation before calling `signUp` and `join_soberonly()`. |
| Community guidelines linked at signup and inside Me | Complete | `apps/mobile/src/components/LegalSheet.tsx` mounted in `AuthModal.tsx` and `apps/mobile/app/(tabs)/me.tsx`, backed by `https://soberonly.com/privacy.html#guidelines`. |
| Privacy notice linked at signup, inside Me, and on the web | Complete | `LegalSheet.tsx` and `public/privacy.html#privacy` (`https://soberonly.com/privacy.html`). |
| Inline Mute, Block, and Report for UGC/chat | Complete | `apps/mobile/app/(tabs)/social.tsx` and `apps/mobile/src/components/SocialSheets.tsx` (`ReportMemberSheet`), backed by `member_action` RPCs (`mute`, `block`, `report`, `blocked`). |
| Moderation workflow | Complete | `apps/mobile/src/components/FounderDeskModal.tsx` (owner-only, biometric-gated triage for reports, appeals, and review queue). |
| In-app account deletion | Complete | `apps/mobile/src/components/DeleteAccountSheet.tsx` in `Me > Account Controls` (requires typing `DELETE`, calls `request_deletion`, signs out). |
| Public web account deletion URL (Google Play requirement) | Complete | `public/privacy.html#account-deletion` (`https://soberonly.com/privacy.html#account-deletion`). |
| Personal data export | Complete | `Me > Account Controls > Export personal data` via `exportAccountData()`. |
| Public-only share guard | Complete | `apps/mobile/src/lib/deepLinks.ts` (`isShareablePublicEvent`) blocks AA/NA meetings, Home Group, and personal plans from sharing. |
| Strictly sober event filtering | Complete | `packages/core/src/guardrails-client.js` (`isStrictlySoberEvent`) filters all public listings before display. |
| Keep website store banner off until both stores approve | Complete | `packages/core/src/config.js` keeps `APP_STORES.live = false`. |

## 2. Permissions and Privacy Manifests

| Platform / Field | Value | Notes |
| :--- | :--- | :--- |
| `ios.infoPlist.ITSAppUsesNonExemptEncryption` | `false` | Standard HTTPS/TLS only. |
| `ios.infoPlist.NSFaceIDUsageDescription` | Set | Explains locking the app and protecting private recovery notes. |
| `ios.infoPlist.NSCalendarsUsageDescription` | Set | Explains adding selected plans with an optional discreet title. |
| `ios.infoPlist.NSCalendarsFullAccessUsageDescription` | Set | iOS 17+ calendar write access explanation. |
| `ios.infoPlist.NSLocation*` | Omitted | Zero GPS collected; Travel Mode uses device timezone only. |
| `ios.infoPlist.NSUserTrackingUsageDescription` | Omitted | Zero cross-app tracking or ad SDKs. |
| `ios.infoPlist.NSContactsUsageDescription` | Omitted | Quick Support stores a manually entered number in local SecureStore without reading Contacts. |
| `ios.privacyManifests.NSPrivacyTracking` | `false` | Declared in `apps/mobile/app.config.ts`. |
| `android.blockedPermissions` | Location + `AD_ID` | Explicitly blocks `ACCESS_BACKGROUND_LOCATION`, `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, and `com.google.android.gms.permission.AD_ID`. |

## 3. Apple App Privacy (Nutrition Label) Answers

Select **Data Linked to You** and **App Functionality** only. Select **No** for tracking across apps/websites.

- **Contact Info > Email Address:** Collected, Linked to user, Not used for tracking, Purpose: App Functionality (sign-in, password reset, account alerts).
- **Identifiers > User ID:** Collected, Linked to user, Not used for tracking, Purpose: App Functionality (account ownership, calendar sync, safety controls).
- **User Content > Other User Content:** Collected, Linked to user, Not used for tracking, Purpose: App Functionality (profile card, saved plans, messages, crew posts, safety reports).
- **Location (Precise or Coarse):** **Not collected**.
- **Advertising / Usage Data / Diagnostics / Financial / Contacts:** **Not collected** (unless you later enable crash reporting, in which case update App Privacy first).
- **Health & Fitness / Sensitive Info:** SoberOnly does not collect clinical records or medical data. Note clearly in Review Notes that optional sobriety date stays private on the user's account unless explicitly shared by the user.

## 4. Google Play Data Safety Answers

- **Does your app collect or share any of the required user data types?** Yes (collected only; **not shared** with third parties).
- **Is all user data encrypted in transit?** Yes (HTTPS/TLS).
- **Do you provide a way for users to request that their data is deleted?** Yes.
  - In-app path: `Me > Account Controls > Request account deletion`
  - Web URL: `https://soberonly.com/privacy.html#account-deletion`
- **Location (Approximate / Precise):** Not collected, not shared.
- **Advertising ID:** Not used (explicitly blocked in manifest via `com.google.android.gms.permission.AD_ID`).
- **Personal info > Email address:** Collected, Optional? No (required for signed-in features), Ephemeral? No, Purpose: App functionality & Account management.
- **Personal info > User IDs:** Collected, Purpose: App functionality & Account management.
- **Messages > Other in-app messages:** Collected (for private friend chat and crew discussion), Purpose: App functionality.
- **App activity / Device IDs for ads:** Not collected, not shared.

## 5. Reviewer Notes Template (App Store Connect and Google Play)

Paste and fill in the dedicated reviewer account credentials before submitting (never share a Founder account):

```text
SoberOnly is a strictly alcohol-free schedule and calm community app for adults 18+.

Demo Account (non-founder member):
Email: <DEDICATED_REVIEWER_EMAIL>
Password: <DEDICATED_REVIEWER_PASSWORD>

Notes for Review:
1. Guests can browse the Today, Explore, and Reading Shelf screens without signing in. Sign in with the demo account to review Social (Free Tonight, Go Together, Private Crews, Chat, Milestones), My Week calendar sync, and Me > Account Controls.
2. Live public event coverage launches first in the Omaha metro area. Other cities are intentionally labeled Coming Soon rather than showing placeholder or wrong-city events.
3. Location permissions are not requested. Travel Mode uses only the device timezone to compare local times.
4. Face ID / Biometric Lock and Private Notes lock are optional toggles under Me. Push notifications stay redacted with generic lock-screen text only.
5. UGC Safety: Every profile and message includes inline Mute, Block, and Report actions. Reports go to manual review. Community guidelines and Privacy notice are accessible at signup, inside Me > Account Controls, and at https://soberonly.com/privacy.html.
6. Account deletion is available inside the app under Me > Account Controls > Request account deletion (type DELETE to confirm) and via https://soberonly.com/privacy.html#account-deletion.
7. SoberOnly does not provide medical or clinical treatment and is independent from the recovery fellowships it links to.
```
