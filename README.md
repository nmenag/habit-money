# Habit Money 💰📈

Habit Money is a modern, high-performance personal finance tracker built with **React Native** and **Expo**. It empowers users to take control of their financial life through a seamless, localized, and highly organized interface.

<a href="https://play.google.com/store/apps/details?id=com.finhabit">
  <img src="https://play.google.com/intl/en_us/badges/static/images/badges/en_badge_web_generic.png" alt="Get it on Google Play" height="60">
</a>

## 🌟 Key Features

- **Expo Router Navigation**: Modern, file-based routing architecture for robust deep linking and smooth transitions.
- **First-Launch Onboarding**: Auto-detects system language and currency on first launch, providing a completely localized experience backed by a highly stable, asynchronous prepared SQLite statement validation pipeline to ensure transaction safety during initialization.
- **Dynamic Ledger Grid**: Beautiful standalone contained Material Design 3 cards separating Real Income, Expenses, and Remaining Balance with responsive font sizing, directional icon badges, and dynamic container styling for positive vs. negative cash flows.
- **Dedicated Settings Tab**: A centralized hub for managing Accounts, Categories, and Budgets, keeping the main dashboard clean and focused.
- **Interactive Reordering**: Full **Drag & Drop** support for Accounts, Categories, and Budgets, utilizing robust gesture controls (`onLongPress` sort reordering) to ensure vertical list scrolling remains perfectly smooth and free from accidental drag triggers.
- **Category & Account Localizer**: Handled complete locale integration so that editing screens, default category names (e.g. food, rent, entertainment), account types, and input placeholders dynamically translate and initialize in the active language instead of falling back to English.
- **Visual Financial Health**:
  - **Dynamic Dashboard**: Real-time overview of net balance and cash flow, defaulting to the Last 30 Days with dynamic timeline filtering. Surfaces actionable category insights (`top-category`, `category-growth`), excludes archived accounts from active totals, and labels recent transactions from a prior cycle (`Previous cycle`).
  - **Premium Budget Details**: The upgraded `BudgetDetailScreen` replicates the exact high-fidelity credit-card style aggregate ledger of the Accounts detail view, complete with dynamic progress bars, target limits, color-shifting gamified savings insights capsules, and elegant date-grouped transaction aggregation.
  - **Interactive Insights**: Smart analysis of spending growth, savings rates with a dynamic ProgressBar visualizer, frequency alerts, and **Cycle-to-Date Comparisons** that compare the current financial cycle to the same elapsed point in the previous cycle (with an early-cycle guardrail waiting until day 4 once expenses are logged so early days don't skew trends, and adapting to historical data availability requiring > 60 days of history).
  - **Expense Charts**: Beautiful, responsive pie and bar charts visualizing category-wise spending and month-over-month growth.
  - **Income & Expense Category Breakdown**: A combined Insights card with switchable pie charts showing how both income and expenses are distributed across categories for the selected period.
  - **Full WCAG Screen Reader Accessibility**: SVG charts, summaries, and metrics now support native `accessible={true}` and custom `accessibilityLabel` parameters for 100% VoiceOver and TalkBack screen-reader coverage.
  - **WCAG AA Color Contrast**: Contrast utilities in `src/utils/colorUtils.ts` (`getContrastRatio`, `getContrastTextColor`, `getReadableAccentColor`) automatically pick readable text and checkmark colors on user-selected account, category, and budget colors (4.5:1 minimum).

- **Smart Management**:
  - **Account Tracking**: Manage multiple financial sources (Cash, Bank, Credit).
  - **Account & Category Archiving**: Soft-archive accounts or categories to hide them from active lists, dashboard totals, and new transaction forms while preserving all historical transactions, reports, and JSON backups (with protection against archiving the last active account).
  - **Balance Reconciliation**: Adjust an account to its real balance from the account detail screen. Differences are recorded as dedicated `adjustment` transactions (kept out of income/expense totals) that can later be reclassified as an income or expense, preserving ledger integrity.
  - **Custom Cycle Start Day**: Choose the day of the month your financial period begins (e.g., payday) so monthly budgets and reports align with your real cash cycle.
  - **Duplicate-Safe Entry**: Transactions are protected against double submission through an idempotency key (unique index in SQLite), a submission lock hook (`useSubmissionLock`), and navigation locking.
  - **Budgeting**: Define monthly spending limits per category with real-time percentage and remaining balance tracking.
- **Customization & UX**:
  - **Expanded Registry & Palette**: Added pre-seeded icons (`home-city` for Rent, `controller-classic` for Entertainment, `format-list-bulleted` for Other) and pre-seeded colors (`#16A34A` for Salary, `#ff4081` for Gifts, `#ff5722` for Bills & Taxes) directly into editing choice grids.
  - **Ergonomic FAB Placement**: List absolute button offsets optimized to hover close to the bottom tab bar (where no banner ads reside to cause overlaps) for comfortable reachability.
  - **Android 15 Edge-to-Edge Support**: Keyboard handling and bottom sheets adapt to Android 15 insets so forms and inputs are never hidden behind the keyboard or system bars.
  - **Dark Mode Ready**: Sleek, high-contrast layouts utilising themed outline tokens (`theme.colors.outlineVariant`) across all modules (Accounts, Categories, Budgets, Transactions) to ensure beautiful visual boundaries under dark mode.
  - **Local Timezone Support**: Accurate financial reporting based on your device's local time, ensuring transactions align with your real-world calendar.
  - **Smart Reminders**: Automated daily and weekly notifications to help you stay consistent with your financial tracking.

- **Data Mobility & Security**:
  - **Biometric App Lock**: Optional device authentication (`expo-local-authentication` + `expo-secure-store`) to lock the app on launch and when returning from the background.
  - **Export to CSV**: Download full transaction history with date-range filters for external spreadsheet analysis.
  - **JSON Backup & Restore**: Securely export and import all application data to local JSON files for long-term data protection.
- **Compliance & Privacy**:
  - **About the App**: Specialized section for branding, versioning, and developer contact.
  - **Privacy Policy**: Built-in, professional privacy policy compliant with Google Store requirements.
- **Premium Branding & UI**:
  - **High-Resolution Iconography**: Custom, professionally designed app icons for Production and Preview builds.
  - **Android Adaptive Icons**: Full support for adaptive layers (Android 13+ material themed icons).
  - **Android Home Screen Widget**: Dedicated `HabitMoneyWidget` that displays real-time summaries of monthly income/expenses, respects the active system light/dark theme, and includes a deep-link quick action button to open the transaction entry form directly from the home screen.
- **Monetization**: Seamlessly integrated Google Mobile Ads (Banner and Interstitial) with test mode for development.
- **Analytics & Crash Monitoring**: Google Firebase SDK integration (Analytics and Crashlytics) to capture usage trends and improve application stability, utilizing a strict, automated data-sanitization service to ensure no transaction amounts, balances, notes, descriptions, or PII ever leave the device.

## 🛠️ Tech Stack

- **Core**: [Expo SDK 55](https://expo.dev) & React Native 0.83 — [Architecture Details](docs/ARCHITECTURE.md)
- **Telemetry**: [Google Firebase Analytics & Crashlytics](https://firebase.google.com) — [Analytics Details](docs/ANALYTICS.md)
- **Routing**: [Expo Router](https://docs.expo.dev/router/introduction/) (File-based navigation)
- **State**: [Zustand v5](https://github.com/pmndrs/zustand) (Sliced & Persisted state)
- **Database**: [Expo SQLite](https://docs.expo.dev/versions/latest/sdk/sqlite/) (High-performance local storage, WAL mode) — [Schema Details](docs/DATABASE_DESIGN.md)
- **UI Components**: [React Native Paper v5](https://reactnativepaper.com/) (Material Design 3)
- **Performance Lists**: [@shopify/flash-list](https://shopify.github.io/flash-list/) (High-performance FlatList replacement)
- **Gestures & Animation**: [react-native-gesture-handler](https://docs.swmansion.com/react-native-gesture-handler/) & [react-native-reanimated v4](https://docs.swmansion.com/react-native-reanimated/)
- **Drag & Drop**: [react-native-draggable-flatlist](https://github.com/computerjazz/react-native-draggable-flatlist)
- **Visualization**: [react-native-chart-kit](https://github.com/indiespirit/react-native-chart-kit)
- **Utilities**: `date-fns v4`, `expo-localization`

## 📚 Documentation

- [Architecture](docs/ARCHITECTURE.md): Layers, store slices, and services.
- [Database Design](docs/DATABASE_DESIGN.md): SQLite schema, relationships, and indexes.
- [Analytics](docs/ANALYTICS.md): Telemetry events and data sanitization.
- [Design System](DESIGN.md): Colors, typography, and spacing tokens.
- [Privacy Policy](docs/PRIVACY_POLICY.md) · [Terms of Service](docs/TERMS_OF_SERVICE.md)

## 🚀 Getting Started

1. **Clone & Install**

   ```bash
   git clone git@github.com:nmenag/habit-money.git
   cd habit-money
   pnpm install
   ```

2. **Environment Setup**
   Ensure you have your AdMob IDs configured in `.env` (refer to `app.config.js` for required variables).

3. **Launch Development Server**

   ```bash
   pnpm start
   ```

   Physical device connected via USB (localhost): forward the Metro port and start the server on localhost:

   ```bash
   adb reverse tcp:8081 tcp:8081
   pnpm start:localhost
   ```

   Alternatively, you can run the development server via **Docker**:

   ```bash
   docker compose up
   ```

   The container setup is defined in [`Dockerfile`](Dockerfile) and [`docker-compose.yml`](docker-compose.yml).

### 📱 Android Development

For local native development on Android, you can run the app directly on your physical device or an emulator.

#### 🛠️ 1. Requirements (Android SDK)

To build and run the native code locally, you must have the **Android SDK** and **Java Development Kit (JDK)** installed:

- **Android Studio**: Install it to get the necessary build tools and SDKs.
- **Environment Variables**: Configure your shell to include `ANDROID_HOME` (e.g., `~/Android/Sdk`) and add the `platform-tools` and `build-tools` directories to your `PATH`.
- **JDK**: Ensure you have a compatible Java version installed (refer to Expo documentation for the specific version required by SDK 55).

#### 🔌 2. Device Setup (USB Debugging)

To run and debug the app on a physical Android device:

1. **Enable Developer Options**: Go to _Settings > About Phone_ and tap **Build Number** 7 times.
2. **Enable USB Debugging**: In _Settings > System > Developer Options_, toggle on **USB Debugging**. This allows the ADB (Android Debug Bridge) to communicate with your device for installing and debugging the application.
3. **Connect**: Plug your device into your computer via a USB cable and authorize the connection on the device screen.

#### 🚀 3. Run the App

With your device connected or an emulator running, execute:

```bash
pnpm expo run:android
```

This command compiles the native Android project (prebuild) and installs the development build directly onto your device.

#### 🔧 Useful ADB Commands

During development, you may need these common Android Debug Bridge (ADB) commands:

- **List connected devices**: `adb devices`
- **Install an APK**: `adb install path/to/app.apk`
- **Uninstall the app**: `adb uninstall com.habitmoney.dev`
- **Open Dev Menu**: `adb shell input keyevent 82`
- **Forward Metro Port**: `adb reverse tcp:8081 tcp:8081` (Run if the app can't connect to the bundler)
- **View Logs**: `adb logcat` (Filter specifically by `adb logcat *:S ReactNative:V ReactNativeJS:V`)

#### 🧹 Cleaning the Build

If you encounter persistent build errors, you may need to clean the build cache:

```bash
cd android && ./gradlew clean && cd ..
```

#### 🎭 Working with Variants

The app supports different configurations via the `APP_VARIANT` environment variable (defined in `app.config.js`):

- **Development**: `APP_VARIANT=development pnpm expo run:android` (Package: `com.habitmoney.dev`)
- **Preview**: `APP_VARIANT=preview pnpm expo run:android` (Package: `com.habitmoney.preview`)
- **Production**: `pnpm expo run:android` (Package: `com.finhabit`)

#### 📦 Build APK locally

To generate a standalone APK directly on your machine without using EAS Cloud:

1.  **Navigate to the android directory**:

    ```bash
    cd android
    ```

2.  **Generate a Debug APK**:

    ```bash
    ./gradlew assembleDebug
    ```

    The output will be at: `android/app/build/outputs/apk/debug/app-debug.apk`

3.  **Generate a Release APK**:
    ```bash
    ./gradlew assembleRelease
    ```
    The output will be at: `android/app/build/outputs/apk/release/app-release.apk`
    _Note: Ensure you have your signing config (keystore) properly configured for production builds._

#### 📳 Home Screen Widget

Habit Money features a native Android home screen widget (`HabitMoneyWidget`).

1. **Native Prebuild Requirements**: Because the widget runs as native `RemoteViews` layouts and requires a background headless task registered in the Android Manifest, you must run a native build to test it:
   ```bash
   pnpm expo prebuild --platform android --clean
   pnpm expo run:android
   ```
2. **Dynamic Data Updates**: The widget synchronizes with the app's SQLite database. Changes in transactions dynamically trigger updates via `triggerWidgetUpdate()` within the analytics settings store slice.
3. **Expo Go Fallback**: When testing inside Expo Go or an unlinked dev environment, widget updates will fail gracefully with a console warning instead of crashing the app.

## 🧪 Testing

Habit Money includes a comprehensive **unit test suite** powered by **Jest** and **jest-expo**, covering pure domain logic, financial scoring algorithms, utilities, application services, and Zustand state slices with >99% code coverage. In addition, a set of **integration tests** lives under `src/__integration__` and validates cross‑slice interactions (e.g., transaction → account balance, transfers, budget linkage).

### Running Tests

- **Run all tests**:

  ```bash
  pnpm test
  ```

- **Run with coverage report**:

  ```bash
  pnpm test:coverage
  ```

  This displays a summary table in the terminal and generates an interactive HTML report at:

  ```
  coverage/lcov-report/index.html
  ```

  You can open it in your browser (e.g. `xdg-open coverage/lcov-report/index.html` on Linux or `open coverage/lcov-report/index.html` on macOS) to inspect line-by-line coverage for every file.

- **Run in watch mode (interactive development)**:

  ```bash
  pnpm test:watch
  ```

- **Run a specific test suite**:
  ```bash
  pnpm test src/utils/__tests__/scoreCalculator.test.ts
  ```

## 🔄 CI/CD

- **GitHub Actions**:
  - **Continuous Integration**: Every Pull Request to `main` triggers a validation pipeline that runs PR title validation, `expo-doctor`, `lint`, `type-check`, unit tests (`pnpm test`), commitlint, and PR size labeling.
  - **Automated Releases**: Pushes to `main` trigger a release workflow that automatically creates a GitHub Release tagged with the version from `package.json`.
- **Quality Control**:
  - `pnpm test`: Run the full unit test suite.
  - `pnpm test:coverage`: Run unit tests and generate coverage report.
  - `pnpm run doctor`: Validate Expo configuration and dependency health.
  - `pnpm lint`: Maintain code quality and style consistency.
  - `pnpm lint:commit`: Validate commit messages (required for CI).
  - `pnpm check-types`: Ensure full TypeScript type safety.

## ⚙️ Expo & EAS Configuration

This project is configured for **EAS (Expo Application Services)** to handle builds, updates, and distribution.

### `app.config.js`

The application configuration is dynamic and handles three variants: `development`, `preview`, and `production`.

- **Slug**: `fin-habit` (Matches the associated EAS Project ID).
- **Name**: `Habit Money`.
- **Scheme**: `habitmoney`.

### 📦 Deployment & Updates

- **Verified OTA**: Supporting `expo-updates` for seamless Over-The-Air bug fixes and route updates.
- **EAS Build**: Optimized for Android builds across different stages.

  ```bash
  # Production (AAB for Google Play)
  eas build --platform android --profile production

  # Preview (APK for internal testing)
  eas build --platform android --profile preview

  # Development (Development Client for testing native modules)
  eas build --platform android --profile development

  # Development (Development Client for testing native modules) - Local build
   eas build --platform android --profile development --clear-cache --local
  ```

- **Local EAS Builds**: You can also run EAS builds locally on your machine (requires a correctly configured build environment):

  ```bash
  eas build --platform android --profile preview --local
  ```

- **Updates**: Push updates to users without a new store submission.
  ```bash
  eas update --branch main --message "Description of changes"
  ```

## 📄 License

This project is open-source and licensed under the [MIT License](LICENSE).
