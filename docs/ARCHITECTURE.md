# Habit Money: Architecture Documentation

This document outlines the high-level architecture and design patterns used in **Habit Money**.

## 🏗️ System Overview

Habit Money is an Expo-based cross-platform mobile application designed with a **100% Offline-First** philosophy. It prioritizes data privacy and high-speed local processing.

```mermaid
graph TD
    UI[Presentation Layer: Feature Screens & Shared Components]
    NAV[Navigation Layer: Expo Router]
    STORE[State Layer: Zustand Sliced Store]
    DB[Data Layer: SQLite WAL]
    SERVICE[Service Layer: Analytics, Insights & Notifications]
    UTILS[Utility Layer: Formatters, Calculations & Backup]

    UI --> NAV
    UI --> STORE
    STORE --> DB
    STORE --> SERVICE
    SERVICE --> DB
    UI --> UTILS
```

---

## 📂 Project Structure

The codebase follows a **feature-based architecture**. Each domain (dashboard, transactions, accounts, etc.) owns its screens, components, and feature-specific services, colocated under `src/features/<feature-name>/`. Shared, cross-cutting concerns live in dedicated top-level directories.

```
habit-money/
├── app/                        # Expo Router entry: file-based navigation (tabs & stacks)
│   ├── (tabs)/                 # Bottom-tab routes
│   └── *.tsx                   # Stack routes (add-account, add-transaction, budgets, etc.)
├── assets/                     # App icons, splash screen, and static images
├── src/
│   ├── features/               # Feature modules (colocated screens, components & services)
│   │   ├── accounts/
│   │   ├── budgets/
│   │   ├── categories/
│   │   ├── dashboard/
│   │   ├── insights/           # Includes services/ (AnalyticsService, InsightEngine, AnalyticsManager)
│   │   ├── settings/
│   │   └── transactions/
│   ├── shared/
│   │   ├── components/         # Truly reusable UI primitives (cards, modals, pickers…)
│   │   └── hooks/              # Shared hooks (e.g., useSubmissionLock.ts)
│   ├── db/
│   │   └── schema.ts           # Table creation, indexing, and migrations
│   ├── store/
│   │   ├── useStore.ts         # Root Zustand store (combines all slices)
│   │   ├── useFilterStore.ts   # Scoped transaction-filter state
│   │   ├── types.ts            # Global store type definitions
│   │   └── slices/             # Domain slices (accounts, categories, budgets, transactions, settings)
│   ├── services/
│   │   ├── AppLockService.ts   # Biometric / device lock state and verification
│   │   ├── NotificationService.ts
│   │   ├── ProductAnalyticsService.ts # Strongly typed Firebase Analytics & Crashlytics service
│   │   └── ReviewManager.ts    # In-app store review prompt orchestration
│   ├── i18n/                   # Translations (en.ts / es.ts) and locale helpers
│   ├── theme/                  # Color tokens and Material Design 3 theme config
│   ├── constants/              # App-wide constants (colors, icon sets, currencies…)
│   ├── ads/                    # AdMob banner/interstitial wrappers
│   ├── widgets/                # Android home screen widget layout & task handler
│   ├── __integration__/        # Cross-slice integration tests with mock SQLite DB
│   └── utils/
│       ├── categoryGrowth.ts   # Category growth percentage helpers
│       ├── colorUtils.ts       # WCAG AA contrast ratio & readable text/accent helpers
│       ├── csvExport.ts        # CSV generation and sharing
│       ├── dataBackup.ts       # JSON backup and restore logic
│       ├── dateFilters.ts      # Date-range filtering helpers
│       ├── dateUtils.ts        # Local ISO-8601 date formatting utilities
│       ├── formatters.ts       # Currency and number formatting
│       ├── navigationUtils.ts  # Navigation helpers and lock guards
│       ├── responsive.ts       # Screen-size helpers
│       ├── scoreCalculator.ts  # Financial health score computation
│       ├── transactionUtils.ts # Adjustment and transaction sign helpers
│       └── widgetUpdater.tsx   # Android home screen widget update trigger
├── docs/                       # Architecture, database design, and legal docs
└── seeds/                      # Seed data for development and testing
```

---

## 🧩 Architectural Layers

### 1. Presentation, Navigation, & Accessibility

The UI is built with **React Native Paper** (Material Design 3), ensuring a premium, consistent look. Navigation is handled by **Expo Router**, which provides a robust, file-based routing system similar to Next.js.

- **Theme Casting Pattern**: To achieve absolute type safety, we cast standard `useTheme()` to `AppTheme` (e.g. `useTheme<AppTheme>()`). This gives the presentation layer fully typed access to custom branded colors (like `income`, `incomeContainer`, `warningContainer`, and `errorContainer`) without resorting to fragile `(theme.colors as any)` cast overrides.
- **Dynamic Dark Mode Contrast**: Legend containers, settings rows, and card boundaries avoid hardcoded colors. They bind dynamically to theme-level tokens (like `theme.colors.outlineVariant`) across all modules (Accounts, Categories, Budgets, Transactions), ensuring beautiful, premium visual boundaries under both light and dark mode.
- **Universal Accessibility (WCAG)**: Graphical canvases (Pie and Bar SVG charts), summary metric panels, and dynamic progress bars are fitted with native `accessible={true}` configurations and descriptive `accessibilityLabel` parameters to ensure that VoiceOver and TalkBack screen-reader users receive clear, spoken reports of their financial health. Color utilities in `src/utils/colorUtils.ts` enforce WCAG AA contrast ratios (4.5:1 minimum) on user-selected colors.

Each feature module exports its screens and components through a barrel `index.ts`, keeping imports clean and enforcing feature boundaries.

