# Flutter architecture and project structure

Overview and decision are in [doc 13](13-flutter-app.md). This document fixes how the app code is organised so several people, or several sessions, can build features without collisions.

## Stack

| Concern | Choice | Reason |
|---|---|---|
| Language | Dart 3.13, null-safe, `strict-casts`, `strict-raw-types` in `analysis_options.yaml` | Catch money and JSON mistakes at compile time |
| State | Riverpod (`flutter_riverpod`, code-gen optional) | Testable, no BuildContext in logic |
| Navigation | `go_router` with a redirect guard on auth state | Deep links for reminders later |
| Local database | `drift` over SQLite | Typed queries, migrations, offline outbox and cached reads |
| HTTP | `dio` with interceptors | Auth header, refresh, idempotency key, retry on safe failures |
| Models | `freezed` + `json_serializable`, generated from [openapi.yaml](22-flutter-api-contract.md) | One source for API shapes |
| Secure storage | `flutter_secure_storage` | Tokens never in plain preferences |
| Preferences | `shared_preferences` | Language, quiet mode, last tab only |
| Audio | `record` | PCM/AAC capture with amplitude stream |
| Speech out | `flutter_tts` | Device Hindi voice |
| Share/links | `share_plus`, `url_launcher`, `flutter_contacts` | WhatsApp, SMS, phone picker |
| Biometrics | `local_auth` | App lock |
| i18n | `flutter_localizations` + ARB files | English and Hindi from day one |
| Tests | `flutter_test`, `mocktail`, `integration_test` | See [doc 23](23-flutter-testing-and-release.md) |

Pin versions in `pubspec.yaml`, commit `pubspec.lock`, and run `flutter pub outdated` before release only.

## Layering

```
UI (widgets)  →  controllers (Riverpod notifiers)  →  repositories  →  data sources
                                                         │                 ├─ remote (dio)
                                                         │                 └─ local (drift)
                                                         └─ domain models (immutable)
```

Rules:
1. Widgets hold no business logic and never call `dio` or drift directly.
2. Repositories are the only place that decides between network and cache.
3. **No money arithmetic in Dart.** Amounts are `int` paise from the server and are only formatted for display. Balances, totals and aging always come from the API. The single exception is the offline form, which validates input shape (digits, two decimals, ₹99,999.99 cap) before queuing.
4. Domain models are immutable; every API response is parsed into a model with unknown-field tolerance.
5. Errors are a sealed type: `Offline`, `Unauthorized`, `Validation(message)`, `Conflict(message)`, `RateLimited`, `Server`, `AppTooOld`. UI maps each to one message and one action.

## Folder layout

```
app/
  pubspec.yaml  analysis_options.yaml
  lib/
    main.dart                     bootstrap, ProviderScope, error zone
    app.dart                      MaterialApp.router, theme, locale
    core/
      config.dart                 API_BASE, flavor, build info (--dart-define)
      api/ client.dart interceptors.dart errors.dart
      auth/ token_store.dart session_controller.dart
      format/ money.dart dates.dart
      theme/ colors.dart text.dart
      widgets/ primary_button.dart status_banner.dart empty_state.dart
    data/
      local/ database.dart tables.dart daos/
      remote/ api_service.dart dto/
      repositories/ people_repo.dart ledger_repo.dart dashboard_repo.dart
                    reminders_repo.dart voice_repo.dart settings_repo.dart
      outbox/ outbox_service.dart
    features/
      auth/ dashboard/ accounts/ account_detail/ entry/ voice/
      reminders/ settings/ onboarding/
    l10n/ app_en.arb app_hi.arb
  test/  integration_test/  assets/
```

Each feature folder contains `ui/`, `controller/` and `models/` only if it needs them. Cross-feature code moves to `core/` or `data/`.

## Environments

Flavors `dev`, `staging`, `prod` through `--dart-define-from-file=config/<flavor>.json` (`API_BASE`, `SENTRY_DSN` optional, `SHOW_DEMO_BUTTON`). `prod` disables cleartext HTTP and debug banners. Package ids: `in.voicekhata.app`, `in.voicekhata.app.dev`.

## Conventions

- Files `snake_case.dart`; one public widget per file; widgets under 150 lines or split.
- `const` constructors by default; `flutter analyze` and `dart format` clean before each commit.
- No `print`; use a logger that drops message bodies in release builds and never receives names, amounts, transcripts or phone numbers.
- Every user-visible string comes from ARB files; no hard-coded text in widgets.
- Feature flags: a `Flags` class read from config, for example `photoImport`, `trustScore`, `handsFreeMic`.

## Definition of done for a feature

Controller unit tests, one widget test for each main state (loading, empty, error, content), Hindi and English strings, accessibility labels, offline behaviour stated, no analyzer warnings.
