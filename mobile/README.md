# Voice Khata for Android

Flutter is the primary client. It uses the same SQLite-backed ledger service as the browser. Sign in, add parties, review entries, record a short voice command, see cash due by age, and prepare reminder messages for WhatsApp or SMS.

## Run against the local server

1. In the project root, run `npm run dev`.
2. In this folder, run `flutter pub get`.
3. For an Android emulator, run `flutter run --flavor dev --dart-define-from-file=config/dev.json`.
4. For a physical phone, use a reachable HTTPS server. Debug development can use a LAN address with the local backend listening on the LAN.
5. Set `SARVAM_API_KEY` on the server for audio recognition. Android uses its installed Hindi text-to-speech voice for readback.

## Check and package

Run `flutter analyze`, `flutter test`, and `flutter build apk --debug --flavor dev` for local testing. With the local API running and one emulator connected, run `flutter test integration_test/shop_flow_test.dart --flavor dev`. The integration test uses fictional data and checks that waiting entries do not post until explicitly approved.

The offline queue stores typed commands, manual entries, account forms and corrections in secure storage. Reopening a queued item asks the server for a new review. Accounts and previously opened statements remain readable when cached. An offline reminder states that its balance is from the last sync.

For distribution, keep the upload keystore outside this workspace. Copy `android/key.properties.example` to the ignored `android/key.properties` and point it to that key. Copy `config/prod.example.json` to the ignored `config/prod.json` and set the deployed HTTPS server. Build with:

```sh
flutter build apk --release --flavor prod --dart-define-from-file=config/prod.json --split-per-abi --obfuscate --split-debug-info=build/symbols
flutter build appbundle --release --flavor prod --dart-define-from-file=config/prod.json
```

On the phones intended for the pilot, verify microphone capture, Hindi readback, app lock, WhatsApp and SMS links, and 200% text size before distribution.
