# CalTrack 3.0 setup

CalTrack is a static web app. You host it free on GitHub Pages and sync it with a free Firebase project that only you control. Setup takes about 15 minutes, once.

The folder contains:

- `index.html` is the whole app.
- `firebase-config.js` holds your Firebase settings. This is the only file you edit.
- `manifest.webmanifest`, `sw.js`, and `icons/` make it installable on your home screen and usable offline.
- `firestore.rules` holds the security rules you paste into Firebase.
- `.github/secret_scanning.yml` tells GitHub that the Firebase config is meant to be public, so it stops flagging it.

## 1. Create your Firebase project (sync)

1. Go to https://console.firebase.google.com and sign in with a Google account.
2. Click **Create a project**, name it `caltrack`, and turn off Google Analytics (you don't need it). Stay on the free Spark plan.
3. In the left menu, open **Build > Authentication > Get started**. Under **Sign-in method**, enable **Email/Password** and save.
4. Open **Build > Firestore Database > Create database**. Pick a location near you (for example `us-east1`) and start in **production mode**.
5. In Firestore, open the **Rules** tab. Replace everything with the contents of `firestore.rules` and click **Publish**. This makes sure only you can read and write your data.
6. Click the gear icon, then **Project settings**. Under **Your apps**, click the **Web** icon (`</>`). Name it `CalTrack`, leave Firebase Hosting unchecked, and register it.
7. Firebase shows a `firebaseConfig` block. Copy `apiKey`, `authDomain`, `projectId`, and `appId` into `firebase-config.js`, replacing the placeholder text.

These config values aren't secret. Your Firestore rules are what protect your data.

## 2. Put it online with GitHub Pages (hosting)

1. Create a free account at https://github.com if you don't have one.
2. Click **New repository**, name it `caltrack`, set it to **Public**, and create it.
3. On the new repository page, click **uploading an existing file**. Drag in everything from this folder, including the `icons` folder, then click **Commit changes**.
4. Open **Settings > Pages**. Under **Build and deployment**, set **Source** to **Deploy from a branch**. Choose `main` and `/ (root)`, then save.
5. After a minute or two, the site is live at `https://YOUR-USERNAME.github.io/caltrack/`.
6. Back in Firebase, open **Authentication > Settings > Authorized domains** and add `YOUR-USERNAME.github.io`. This lets password-reset emails link back to your app.

## 3. Install it

- **iPhone:** Open your link in Safari, tap **Share**, then **Add to Home Screen**. Open CalTrack from the home screen and sign in once. The home-screen app keeps its own sign-in, separate from Safari.
- **Computer:** Open the link and bookmark it. In Chrome or Edge you can also use **Install** in the address bar to get it as its own app window.

Use the same email and password everywhere, and your log syncs between devices.

## Updating later

To change the app, upload a new `index.html` to the repository, replacing the old one. The app always checks for a newer version when it opens online, so updates appear the next time you open it.

## About GitHub's "secret detected" email

GitHub flags `firebase-config.js` because it contains a Google API key. For Firebase web apps, this key is designed to be public. It only identifies your project, and your Firestore rules decide who can read data. You don't need to rotate it. To close the alert and lock the key down:

1. In Google Cloud Console (https://console.cloud.google.com), pick the `caltrack-2026e` project. Open **APIs & Services > Credentials** and click the key named **Browser key (auto created by Firebase)**.
2. Under **Application restrictions**, choose **Websites** and add `https://ryanlsauer.github.io/*`. Save. Now the key only works from your site.
3. In GitHub, open the alert under **Security > Secret scanning**, click **Close as**, and choose **Won't fix** or **False positive**.
4. Upload the `.github` folder from this zip, so GitHub skips this file in the future.

## Optional: AI estimates (free with Gemini)

Describe-it and photo estimates and nutrition-label reading work with a free Google Gemini key.

1. Go to https://aistudio.google.com, sign in, click **Get API key**, then **Create API key**.
2. In CalTrack, go to **Settings > AI estimates**, keep **Gemini, free** selected, and paste the key.

When you're signed in, the key syncs privately to your other devices. The free tier has a daily request limit that resets at midnight Pacific time, which is plenty for logging meals. Google may use free-tier requests to improve its products, so it's best for food descriptions and photos. To restrict the key, open it in Google Cloud Console and add the same website restriction as above.

You can also switch the provider to **Claude** and paste an Anthropic API key instead (about a cent per estimate). Model names are near the top of `index.html` in `GEMINI_MODELS` and `AI_MODEL`.

## Notes

- Barcode lookups use Open Food Facts, a free and open database (ODbL). Coverage of US products is good but not complete. For anything missing, save it once and it's recognized from your own library after that.
- Without Firebase settings, CalTrack still works fully on one device and saves in that browser. You can turn on sync later, and it offers to move that data into your account.
- Back up anytime from **Settings > Your data > Back up everything**.
