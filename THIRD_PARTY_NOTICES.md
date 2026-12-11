# Third-party notices

CalTrack's own code (index.html, sw.js, the icons, and the Scriptable widget scripts) is original work under the MIT License in `LICENSE`. It does not copy code from other projects.

The app loads the following third-party components at runtime from their official CDNs. None of them are copied into this repository, and none use GPL, AGPL, or other copyleft licenses.

| Component | Used for | Loaded from | License |
|---|---|---|---|
| Firebase JavaScript SDK 10.12.2 (app, auth, firestore; compat builds) | Sign-in and sync | www.gstatic.com | Apache License 2.0 |
| ZXing for JavaScript (`@zxing/library` 0.21.3) | Barcode reading on iPhone | cdn.jsdelivr.net | Apache License 2.0 |
| Bricolage Grotesque font | Headings and numbers | Google Fonts | SIL Open Font License 1.1 |
| Onest font | Body text | Google Fonts | SIL Open Font License 1.1 |

Data and services:

| Service | Used for | Terms |
|---|---|---|
| Open Food Facts | Barcode product lookups | Database under the Open Database License (ODbL) 1.0; product images and text under CC BY-SA. CalTrack shows the required attribution on the Scan screen. |
| Google Gemini API (optional) | AI meal and label estimates, with your own key | Google's Gemini API terms |
| Anthropic API (optional) | AI meal and label estimates, with your own key | Anthropic's commercial terms |
| Firebase (Google) | Authentication and database | Firebase terms of service |

Emoji are drawn by your device's built-in emoji font. CalTrack does not include any emoji image files.

Brand and product names that appear in the app (Gemini, Claude, Open Food Facts, iPhone, Scriptable) are trademarks of their owners. They are used only to describe compatibility, which is nominative use.
