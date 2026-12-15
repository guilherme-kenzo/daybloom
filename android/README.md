# Daybloom for Android

The Android app bundles the same React planner, valley engine, schemas, three-way merge and sync queue as the desktop build. A native activity loads the bundle from Android assets under a single HTTPS origin, with WebView networking blocked. Platform calls are limited to the main frame on that origin. Java owns the file picker, local atomic writes, Android Keystore encryption for connection settings, HTTP client, alarms, launcher shortcuts, widget and Media3 service.

## Use the app

Install the signed APK on Android 9 or later with an updated Android System WebView. Keep the signing key for future updates. Uninstalling removes private app files, including chat history. Export your workspace before uninstalling. The exported JSON excludes sync credentials, chat history and device pairing.

- **Today** shows due and overdue work. Tap the flag for goals. **Upcoming** includes all future work, week navigation, a date picker and a day-specific goal. The central plus uses the selected date or project.
- Use the list or swipe across Kanban columns. Drag a card by the dotted handle, hold near an edge to scroll, or tap the dots for actions. **More** contains projects, all tasks, search, the radio and settings.
- Expand the valley for an uninterrupted view. Use the map chip to explore the valley, pan the map, or tap the activity to visit the journal. The farm advances when you return and respects pause and motion preferences.
- **More → Settings → Task reminders** requests notification permission. Alarms use the device’s local clock and may be delayed by Android. The home screen widget shows locally saved work. Long-press the launcher icon for shortcuts. Streaming uses Android media controls and continues in the background. Prefer HTTPS for custom stations.
- **Ask Pip** has a chat library, follow-ups and per-device drafts. New tasks are created immediately. Changes to existing work can be reviewed before applying.

## Sync and Pip are independent

For sync, use **More → Settings → Sync across devices → Set up**. Enter the HTTPS server origin and workspace token or import a private `sync.daybloom` file. Verify the displayed destination before merging. This file is JSON with `url`, `token` and `server` (pinned UUID) matching an existing desktop HTTPS connection. It grants full workspace access. Remove the transfer copy once paired. The Android client connects directly to the server. It saves offline, syncs on foreground use and retries when the network returns. There is no continuous background sync. Android preferences, radio choices and chats remain local.

## Connect Pip

Pip runs on your own [Linux host](../pip-server/README.md) or Mac. A [relay](../pip-server/README.md#relay-for-phones-without-a-vpn) works without a VPN on Android. Only the direct private connection requires Tailscale on the phone. In **Ask Pip** or **More → Settings → Connect Pip**, choose **Scan QR**. To switch from an existing server, use **Manage → Scan QR**. Confirm the hostname on the phone. The scanner uses your camera locally. Each relay invitation is valid once for five minutes. Use **Choose file** for a QR image or a private direct-pairing `phone.daybloom` file. Delete the transfer copy after connecting.

For a controlled integration test, run `./gradlew -PrelayProbe assembleDebug assembleDebugAndroidTest` and install both debug APKs on a disposable emulator. The test uses the separate `.relaycheck` package. Place an ephemeral relay QR image at `files/test-pip.png` using `run-as com.daybloom.mobile.relaycheck`. Run `adb shell am instrument -w com.daybloom.mobile.relaycheck.test/com.daybloom.mobile.RelayProbe`. It checks URL validation, a wrong pin, QR redemption, replay rejection, Android Keystore and the authenticated profile. Use `-e action live` for a synthetic Codex task or `-e action revoked` after revoking the displayed device ID. Never use a personal workspace for this test.

**Test connection** checks that your phone can reach the authenticated profile endpoint. **Manage** lets you switch servers or disconnect. A failed switch retains your previous connection. The phone stores server credentials using Android Keystore. Chat history stays on each device. When you ask Pip, the host forwards your request, recent messages and planner context to Codex. The host controls the maximum tool permissions, including read-only shell access. Pairing never changes your workspace sync connection.

### Optional Mac host

Use a Mac with Codex CLI signed in, Tailscale, Node 22+, Cargo and OpenSSL 3. Run `android/mac/pair.command` from the checkout on macOS. It builds the CLI helper and installs a per-user login agent bound to the Mac's private Tailscale IPv4 address on port 4749. Transfer `~/Library/Application Support/com.daybloom.desktop/mobile/phone.daybloom` privately, for example with Taildrop. Choose this file in Connect Pip. The Mac host supports file pairing.

To replace the paired device, run `android/mac/pair.command rotate`. To revoke access, run `android/mac/pair.command stop`. A new pairing is also needed if the Mac's Tailscale address changes or the two-year certificate expires. Revoking Pip does not rotate the workspace token.

## Build and test

Use JDK 21, the Android SDK with platform 36, build tools 35.0.0 and 36.0.0, and Node 22. Set `JAVA_HOME` and `ANDROID_HOME` in the build shell.

```sh
npm ci
npm test
npm run test:sync
npm run test:ui
node --import tsx --test tests/android/*.test.ts
cd android
./gradlew assembleDebug assembleRelease lintRelease
./sign.sh
```

The first signing run creates `~/.config/daybloom/android/release.p12` and its private password file. Back up both securely outside the repo. CI publishes the debug build and an unsigned release. The local script verifies alignment and signatures and writes the installable APK and checksum under `releases/0.8.0/`.

For an isolated Pip test, build the Rust desktop executable and the sync server in release mode. Run `npx tsx tests/android/live.ts emulator-5590` against a dedicated disposable emulator. Use its Downloads pairing file and test only synthetic prompts. Stop with Ctrl+C. The fixture uses a temporary root and does not access your production workspace. Never copy production keys into a CI or debug build.
