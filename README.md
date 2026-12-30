# CalTrack

A personal calorie, protein, and water tracker. It's a static web app hosted free on GitHub Pages and synced with a free Firebase project that only you control.

## What's in this repository

| File | What it is |
|---|---|
| `index.html` | The whole app |
| `sw.js`, `manifest.webmanifest`, `icons/` | Home Screen install and offline support |
| `firebase-config.js` | Your Firebase web settings (public by design, see `SECURITY.md`) |
| `firebase-config.example.js`, `.env.example` | Templates showing which values a fresh setup needs |
| `firestore.rules` | Security rules to paste into Firebase |
| `.github/secret_scanning.yml` | Tells GitHub the Firebase config is expected to be public |
| `LICENSE`, `THIRD_PARTY_NOTICES.md` | Licensing and attributions |
| `PRIVACY.md`, `SECURITY.md` | What data goes where, and how it's protected |

## Setup

### 1. Firebase (sync)

1. Go to https://console.firebase.google.com and create a project. Turn off Google Analytics and stay on the free Spark plan.
2. **Authentication > Get started > Sign-in method:** enable **Email/Password**.
3. **Firestore Database > Create database:** pick a nearby location and start in **production mode**.
4. **Firestore > Rules:** paste the contents of `firestore.rules` and click **Publish**.
5. **Project settings > Your apps > Web (`</>`):** register an app and copy its config into `firebase-config.js` (use `firebase-config.example.js` as the template).

### 2. GitHub Pages (hosting)

1. Create a public repository named `caltrack` and upload everything in this folder, including `icons/` and `.github/`.
2. **Settings > Pages:** set **Source** to **Deploy from a branch**, branch `main`, folder `/ (root)`.
3. In Firebase, **Authentication > Settings > Authorized domains:** add `YOUR-USERNAME.github.io`.

### 3. Lock it down (do these once)

1. **Turn off sign-ups.** After creating your own account, open Firebase **Authentication > Settings > User actions** and turn off **Enable create (sign-up)**. Keep `allowSignUp: false` in `firebase-config.js`.
2. **Restrict the API key.** In Google Cloud Console, **APIs & Services > Credentials**, open **Browser key (auto created by Firebase)**. Under **Application restrictions** choose **Websites** and add `https://YOUR-USERNAME.github.io/*`.
3. **Optional: lock the database to your account.** Follow the comments at the top of `firestore.rules`.
4. **Check users.** Firebase **Authentication > Users** should list only you.

### 4. Install

- **iPhone:** open the site in Safari, tap **Share > Add to Home Screen**, then sign in once inside the Home Screen app.
- **Computer:** bookmark it, or use **Install** in Chrome or Edge.

## Updating

Upload the new `index.html` (and `sw.js` when it changes), replacing the old files. The app picks up the new version the next time it opens online.

`index.html` contains a Content Security Policy with fingerprints of its own code. If you edit the code inside `index.html` by hand, the browser will block it until those fingerprints are updated, which is intentional. Editing `firebase-config.js` is always fine.

## Optional extras

- **AI estimates:** add a free Google Gemini key (https://aistudio.google.com) or an Anthropic key in **Settings > AI estimates**. Keys stay in your browser and your private Firestore folder; never put them in this repository.
- **iPhone widgets:** the Scriptable scripts (`CalTrack Widget.js` for today's track, `CalTrack Month.js` for the month calendar) live on your phone, not in this repository.
- **Barcode lookups** use Open Food Facts (ODbL). Anything missing can be saved once to your library.
- **Without Firebase**, CalTrack still works on one device and saves in that browser.

## About GitHub's "secret detected" alert

GitHub flags the Google API key in `firebase-config.js` by its pattern. Firebase web keys are designed to be public. After restricting the key (step 3.2), close the alert as **Won't fix**, and keep `.github/secret_scanning.yml` in the repository so it isn't flagged again. 
