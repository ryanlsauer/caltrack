# CalTrack pre-publication audit

Audit date: December 10, 2026. Scope: every file in this repository, plus the two Scriptable widget scripts that live outside it (`CalTrack Widget.js`, `CalTrack Month.js`). Line numbers refer to the files as committed with this report.

Status key: **Fixed** (changed in code), **Created** (new file), **Action** (a console setting only the owner can change), **Accepted** (reviewed; no change needed, with the reason).

## 1. Secrets and credentials

| # | File : line | Finding | Status |
|---|---|---|---|
| 1.1 | `firebase-config.js:10` | Google API key (`AIza…`). This is the Firebase **web** key, which every Firebase web app must send to the browser. It is not a secret and cannot be hidden on a static site. A full scan of the repository found no other key, token, password, private key, or personal email address. | Accepted. Documented in `SECURITY.md` and in comments at the top of the file. |
| 1.2 | `firebase-config.js:10` | The key works from any website unless restricted. | Action: restrict it to `https://ryanlsauer.github.io/*` in Google Cloud Console (`README.md:34`, step 3.2). |
| 1.3 | `.github/secret_scanning.yml:3` | GitHub secret scanning flags the Firebase key by pattern. | Accepted. This file tells GitHub the key is expected; close the existing alert as Won't fix. |
| 1.4 | (no build step) | Environment variables: CalTrack has no server or build, so nothing can read a `.env` file, and the browser needs the config either way. | Created `.env.example` (documents the values) and `firebase-config.example.js` (template). |
| 1.5 | `.gitignore` | No `.gitignore` existed. | Created. Ignores `.env*`, key files, CalTrack backups and CSV exports (personal data), the Scriptable scripts, Firebase CLI files, and OS and editor files. |
| 1.6 | `index.html:496`, `index.html:948` | AI keys you paste in Settings are stored in browser storage and in your private Firestore folder (`users/{uid}/private/ai`). They are never in the repository. | Accepted. Protected by Firestore rules and the Content Security Policy (3.1), which stops scripts from sending data to unlisted sites. |
| 1.7 | `CalTrack Widget.js:6`, `CalTrack Month.js:6` | The widget scripts contain the same public Firebase key. | Accepted. They stay on your phone, and `.gitignore` lists them. The sign-in token is kept in the iPhone keychain, and the password is never saved. |

## 2. Copyright, trademarks, and assets

| # | File : line | Finding | Status |
|---|---|---|---|
| 2.1 | `icons/*.png` | App icons are original artwork generated for this project. | Accepted. No third-party images. |
| 2.2 | `index.html` (all SVG icons) | Interface icons are original inline SVG drawn for this project, not copied from an icon set. | Accepted. |
| 2.3 | `index.html:20` | Fonts Bricolage Grotesque and Onest, loaded from Google Fonts. | Accepted. SIL Open Font License 1.1 allows this use; listed in `THIRD_PARTY_NOTICES.md`. |
| 2.4 | `index.html` | Emoji come from the device's system font; no emoji image files are included. | Accepted. |
| 2.5 | `index.html` (Settings, Scan) | Brand names Gemini, Claude, Open Food Facts, iPhone, and Scriptable appear only to describe compatibility. | Accepted (nominative use). Listed in `THIRD_PARTY_NOTICES.md`. |
| 2.6 | App name | Other products may use the name "CalTrack" or something similar. | Flagged, low risk for a personal, non-commercial project. Run a trademark search before offering it publicly or commercially. |
| 2.7 | Your food spreadsheet export | Your personal food list contains restaurant brand names and personal entries. | Flagged. Keep it out of the repository; `.gitignore` covers `caltrack-*.csv`. |

## 3. Security vulnerabilities

