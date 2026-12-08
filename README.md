# CalTrack 2.0 setup

CalTrack is a static web app. You host it free on GitHub Pages and sync it with a free Firebase project that only you control. Setup takes about 15 minutes, once.

The folder contains:

- `index.html` is the whole app.
- `firebase-config.js` holds your Firebase settings. This is the only file you edit.
- `manifest.webmanifest`, `sw.js`, and `icons/` make it installable on your home screen and usable offline.
- `firestore.rules` holds the security rules you paste into Firebase.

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

## Optional: AI estimates

Describe-it and photo estimates and nutrition-label reading use your own Anthropic API key.

1. Create a key at https://console.anthropic.com.
2. In CalTrack, go to **Settings > AI estimates** and paste the key.

The key is stored only in that browser, so add it on each device. Each estimate costs roughly a cent, billed to your Anthropic account. The model is set by `AI_MODEL` near the top of `index.html`.

## Notes

- Barcode lookups use Open Food Facts, a free and open database (ODbL). Coverage of US products is good but not complete. For anything missing, save it once and it's recognized from your own library after that.
- Without Firebase settings, CalTrack still works fully on one device and saves in that browser. You can turn on sync later, and it offers to move that data into your account.
- Back up anytime from **Settings > Your data > Back up everything**.
