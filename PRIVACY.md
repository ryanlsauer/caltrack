# Privacy

CalTrack is a personal app. It has no ads, no analytics, no tracking pixels, and no cookies of its own. Nobody but you can read your log.

## What is stored, and where

| Data | Where it lives | Who can read it |
|---|---|---|
| Your food log, library, goals, water, weight, and settings | Your browser's local storage, and your private Firestore folder (`users/{your id}`) when sync is on | Only you, enforced by Firestore security rules |
| Your email address and password | Firebase Authentication (Google). CalTrack never sees or stores your password. | You, and Google as the service provider |
| AI keys you paste in Settings (Gemini or Anthropic) | Your browser, and your private Firestore folder so they sync to your devices | Only you |
| Scriptable widget sign-in | A sign-in token in your iPhone's keychain. Your password is not saved. | Only you |

## What is sent to other services, and when

| Service | What it receives | When |
|---|---|---|
| Firebase (Google) | Your log and settings, over an encrypted connection | Whenever sync is on |
| Google Fonts | Your IP address and browser details, as with any web font | Each time the app loads fonts (cached afterward) |
| Google gstatic and jsDelivr | Your IP address and browser details | When the app loads the Firebase SDK or the barcode reader (cached afterward) |
| Open Food Facts | The barcode number you scanned | Only when you scan or type a barcode |
| Google Gemini or Anthropic | The meal description, photo, or label you choose to send | Only when you use an AI estimate. The free Gemini tier may use requests to improve Google's products. |

## Your choices

- Use CalTrack without an account: it then stores everything only in that browser.
- Leave AI estimates off by not adding a key.
- Back up or export everything from Settings > Your data.
- Delete your data: sign out and clear the site's data in your browser, and delete your Firestore folder and account in the Firebase console.

No consent banner is needed because CalTrack does not use tracking or advertising cookies, and the only person using it is the account owner.
