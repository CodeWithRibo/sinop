export interface ChangelogEntry {
  version: string;
  date: string;
  changes: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '1.4.0',
    date: 'December 31, 2026',
    changes: [
      'Added per-account Receive QR Code upload, viewing, and management.',
      'Fixed balance adjustments so they update wallet balances without counting as expenses or budgets.',
    ],
  },
  {
    version: '1.3.0',
    date: 'December 29, 2026',
    changes: [
      'Decoupled Home Spending from cross-interval category budget math, adding a Budgeted vs. Unbudgeted breakdown, local-date filtering, and proper uncategorized expense counting.',
      'Polished the Home Spending bar chart with muted zero-spend bars, relative date labels in Recent activity, and a Manage link on Budget check-in.',
      'Added interval labels and tap-to-navigate support on Budget check-in rows to open Category budget.',
      'Removed the Income tab from Category budget to keep budgeting focused on expenses.',
      'Fixed Safe to Spend pacing for mixed budget intervals by summing per-category daily rates instead of using a single period divisor.',
      'Enhanced the New category sheet with a live preview, expanded evenly spaced icon/color pickers, duplicate checks, and optional inline budget setup.',
      'Removed the % of income budget toggle in favor of fixed peso (₱) amounts.',
      'Added a Budget Detail bottom sheet when tapping active budgets to inspect cycle-scoped spending history and quick actions.',
      'Fixed the Start fresh from now toggle and live Current period preview so toggling ON/OFF/ON accurately restores or excludes older expenses.',
      'Added read-only past-month viewing on Category budget (editing stays limited to current and future months) and a soft, non-blocking low-balance warning when adding expenses.',
      'Theme: Implemented the Pink color palette across the app.',
    ],
  },
  {
    version: '1.2.0',
    date: 'December 27, 2026',
    changes: [
      'Show today\'s and yesterday\'s balances for comparison.',
      'Fixed notification issues.',
      'Added time filtering.',
      'Display the balance for each selected account.',
    ],
  },
  {
    version: '1.1.0',
    date: 'December 5, 2026',
    changes: [
      'Added an in-app About & What\'s New changelog inside Settings.',
      'Improved theme and palette switching consistency across screens.',
      'Refined monthly PDF statement export and local reminder reliability.',
    ],
  },
  {
    version: '1.0.0',
    date: 'Initial Release',
    changes: [
      'Track accounts, transactions, budgets, goals, and debts completely offline.',
      'Support for light, dark, and system appearance modes with custom palettes.',
      'Local daily logging reminders and budget threshold alerts.',
      'Monthly transaction statement export as PDF.',
    ],
  },
];