### 2. State Management (Zustand — Sliced Store)

We use **Zustand v5** with a **sliced store pattern** for lightweight, performant state management. Each domain slice lives in `src/store/slices/` and is composed into the root store in `useStore.ts`.

| Slice               | Responsibility                                                |
| ------------------- | ------------------------------------------------------------- |
| `accountsSlice`     | Account CRUD, archiving, and balance management               |
| `categoriesSlice`   | Category CRUD, archiving, and ordering                        |
| `budgetsSlice`      | Budget CRUD and spending-limit tracking                       |
| `transactionsSlice` | Transaction CRUD, transfers, adjustments, filtering, & totals |
| `settingsSlice`     | Language, currency, cycle start day, theme, & notifications   |

- **`useFilterStore`**: Dedicated store for transaction filter state (date range, type, custom boundaries), defaulting to "Last 30 Days" and respecting the user's `cycleStartDay`, keeping filter logic isolated from the main data store.

### 3. Data Persistence (SQLite)

- All financial data is stored **locally** on the device — no cloud sync, no external API calls.
- **`src/db/schema.ts`** handles table creation, indexing, and forward-only migrations.
- **WAL mode** is enabled for improved concurrency and write performance.
- **Async Validation Pipeline**: Critical configuration and initialization transactions utilize fully asynchronous prepared statements to guarantee database thread safety and prevent any main thread locks during dynamic onboarding setup.
- Key indexes on `transactions(date)`, `transactions(accountId)`, and `transactions(categoryId)` ensure fast filtering even with thousands of records.

See [DATABASE_DESIGN.md](DATABASE_DESIGN.md) for the full schema and ERD.

### 4. Service Layer (Analytics, Insights, & Notifications)

- **`AnalyticsService`**, **`InsightEngine`**, and **`AnalyticsManager`** (`src/features/insights/services/`):
  - **`AnalyticsService`**: Queries SQLite directly to compute spending totals, income vs. balance-adjustment breakdowns, and category-level growth rates utilizing flexible `DateRange` objects.
  - **`InsightEngine`**: Wraps `AnalyticsService` to derive actionable insights (savings rate, frequency alerts, financial health score, cycle-to-date and early-cycle comparisons).
  - **`AnalyticsManager`**: Facade that aggregates and computes insight data for the Dashboard and Insights screens, including cycle-to-date comparisons and category breakdowns.
- **`AppLockService`**: Manages biometric/device authentication preferences via `expo-local-authentication` and `expo-secure-store`.
- **`NotificationService`**: Schedules and cancels local daily/weekly reminders via `expo-notifications` to encourage consistent app usage.
- **`ProductAnalyticsService`**: Strongly typed interface wrapping Firebase Analytics and Crashlytics, enforcing automated parameter sanitization to filter out financial details and PII before transmitting logs.
- **`ReviewManager`**: Orchestrates non-intrusive in-app store review pre-prompts and native review requests.

All service logic is decoupled from the UI layer to maximize testability and enable future unit tests.

### 5. Localization (i18n)

Full internationalization is built-in using `expo-localization`. Every user-facing string is keyed in `src/i18n/en.ts` or `src/i18n/es.ts`. On first launch, the **Onboarding** flow auto-detects the system locale and lets the user confirm or override the language and currency before entering the app.

Whenever a new UI string or action label is introduced, keys must be added to **both** `en.ts` and `es.ts` simultaneously. No hardcoded strings are permitted in components — all copy must be consumed through the `t(...)` helper from `useTranslation`.

### 6. Android Home Screen Widget (HabitMoneyWidget)

Habit Money includes a native Android home screen widget built with `react-native-android-widget`.

- **`src/widgets/HabitMoneyWidget.tsx`**: The widget UI component, rendered natively using FlexWidget and TextWidget layout primitives from `react-native-android-widget`. Designed with theme-awareness (supporting light and dark modes) and localization (English/Spanish).
- **`src/widgets/widgetTaskHandler.tsx`**: A headless background task handler registered at the application's entry point (`index.js`). It dynamically initializes SQLite and computes current month financial metrics during background wakeups or scheduled updates.
- **`src/utils/widgetUpdater.tsx`**: Trigger function `triggerWidgetUpdate()` that reads database state and pushes visual updates to the widget. This utility is wired to Zustand state modifications (e.g. `refreshAnalytics` in `settingsSlice`) to update the widget in real-time.

---

## ⚡ Key Design Patterns

- **Feature-Based Architecture**: Screens, components, and feature-specific services are colocated per domain. This keeps the codebase navigable and prevents cross-feature coupling.
- **Barrel Exports**: Each feature exposes a single `index.ts` entry point, enforcing a clean public API for every module.
- **Separation of Concerns**: UI components are responsible only for rendering. Stores handle data fetching, mutations, and derived state. Services handle business logic.
- **Sliced Zustand Store**: State is divided into domain slices and composed at the root store level, making each slice independently understandable and easy to extend.
- **Immutable State**: Zustand stores are updated via pure setter functions to ensure predictable UI updates and simple debugging.
- **Local Timezone ISO-8601 Standardization**: All transaction and filter dates are stored as local ISO-8601 strings (`YYYY-MM-DDTHH:mm:ss.SSS`) using helpers in `src/utils/dateUtils.ts`, ensuring transactions and custom financial cycles align accurately with the user's device calendar.
- **Lazy Rendering**: Complex visual assets (charts, heavy lists) are only rendered when the relevant screen is focused, using `useFocusEffect` and `FlashList` for optimal fluidity.
- **Performance Lists**: `@shopify/flash-list` replaces standard `FlatList` throughout the app, delivering significantly better scroll performance with large transaction datasets.
