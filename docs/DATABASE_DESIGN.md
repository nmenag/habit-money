# Habit Money: Database Design Documentation

This document describes the structure and relationships of the local SQLite database used by **Habit Money**.

## 🏗️ Architecture Overview

Habit Money uses **SQLite** through `expo-sqlite`. The database is localized to the user's device, ensuring 100% privacy and offline functionality.

- **Engine**: WAL (Write-Ahead Logging) mode enabled for performance.

---

## 🗺️ Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    ACCOUNTS ||--o{ TRANSACTIONS : "source of"
    CATEGORIES ||--o{ TRANSACTIONS : "assigns to"
    CATEGORIES ||--o{ BUDGETS : "linked to"
    BUDGETS ||--o{ TRANSACTIONS : "limit check"
    ACCOUNTS {
        TEXT id PK "Unique UUID"
        TEXT name "Display Name"
        TEXT type "bank | cash | credit"
        REAL initialBalance "Balance at creation"
        REAL currentBalance "Current calculated balance"
        TEXT color "Hex Code"
        TEXT currency "Default: COP"
        INTEGER displayOrder "Manual sorting"
        INTEGER isArchived "0 = active, 1 = archived"
    }
    CATEGORIES {
        TEXT id PK "Unique UUID"
        TEXT name "Localized Category Name"
        TEXT type "income | expense"
        TEXT icon "MaterialCommunityIcon name"
        TEXT color "Hex Code"
        INTEGER displayOrder "Manual sorting"
        INTEGER isArchived "0 = active, 1 = archived"
    }
    BUDGETS {
        TEXT id PK "Unique UUID"
        TEXT name "Budget Label"
        REAL amount "Monthly spending limit"
        TEXT color "Hex Code"
        TEXT categoryId FK "Associated category"
        INTEGER displayOrder "Manual sorting"
    }
    TRANSACTIONS {
        TEXT id PK "Unique UUID"
        TEXT type "income | expense | transfer | adjustment"
        REAL amount "Value of transaction"
        TEXT date "ISO-8601 local time string"
        TEXT categoryId FK "Category reference"
        TEXT accountId FK "Source account"
        TEXT toAccountId FK "Destination account (transfers)"
        TEXT budgetId FK "Budget reference"
        TEXT note "User remarks"
        TEXT idempotencyKey "Duplicate submission guard"
    }
    GOALS {
        TEXT id PK "Unique UUID (legacy)"
        TEXT name "Goal description"
        REAL targetAmount "Financial target"
        REAL currentAmount "Saved so far"
        TEXT color "Hex Code"
        TEXT icon "Icon name"
        TEXT deadline "ISO target date"
        TEXT status "active | reached"
        INTEGER displayOrder "Manual sorting"
        TEXT type "standard | custom"
        TEXT selectedMonths "JSON month list"
        INTEGER monthsToCover "Default: 6"
    }
    SETTINGS {
        TEXT id PK "Key (e.g., currency)"
        TEXT val "Value"
    }
```

---

## 📄 Table Specifications

### 🏦 `accounts`

| Column           | Type    | Constraints            | Description                                                                                                                   |
| :--------------- | :------ | :--------------------- | :---------------------------------------------------------------------------------------------------------------------------- |
| `id`             | TEXT    | PRIMARY KEY            | Unique identifier for each account.                                                                                           |
| `name`           | TEXT    | NOT NULL               | Personal name given by user.                                                                                                  |
| `type`           | TEXT    | NOT NULL               | `bank`, `cash`, or `credit`.                                                                                                  |
| `initialBalance` | REAL    | NOT NULL               | Starting balance when the account was added.                                                                                  |
| `currentBalance` | REAL    | NOT NULL               | Dynamically updated balance.                                                                                                  |
| `color`          | TEXT    |                        | Hexadecimal representation of UI color.                                                                                       |
| `currency`       | TEXT    | NOT NULL DEFAULT 'COP' | Standard ISO currency code.                                                                                                   |
| `displayOrder`   | INTEGER | DEFAULT 0              | Order for manual reordering in the list.                                                                                      |
| `isArchived`     | INTEGER | NOT NULL DEFAULT 0     | Soft-archive flag (`1` hides the account from active lists, dashboard totals, and new transactions while preserving history). |

### 🏷️ `categories`

| Column         | Type    | Constraints        | Description                                                                                                                 |
| :------------- | :------ | :----------------- | :-------------------------------------------------------------------------------------------------------------------------- |
| `id`           | TEXT    | PRIMARY KEY        | Unique identifier.                                                                                                          |
| `name`         | TEXT    | NOT NULL           | Localized name (e.g., "Food", "Salary").                                                                                    |
| `type`         | TEXT    | DEFAULT 'expense'  | `income` or `expense`.                                                                                                      |
| `icon`         | TEXT    | DEFAULT 'tag'      | MaterialCommunityIcon icon name.                                                                                            |
| `color`        | TEXT    |                    | Category UI color.                                                                                                          |
| `displayOrder` | INTEGER | DEFAULT 0          | Order for manual reordering.                                                                                                |
| `isArchived`   | INTEGER | NOT NULL DEFAULT 0 | Soft-archive flag (`1` hides the category from new transaction forms while preserving historical transactions and reports). |

### 📅 `transactions`

| Column           | Type | Constraints                                      | Description                                                                  |
| :--------------- | :--- | :----------------------------------------------- | :--------------------------------------------------------------------------- |
| `id`             | TEXT | PRIMARY KEY                                      | Unique identifier.                                                           |
| `type`           | TEXT | NOT NULL                                         | `income`, `expense`, `transfer`, or `adjustment`.                            |
| `amount`         | REAL | NOT NULL                                         | Numerical value. Signed for `adjustment` (positive raises the balance).      |
| `date`           | TEXT | NOT NULL                                         | Timestamp of transaction.                                                    |
| `categoryId`     | TEXT | REFERENCES categories (ON DELETE SET NULL)       | Link to the category.                                                        |
| `accountId`      | TEXT | NOT NULL REFERENCES accounts (ON DELETE CASCADE) | Source account.                                                              |
| `toAccountId`    | TEXT | REFERENCES accounts                              | For transfers (Destination account).                                         |
| `budgetId`       | TEXT | REFERENCES budgets                               | Link to a specific budget limit.                                             |
| `note`           | TEXT |                                                  | User description.                                                            |
| `idempotencyKey` | TEXT | UNIQUE (partial, when not null)                  | Client-generated key that prevents duplicate inserts from double submission. |

**Indexes**: `date`, `accountId`, `categoryId`, `toAccountId`, and a partial unique index on `idempotencyKey`.

**Balance adjustments**: Legacy `income`/`expense` rows with the note `Balance Adjustment` / `Ajuste de Saldo` are migrated to `type = 'adjustment'` with a signed amount during `initDb()`.

### 📊 `budgets`

| Column         | Type    | Constraints           | Description                             |
| :------------- | :------ | :-------------------- | :-------------------------------------- |
| `id`           | TEXT    | PRIMARY KEY           | Unique identifier.                      |
| `name`         | TEXT    | NOT NULL              | Budget label/name.                      |
| `amount`       | REAL    | NOT NULL              | Monthly spending limit.                 |
| `color`        | TEXT    |                       | Hexadecimal representation of UI color. |
| `categoryId`   | TEXT    | REFERENCES categories | Associated category (optional).         |
| `displayOrder` | INTEGER | DEFAULT 0             | Order for manual reordering.            |

### 🎯 `goals` (Legacy)

> Retained in `initDb()` for backward compatibility with existing databases. The Goals UI and store slice were removed in v3.x.

| Column           | Type    | Constraints        | Description                             |
| :--------------- | :------ | :----------------- | :-------------------------------------- |
| `id`             | TEXT    | PRIMARY KEY        | Unique identifier.                      |
| `name`           | TEXT    | NOT NULL           | Goal description/name.                  |
| `targetAmount`   | REAL    | NOT NULL           | Financial target amount.                |
| `currentAmount`  | REAL    | DEFAULT 0          | Amount saved so far.                    |
| `color`          | TEXT    |                    | Hexadecimal representation of UI color. |
| `icon`           | TEXT    | DEFAULT 'trophy'   | MaterialCommunityIcon icon name.        |
| `deadline`       | TEXT    |                    | ISO target date.                        |
| `status`         | TEXT    | DEFAULT 'active'   | `active` or `reached`.                  |
| `displayOrder`   | INTEGER | DEFAULT 0          | Order for manual reordering.            |
| `type`           | TEXT    | DEFAULT 'standard' | Legacy goal type.                       |
| `selectedMonths` | TEXT    |                    | Legacy JSON list of selected months.    |
| `monthsToCover`  | INTEGER | DEFAULT 6          | Legacy months-to-cover setting.         |

### ⚙️ `settings`

| Column | Type | Constraints | Description                     |
| :----- | :--- | :---------- | :------------------------------ |
| `id`   | TEXT | PRIMARY KEY | Setting key (e.g., 'currency'). |
| `val`  | TEXT | NOT NULL    | Setting value.                  |

---

## ⚡ Performance Optimization

- **Indexing**: Database includes indexes on `transactions(date)`, `transactions(accountId)`, `transactions(categoryId)`, `transactions(toAccountId)`, and a partial unique index on `transactions(idempotencyKey) WHERE idempotencyKey IS NOT NULL` to ensure fast filtering and duplicate-safe writes even with thousands of records.
- **SQLite Pragmas**: Initialized in `initDb()` with `journal_mode = WAL`, `foreign_keys = ON`, `synchronous = NORMAL`, `cache_size = -2000`, `temp_store = MEMORY`, and `mmap_size = 300000000`.