| # | File : line | Finding | Status |
|---|---|---|---|
| 3.1 | `index.html:5-6` | No Content Security Policy. GitHub Pages can't send security headers, so the browser had no allowlist for scripts or data destinations. | Fixed. A meta CSP allows only CalTrack's own code (by SHA-256 fingerprint), the Firebase SDK, and the barcode library. Data may go only to Firebase, Open Food Facts, the AI providers, and the font and library hosts. Plugins, base-URL changes, and form posts are blocked. A strict referrer policy is also added. |
| 3.2 | `index.html:1103` | The app could be loaded inside another site's frame (clickjacking). | Fixed. When framed, CalTrack shows only a link to open it directly and never renders your data. |
| 3.3 | `index.html:3340` | Restoring a backup trusted dates and IDs from the file. A tampered file could put markup into page attributes or create odd Firestore paths. | Fixed. `validDateKey` and `cleanImported` (`index.html:3355-3357`) enforce strict date and ID formats, trim text, and force numbers. Invalid items are dropped or given new IDs. |
| 3.4 | `index.html:771` | Day keys from storage were used without a format check. | Fixed. Only `YYYY-MM-DD` keys are used. |
| 3.5 | `index.html:3367` | CSV export didn't neutralize formulas. A food named `=HYPERLINK(…)` could run as a formula in Excel or Sheets (CSV injection). | Fixed. Cells starting with `=`, `+`, `-`, `@`, tab, or carriage return are prefixed with an apostrophe. |
| 3.6 | `index.html:3322` | The import preview inserted an emoji without escaping. The value was app-generated, so it wasn't exploitable. | Fixed. Escaped anyway, for consistency. |
| 3.7 | `index.html:443` and all templates | XSS review: every food name, place, serving, imported value, Open Food Facts result, and AI response is passed through `esc()` before it goes into the page. | Accepted (verified). Tested with a `<script>` and an `onerror` payload in a backup file; both were shown as plain text. |
| 3.8 | `firestore.rules:21`, `firestore.rules:39` | The rules were owner-only, which is correct, but anyone could create an account in your project and store data in their own folder, using up your free quota. There was no explicit catch-all deny. | Fixed. Added an explicit deny-all and an optional `isAllowedUser()` lock to your UID. Action: turn off sign-ups in Firebase (`README.md:34`, step 3.1) and publish the new rules. |
| 3.9 | `firebase-config.js:19`, `index.html:3192`, `index.html:3354` | The app offered "Create an account" to anyone. | Fixed. `allowSignUp: false` hides it and blocks the sign-up path in the app. The Firebase console setting (3.8) is what actually enforces it. |
| 3.10 | `sw.js:24` | The service worker could cache a failed third-party response and keep serving it. This was a reliability issue rather than a security one. | Fixed. Only successful or opaque CDN responses are cached. |
| 3.11 | `index.html:1070`, `index.html:2490` | Third-party scripts load from CDNs without Subresource Integrity hashes. | Flagged. Versions are pinned (Firebase 10.12.2, ZXing 0.21.3) and the CSP limits which hosts can serve scripts. Adding `integrity` hashes would need the exact published files, which couldn't be fetched during this audit; add them, or self-host the two libraries, for defense in depth. |
| 3.12 | Whole project | SQL or command injection, admin endpoints, CORS. | Accepted. There's no server, database query language, shell, or admin route. Firestore access is per-document through the official SDK, under the rules above. CORS is handled by Google, Open Food Facts, and Anthropic for their own APIs. |
| 3.13 | Firebase console | Email enumeration protection and App Check are console features. | Flagged, optional. Turn on email enumeration protection under Authentication > Settings. App Check isn't needed once sign-ups are off. |

## 4. Data collection and privacy

| # | File : line | Finding | Status |
|---|---|---|---|
| 4.1 | Whole project | No analytics, ads, tracking pixels, or cookies of CalTrack's own. | Accepted. |
| 4.2 | `index.html:20` | Google Fonts receives the visitor's IP address when fonts load. | Flagged and documented in `PRIVACY.md`. Self-host the two OFL fonts to remove this request entirely. |
| 4.3 | `index.html:1070`, `index.html:2490` | gstatic.com and jsDelivr receive IP addresses when loading the Firebase SDK and the barcode library. | Documented in `PRIVACY.md`. These are cached by the service worker after the first load. |
| 4.4 | `index.html:2711` | Open Food Facts receives scanned barcode numbers. | Documented in `PRIVACY.md`. Only on scan. |
| 4.5 | `index.html:2370`, `index.html:2391` | Gemini or Anthropic receive meal descriptions, photos, or labels only when you request an AI estimate, using your own key. | Documented in `PRIVACY.md`, including that the free Gemini tier may use requests to improve Google's products. |
| 4.6 | `index.html:493` | Browser local storage holds a cached copy of your log for offline use. | Documented in `PRIVACY.md`. This stays on your device. |
| 4.7 | Consent | No consent prompt is needed: there's no tracking or advertising, and the only user is the account owner. | Created `PRIVACY.md`. |

## 5. Licensing

| # | File | Finding | Status |
|---|---|---|---|
| 5.1 | (missing) | No license file. | Created `LICENSE` (MIT, copyright ryanlsauer). |
| 5.2 | Runtime libraries | Firebase JS SDK and ZXing are both Apache-2.0. Fonts are OFL-1.1. Open Food Facts data is ODbL-1.0, and its attribution is already shown on the Scan screen. No GPL, AGPL, or other copyleft components. No copied code snippets. | Created `THIRD_PARTY_NOTICES.md`. |

## Files created or changed in this audit

- Created: `.gitignore`, `.env.example`, `firebase-config.example.js`, `LICENSE`, `THIRD_PARTY_NOTICES.md`, `PRIVACY.md`, `SECURITY.md`, `SECURITY_AUDIT.md`.
- Changed: `index.html`, `sw.js`, `firebase-config.js`, `firestore.rules`, `README.md`.

## Owner actions still needed

1. Firebase > Firestore > Rules: paste the new `firestore.rules` and click Publish. Optionally add your UID to `isAllowedUser()` in the console copy.
2. Firebase > Authentication > Settings > User actions: turn off **Enable create (sign-up)**.
3. Google Cloud Console: confirm the browser key is restricted to `https://ryanlsauer.github.io/*`.
4. Firebase > Authentication > Users: confirm you're the only user.
5. GitHub > Security > Secret scanning: close the existing alert as **Won't fix**.
