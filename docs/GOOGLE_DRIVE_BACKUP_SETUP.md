# Google Drive Automatic Backup Setup

Habit Money stores automatic backups privately in the user's Google Drive **`appDataFolder`** using OAuth 2.0 with PKCE and **no backend or client secrets**.

## 1. Google Cloud Console Configuration

1. Open [Google Cloud Console](https://console.cloud.google.com/) and select or create your project.
2. Enable the **Google Drive API** (`APIs & Services` -> `Library` -> `Google Drive API`).
3. Configure the **OAuth Consent Screen**:
   - Choose **External** (or Internal for Workspace testing).
   - Add the non-sensitive/restricted scope:
     - `https://www.googleapis.com/auth/drive.appdata`
   - Do **not** request broad Drive scopes such as `drive` or `drive.file`.
4. Create OAuth 2.0 Client IDs (`APIs & Services` -> `Credentials` -> `Create Credentials` -> `OAuth client ID`):
   - **Android Client IDs** (create one per build variant you distribute):
     - Development: package `com.habitmoney.dev` + debug SHA-1 fingerprint.
     - Preview: package `com.habitmoney.preview` + preview keystore SHA-1 fingerprint.
     - Production: package `com.finhabit` + Play App Signing / release keystore SHA-1 fingerprint.
   - **iOS Client ID** (optional if building iOS):
     - Bundle ID matching `app.config.js` (`com.habitmoney.dev`, `com.habitmoney.preview`, or `com.finhabit`).
   - **Web Client ID** (optional for Expo Web testing).

> **Security:** Never embed an OAuth client secret in the mobile app. `expo-auth-session` uses PKCE (`S256`) for native public clients.

## 2. Environment Variables

Set the following public environment variables in your `.env`, `.env.development`, `.env.preview`, `.env.production`, or EAS Secrets:

```bash
EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=<your-android-client-id>.apps.googleusercontent.com
EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=<your-ios-client-id>.apps.googleusercontent.com
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=<your-web-client-id>.apps.googleusercontent.com
```

`app.config.js` automatically derives the reversed Google client ID redirect scheme (`com.googleusercontent.apps.<id-prefix>`) and registers it in `expo.scheme` alongside `habitmoney`.

## 3. Native Prebuild / Development Build

`expo-auth-session`, `expo-crypto`, `expo-background-task`, and `expo-task-manager` require a custom development build or EAS build (Expo Go does not support custom native redirect schemes or background tasks in production):

```bash
pnpm expo prebuild --clean
pnpm android
```

## 4. Backup Format & Encryption

- Backups are stored in `appDataFolder` as `habitmoney_backup_<timestamp>.json`.
- Up to **2 backups** are retained (latest + 1 previous recovery backup); older files are pruned only after a new upload succeeds.
- Each backup includes `version`, `formatVersion`, `appVersion`, `schemaVersion`, `createdAt`, `checksum` (SHA-256), and `data`.
- Users can optionally configure a **Recovery Passphrase** in Settings to encrypt backups with **AES-256-GCM** (key derived via PBKDF2-SHA256 with a per-backup random 16-byte salt) so encrypted backups can be restored on any device using the same passphrase.
