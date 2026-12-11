# Security

## How your data is protected

CalTrack is a static site. There is no server of its own and nothing to log into except Firebase.

1. **Firestore rules** (`firestore.rules`): a person can only read and write their own `users/{uid}` folder, and everything else is denied. Optionally lock the database to your account alone (see the comments in the file).
2. **Sign-ups off**: in Firebase console > Authentication > Settings > User actions, turn off **Enable create (sign-up)**, so nobody can make a new account in your project. `allowSignUp: false` in `firebase-config.js` also hides the option in the app.
3. **API key restriction**: in Google Cloud Console > APIs & Services > Credentials, the Firebase browser key is limited to `https://ryanlsauer.github.io/*`.
4. **Content Security Policy** in `index.html`: the browser only runs CalTrack's own code plus the Firebase and barcode libraries, and only sends data to Firebase, Open Food Facts, and the AI providers. Anything else is blocked, even if a bad product name somehow got into your library.
5. **Escaping**: every food name, place, and imported value is escaped before it's shown, so text can't run as code.
6. **Safe imports**: backups and spreadsheets are treated as untrusted. Dates and IDs are checked against strict formats, and exported CSV cells that start with `=`, `+`, `-`, or `@` are prefixed so spreadsheet apps don't run them as formulas.
7. **No framing**: CalTrack refuses to run inside another site's frame, to prevent clickjacking.

## Why the Firebase config is in the repository

Firebase web apps must send their config to the browser, so it can't be hidden on a static site; anyone could read it from the live site anyway. Google documents these values as safe to publish. GitHub's secret scanning flags the key by pattern, and `.github/secret_scanning.yml` tells it this file is expected.

## If you ever see something odd

- Change your password in CalTrack (Settings) or reset it from the sign-in screen.
- Check Firebase console > Authentication > Users. You should be the only user.
- Rotate an AI key at aistudio.google.com or console.anthropic.com, then paste the new one in Settings.

## Reporting a problem

Open an issue on the repository without including personal data.
