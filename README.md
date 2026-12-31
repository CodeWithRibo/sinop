# Sinop (`sinopX`)

An offline-first personal finance and wallet tracking mobile application built with **React Native**, **Expo**, and **SQLite**. Designed for fast local expense logging, multi-wallet management with custom Philippine bank and e-wallet templates, interval-based category budgets, and clean reporting—no internet connection or cloud account required.

![Version](https://img.shields.io/badge/version-1.3.0-EC4899)
![Platform](https://img.shields.io/badge/platform-Android-green)
![Storage](https://img.shields.io/badge/storage-SQLite_(Offline--First)-blue)

---

## Features

### 1. Offline-First Wallet & Transaction Management
- **Local-First Architecture:** All data is stored directly on the device using `expo-sqlite` for instant reads/writes and full privacy without relying on external servers.
- **Custom Philippine Bank & E-Wallet Templates:** Visual wallet cards styled for popular local accounts, including **MariBank**, **GoTyme**, **GrabPay**, **BDO** / **BDO Pay**, and more.
- **Card Rearrangement:** Organize and reorder wallet cards with drag-and-drop guides.
- **Hidden Liability Wallet:** Dedicated hidden wallet support featuring shift-end auto-split logic for managing obligations separately from spendable cash.

### 2. Interval-Based Budgeting & Analytics
- **Category Budgets:** Set fixed-amount budgets per category with configurable intervals and alerts.
- **Plan & Donut Analytics:** Interactive visual breakdowns of spending vs. remaining budget, tracking uncategorized and interval-based spending cleanly.
- **Safe-to-Spend Calculations:** Handles mixed safe-to-spend intervals and allows "start fresh from now" filtering to keep projections accurate.
- **Budget History & Safeguards:** Browse past months in read-only mode while restricting new budget creation to the current or future months.

### 3. Reporting & Utilities
- **PDF & CSV Exports:** Generate shareable financial reports with custom date filtering.
- **Local Notifications:** On-device reminders and budget alerts.
- **High-Contrast Pink UI Theme:** Clean, modern interface featuring a cohesive Pink accent palette (`#EC4899` primary accent, `#DB2777` active states).

---

## Tech Stack

- **Framework:** [React Native](https://reactnative.dev/) with [Expo](https://expo.dev/) (SDK 58)
- **Language:** [TypeScript](https://www.typescriptlang.org/)
- **Local Database:** `expo-sqlite`
- **Build & Tooling:** EAS Build (Android APK), JDK 17, Android SDK

---

## Getting Started

### Prerequisites
- Node.js (LTS recommended)
- npm or yarn
- JDK 17 & Android SDK (for local Android builds)
- [Expo CLI](https://docs.expo.dev/get-started/installation/) / EAS CLI

### Installation

1. **Clone the repository**
   ```bash
   git clone [https://github.com/CodeWithRibo/sinop.git](https://github.com/CodeWithRibo/sinop.git)
   cd sinop
