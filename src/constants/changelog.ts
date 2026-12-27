export interface ChangelogEntry {
  version: string;
  date: string;
  changes: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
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
