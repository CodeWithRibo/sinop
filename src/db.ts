import { useEffect, useRef, useState } from 'react';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';

import type {
  ThemePalette,
  ThemePreference,
} from '@/constants/design-system';

export type AccountType = 'Cash' | 'E-Wallet' | 'Savings' | 'Bank';
export type AccountTemplateGroup = 'Cash' | 'Digital banks & wallets' | 'Traditional banks';
export type PresetAccountIcon =
  | 'wallet'
  | 'account_balance_wallet'
  | 'payments'
  | 'savings'
  | 'account_balance'
  | 'credit_card'
  | 'verified_user'
  | 'business'
  | 'phone_android'
  | 'directions_car'
  | 'flight'
  | 'public'
  | 'redeem'
  | 'home'
  | 'work'
  | 'train'
  | 'eco'
  | 'storefront'
  | 'school'
  | 'favorite'
  | 'restaurant'
  | 'shopping_cart'
  | 'shopping_bag'
  | 'build'
  | 'fitness_center'
  | 'sports_esports'
  | 'bar_chart'
  | 'medical_services'
  | 'directions_boat'
  | 'pedal_bike'
  | 'attach_money';
export type AccountIcon = PresetAccountIcon | `image:${string}`;
export type TransactionType = 'income' | 'expense' | 'transfer';
export type CategoryKind = 'income' | 'expense';

export type AccountTemplate = {
  id: string;
  name: string;
  type: AccountType;
  currency: 'PHP';
  bgColor: string;
  textColor: string;
  icon: PresetAccountIcon;
  group: AccountTemplateGroup;
};

export type AccountSummary = Omit<AccountTemplate, 'id' | 'group' | 'icon'> & {
  id: string;
  icon: AccountIcon;
  templateId: string | null;
  balanceCents: number;
  openingBalanceCents: number;
  createdAt: number;
  isArchived: boolean;
  excludeFromNetWorth: boolean;
  receiveQrUri?: string | null;
};

type AccountTemplateRow = {
  id: string;
  name: string;
  type: AccountType;
  currency: 'PHP';
  bg_color: string;
  text_color: string;
  icon: PresetAccountIcon;
  group_name: AccountTemplateGroup;
};

export type NetWorthSummary = {
  amountCents: number;
  currency: 'PHP';
  accountCount: number;
  transactionCount: number;
  hasData: boolean;
};

export type TodaysSnapshot = {
  spentTodayCents: number;
  dailyBudgetCents: number;
  remainingCents: number;
  hasBudget: boolean;
  hasTransactions: boolean;
};

export type CategoryBudgetProgress = {
  categoryId: string;
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
  allocatedCents: number;
  spentCents: number;
  percentage: number;
  isOverBudget: boolean;
  interval: BudgetInterval;
  allocationType: BudgetAllocationType;
  allocationValue: number;
  rollover: boolean;
  effectiveFrom: number | null;
};

export type BudgetInterval = 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'annual';
export type BudgetAllocationType = 'fixed' | 'percent';
export type PersonalGoal = {
  id: string;
  name: string;
  targetCents: number;
  savedCents: number;
  manualSavedCents: number;
  targetDate: number | null;
  accountId: string | null;
  accountName: string | null;
  icon: string;
  color: string;
  imageUri: string | null;
  createdAt: number;
};
export type DebtRecord = {
  id: string;
  name: string;
  lender: string;
  originalCents: number;
  remainingCents: number;
  dueDate: number | null;
  accountId: string | null;
  accountName: string | null;
  accountIcon: string | null;
  accountTemplateId: string | null;
  createdAt: number;
};

export type RecentTransaction = {
  id: string;
  title: string;
  type: TransactionType;
  amountCents: number;
  timestamp: number;
  accountId: string;
  accountName: string;
  accountBgColor: string;
  accountTextColor: string;
  accountIcon: string;
  categoryName: string | null;
  categoryColor: string | null;
  categoryIcon: string | null;
  transferAccountName: string | null;
  categoryId: string | null;
  transferAccountId: string | null;
  imageUri: string | null;
  isAdjustment?: boolean;
  previousBalanceCents?: number | null;
  newBalanceCents?: number | null;
};

export type AccountTransactionPeriod = 'week' | 'month' | 'all';
export type AccountTransactionType = TransactionType | 'beginning_balance';
export type HistoryTransaction = Omit<RecentTransaction, 'type'> & {
  type: AccountTransactionType;
  direction: 'in' | 'out';
};
export type AccountTransaction = {
  id: string;
  title: string;
  type: AccountTransactionType;
  amountCents: number;
  timestamp: number;
  direction: 'in' | 'out';
  accountId: string;
  transferAccountId: string | null;
  categoryId: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  categoryIcon: string | null;
  transferAccountName: string | null;
  imageUri: string | null;
  isAdjustment?: boolean;
  previousBalanceCents?: number | null;
  newBalanceCents?: number | null;
};

export type SpendingDay = {
  dateKey: string;
  label: string;
  amountCents: number;
};

export type SpendingPeriod = 'day' | 'week' | 'month';
export type WalletIncomePeriod = 'week' | 'month' | 'all';

export type SpendingPeriodSummary = {
  period: SpendingPeriod;
  totalCents: number;
  budgetedCents: number;
  unbudgetedCents: number;
  uncategorizedCents: number;
  hasTransactions: boolean;
  buckets: { key: string; label: string; amountCents: number }[];
};

export type DailyBalance = {
  dateKey: string;
  label: string;
  balanceCents: number;
  incomingCents: number;
  spentCents: number;
};

export type UserMeta = {
  streakCount: number;
  lastActiveDate: string | null;
  themePreference: ThemePreference;
  themePalette: ThemePalette;
  dailyReminderEnabled: boolean;
  dailyReminderHour: number;
  dailyReminderMinute: number;
  budgetAlertsEnabled: boolean;
  hideBalances: boolean;
  nickname: string | null;
};

export type LiveQueryState<T> = {
  data: T | undefined;
  error: Error | null;
  loading: boolean;
};

type LiveQueryListener = () => void;
const liveQueryListeners = new Set<LiveQueryListener>();
const transactionQueues = new WeakMap<SQLiteDatabase, Promise<void>>();

async function runInTransaction(
  db: SQLiteDatabase,
  task: () => Promise<void>
): Promise<void> {
  const previous = transactionQueues.get(db) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const next = previous.then(() => current);
  transactionQueues.set(db, next);

  await previous;
  try {
    await db.withTransactionAsync(task);
  } finally {
    release();
    if (transactionQueues.get(db) === next) {
      transactionQueues.delete(db);
    }
  }
}

const ACCOUNT_TEMPLATES: AccountTemplate[] = [
  {
    id: 'gcash',
    name: 'GCash',
    type: 'E-Wallet',
    currency: 'PHP',
    bgColor: '#1972F9',
    textColor: '#FFFFFF',
    icon: 'account_balance_wallet',
    group: 'Digital banks & wallets',
  },
  {
    id: 'maya',
    name: 'Maya',
    type: 'E-Wallet',
    currency: 'PHP',
    bgColor: '#121212',
    textColor: '#FFFFFF',
    icon: 'payments',
    group: 'Digital banks & wallets',
  },
  {
    id: 'maribank',
    name: 'MariBank',
    type: 'Savings',
    currency: 'PHP',
    bgColor: '#EA5F00',
    textColor: '#FFFFFF',
    icon: 'savings',
    group: 'Digital banks & wallets',
  },
  {
    id: 'gotyme',
    name: 'GoTyme',
    type: 'Bank',
    currency: 'PHP',
    bgColor: '#0A788A',
    textColor: '#FFFFFF',
    icon: 'account_balance',
    group: 'Digital banks & wallets',
  },
  { id: 'cimb', name: 'CIMB', type: 'Savings', currency: 'PHP', bgColor: '#b30808', textColor: '#FFFFFF', icon: 'savings', group: 'Digital banks & wallets' },
  { id: 'grabpay', name: 'GrabPay', type: 'E-Wallet', currency: 'PHP', bgColor: '#02B150', textColor: '#FFFFFF', icon: 'payments', group: 'Digital banks & wallets' },
  { id: 'bpi', name: 'BPI', type: 'Bank', currency: 'PHP', bgColor: '#B11116', textColor: '#FFFFFF', icon: 'account_balance', group: 'Traditional banks' },
  { id: 'bdo', name: 'BDO', type: 'Bank', currency: 'PHP', bgColor: '#043673', textColor: '#FFFFFF', icon: 'account_balance', group: 'Traditional banks' },
  { id: 'rcbc', name: 'RCBC', type: 'Bank', currency: 'PHP', bgColor: '#3783D9', textColor: '#FFFFFF', icon: 'account_balance', group: 'Traditional banks' },
  { id: 'shopeepay', name: 'Shopee Pay', type: 'E-Wallet', currency: 'PHP', bgColor: '#EE4D2D', textColor: '#FFFFFF', icon: 'payments', group: 'Digital banks & wallets' },
  { id: 'bdo_pay', name: 'BDO Pay', type: 'E-Wallet', currency: 'PHP', bgColor: '#043673', textColor: '#FFFFFF', icon: 'payments', group: 'Digital banks & wallets' },
];

const CATEGORY_TEMPLATES = [
  ['expense-other', 'Other', 'expense', 'apps', '#88938C'],
  ['expense-food', 'Food', 'expense', 'restaurant', '#E9A44A'],
  ['expense-shopping', 'Shopping', 'expense', 'shopping_bag', '#DA5B9B'],
  ['expense-transport', 'Transport', 'expense', 'directions_bus', '#5799F5'],
  ['expense-phone', 'Phone', 'expense', 'smartphone', '#9270E7'],
  ['expense-bills', 'Bills', 'expense', 'receipt_long', '#DBB331'],
  ['expense-fun', 'Fun', 'expense', 'sports_esports', '#71B879'],
  ['expense-health', 'Health', 'expense', 'fitness_center', '#EF6464'],
  ['expense-fees', 'Fees', 'expense', 'credit_card', '#D6A63B'],
  ['income-salary', 'Salary', 'income', 'work', '#71B879'],
  ['income-bonus', 'Bonus', 'income', 'redeem', '#9270E7'],
  ['income-freelance', 'Freelance', 'income', 'laptop', '#E9A44A'],
  ['income-commission', 'Commission', 'income', 'bar_chart', '#38A6D8'],
  ['income-business', 'Business', 'income', 'business', '#71B879'],
  ['income-side-hustle', 'Side Hustle', 'income', 'bolt', '#DBB331'],
  ['income-allowance', 'Allowance', 'income', 'account_balance_wallet', '#71B879'],
  ['income-gift', 'Gift', 'income', 'redeem', '#DA5B9B'],
  ['income-refund', 'Refund', 'income', 'refresh', '#9270E7'],
  ['income-cashback', 'Cashback', 'income', 'payments', '#35B4A7'],
  ['income-interest', 'Interest', 'income', 'paid', '#38A6D8'],
  ['income-dividend', 'Dividend', 'income', 'pie_chart', '#71B879'],
  ['income-rental', 'Rental', 'income', 'home', '#E9A44A'],
  ['income-other', 'Other', 'income', 'more_horiz', '#88938C'],
] as const;

export async function initializeDatabase(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS account_templates (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('Cash', 'E-Wallet', 'Savings', 'Bank')),
      currency TEXT NOT NULL DEFAULT 'PHP' CHECK (currency = 'PHP'),
      bg_color TEXT NOT NULL,
      text_color TEXT NOT NULL,
      icon TEXT NOT NULL,
      group_name TEXT NOT NULL DEFAULT 'Traditional banks'
    );

    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('Cash', 'E-Wallet', 'Savings', 'Bank')),
      currency TEXT NOT NULL DEFAULT 'PHP' CHECK (currency = 'PHP'),
      balance_cents INTEGER NOT NULL DEFAULT 0,
      bg_color TEXT NOT NULL,
      text_color TEXT NOT NULL,
      icon TEXT NOT NULL,
      template_id TEXT,
      is_template INTEGER NOT NULL DEFAULT 0 CHECK (is_template IN (0, 1)),
      is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
      exclude_from_net_worth INTEGER NOT NULL DEFAULT 0 CHECK (exclude_from_net_worth IN (0, 1)),
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS wallet_account_order (
      account_id TEXT PRIMARY KEY NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      position INTEGER NOT NULL CHECK (position >= 0)
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('income', 'expense')),
      icon TEXT NOT NULL,
      color TEXT NOT NULL,
      is_template INTEGER NOT NULL DEFAULT 0 CHECK (is_template IN (0, 1)),
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS hidden_category_templates (
      template_id TEXT PRIMARY KEY NOT NULL
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY NOT NULL,
      account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      transfer_account_id TEXT REFERENCES accounts(id) ON DELETE RESTRICT,
      category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
      type TEXT NOT NULL CHECK (type IN ('income', 'expense', 'transfer')),
      timestamp INTEGER NOT NULL,
      image_uri TEXT,
      CHECK (
        (type = 'transfer' AND transfer_account_id IS NOT NULL AND category_id IS NULL)
        OR
        (type IN ('income', 'expense') AND transfer_account_id IS NULL)
      )
    );

    CREATE TABLE IF NOT EXISTS budgets (
      id TEXT PRIMARY KEY NOT NULL,
      month TEXT NOT NULL UNIQUE,
      total_limit_cents INTEGER NOT NULL CHECK (total_limit_cents >= 0),
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS budget_category_limits (
      budget_id TEXT NOT NULL REFERENCES budgets(id) ON DELETE CASCADE,
      category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      allocated_amount_cents INTEGER NOT NULL CHECK (allocated_amount_cents >= 0),
      interval TEXT NOT NULL DEFAULT 'monthly'
        CHECK (interval IN ('daily', 'weekly', 'biweekly', 'monthly', 'annual')),
      allocation_type TEXT NOT NULL DEFAULT 'fixed'
        CHECK (allocation_type IN ('fixed', 'percent')),
      allocation_value INTEGER NOT NULL DEFAULT 0 CHECK (allocation_value >= 0),
      rollover INTEGER NOT NULL DEFAULT 0 CHECK (rollover IN (0, 1)),
      effective_from INTEGER,
      PRIMARY KEY (budget_id, category_id)
    );

    CREATE TABLE IF NOT EXISTS personal_goals (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      target_cents INTEGER NOT NULL CHECK (target_cents > 0),
      saved_cents INTEGER NOT NULL DEFAULT 0 CHECK (saved_cents >= 0),
      target_date INTEGER,
      icon TEXT NOT NULL DEFAULT 'savings',
      color TEXT NOT NULL DEFAULT '#71B879',
      image_uri TEXT,
      account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS debts (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      lender TEXT NOT NULL,
      original_cents INTEGER NOT NULL CHECK (original_cents > 0),
      remaining_cents INTEGER NOT NULL CHECK (remaining_cents >= 0),
      due_date INTEGER,
      account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_meta (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      streak_count INTEGER NOT NULL DEFAULT 0 CHECK (streak_count >= 0),
      last_active_date TEXT,
      theme_preference TEXT NOT NULL DEFAULT 'dark'
        CHECK (theme_preference IN ('dark', 'light')),
      hide_balances INTEGER NOT NULL DEFAULT 0 CHECK (hide_balances IN (0, 1)),
      nickname TEXT
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      appearance_mode TEXT NOT NULL DEFAULT 'dark'
        CHECK (appearance_mode IN ('dark', 'light', 'system')),
      theme_palette TEXT NOT NULL DEFAULT 'forest'
        CHECK (theme_palette IN ('forest', 'ocean', 'warm')),
      daily_reminder_enabled INTEGER NOT NULL DEFAULT 0 CHECK (daily_reminder_enabled IN (0, 1)),
      daily_reminder_hour INTEGER NOT NULL DEFAULT 20 CHECK (daily_reminder_hour BETWEEN 0 AND 23),
      daily_reminder_minute INTEGER NOT NULL DEFAULT 0 CHECK (daily_reminder_minute BETWEEN 0 AND 59),
      budget_alerts_enabled INTEGER NOT NULL DEFAULT 0 CHECK (budget_alerts_enabled IN (0, 1))
    );

    CREATE TABLE IF NOT EXISTS budget_alert_log (
      category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      period_start INTEGER NOT NULL,
      threshold INTEGER NOT NULL CHECK (threshold IN (80, 100)),
      notified_at INTEGER NOT NULL,
      PRIMARY KEY (category_id, period_start, threshold)
    );

    CREATE INDEX IF NOT EXISTS transactions_timestamp_type_idx
      ON transactions(timestamp, type);
    CREATE INDEX IF NOT EXISTS transactions_category_timestamp_idx
      ON transactions(category_id, timestamp);

    INSERT OR IGNORE INTO user_meta (id) VALUES (1);
    INSERT OR IGNORE INTO app_settings (id, appearance_mode)
    SELECT id, theme_preference FROM user_meta WHERE id = 1;
    PRAGMA user_version = 1;
  `);

  await runInTransaction(db, async () => {
    await db.runAsync(
      `DELETE FROM transactions
       WHERE id IN (
         'demo-tx-food',
         'demo-tx-transport',
         'demo-tx-coffee',
         'demo-tx-salary'
       )`
    );
    await db.runAsync(
      `DELETE FROM budgets WHERE id = 'demo-budget-current-month'`
    );
    await db.runAsync(
      `DELETE FROM accounts WHERE id IN ('demo-cash', 'demo-gcash', 'demo-maribank')`
    );
    await db.execAsync('DROP TABLE IF EXISTS app_meta');
  });

  const accountColumns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(accounts)');
  const accountColumnNames = new Set(accountColumns.map((column) => column.name));
  if (!accountColumnNames.has('is_archived')) {
    await db.execAsync(
      'ALTER TABLE accounts ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1))'
    );
  }
  if (!accountColumnNames.has('exclude_from_net_worth')) {
    await db.execAsync(
      'ALTER TABLE accounts ADD COLUMN exclude_from_net_worth INTEGER NOT NULL DEFAULT 0 CHECK (exclude_from_net_worth IN (0, 1))'
    );
  }
  if (!accountColumnNames.has('template_id')) {
    await db.execAsync('ALTER TABLE accounts ADD COLUMN template_id TEXT');
  }
  if (!accountColumnNames.has('receive_qr_uri')) {
    await db.execAsync('ALTER TABLE accounts ADD COLUMN receive_qr_uri TEXT');
  }
  const transactionColumns = await db.getAllAsync<{ name: string }>(
    'PRAGMA table_info(transactions)'
  );
  const transactionColumnNames = new Set(transactionColumns.map((column) => column.name));
  if (!transactionColumnNames.has('image_uri')) {
    await db.execAsync('ALTER TABLE transactions ADD COLUMN image_uri TEXT');
  }
  if (!transactionColumnNames.has('is_adjustment')) {
    await db.execAsync('ALTER TABLE transactions ADD COLUMN is_adjustment INTEGER NOT NULL DEFAULT 0');
  }
  if (!transactionColumnNames.has('previous_balance_cents')) {
    await db.execAsync('ALTER TABLE transactions ADD COLUMN previous_balance_cents INTEGER');
  }
  if (!transactionColumnNames.has('new_balance_cents')) {
    await db.execAsync('ALTER TABLE transactions ADD COLUMN new_balance_cents INTEGER');
  }
  const budgetLimitColumns = await db.getAllAsync<{ name: string }>(
    'PRAGMA table_info(budget_category_limits)'
  );
  const budgetLimitColumnNames = new Set(budgetLimitColumns.map((column) => column.name));
  if (!budgetLimitColumnNames.has('interval')) {
    await db.execAsync(
      "ALTER TABLE budget_category_limits ADD COLUMN interval TEXT NOT NULL DEFAULT 'monthly'"
    );
  }
  if (!budgetLimitColumnNames.has('allocation_type')) {
    await db.execAsync(
      "ALTER TABLE budget_category_limits ADD COLUMN allocation_type TEXT NOT NULL DEFAULT 'fixed'"
    );
  }
  if (!budgetLimitColumnNames.has('allocation_value')) {
    await db.execAsync(
      'ALTER TABLE budget_category_limits ADD COLUMN allocation_value INTEGER NOT NULL DEFAULT 0'
    );
  }
  if (!budgetLimitColumnNames.has('rollover')) {
    await db.execAsync(
      'ALTER TABLE budget_category_limits ADD COLUMN rollover INTEGER NOT NULL DEFAULT 0'
    );
  }
  if (!budgetLimitColumnNames.has('effective_from')) {
    await db.execAsync(
      'ALTER TABLE budget_category_limits ADD COLUMN effective_from INTEGER'
    );
  }
  const personalGoalColumns = await db.getAllAsync<{ name: string }>(
    'PRAGMA table_info(personal_goals)'
  );
  if (!personalGoalColumns.some((column) => column.name === 'image_uri')) {
    await db.execAsync('ALTER TABLE personal_goals ADD COLUMN image_uri TEXT');
  }
  if (!personalGoalColumns.some((column) => column.name === 'account_id')) {
    await db.execAsync(
      'ALTER TABLE personal_goals ADD COLUMN account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL'
    );
  }
  const userMetaColumns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(user_meta)');
  if (!userMetaColumns.some((column) => column.name === 'nickname')) {
    await db.execAsync('ALTER TABLE user_meta ADD COLUMN nickname TEXT');
  }

  const templateColumns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(account_templates)');
  if (!templateColumns.some((column) => column.name === 'group_name')) {
    await db.execAsync(
      "ALTER TABLE account_templates ADD COLUMN group_name TEXT NOT NULL DEFAULT 'Traditional banks'"
    );
  }

  for (const template of ACCOUNT_TEMPLATES) {
    await db.runAsync(
      `INSERT INTO account_templates
        (id, name, type, currency, bg_color, text_color, icon, group_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         type = excluded.type,
         currency = excluded.currency,
         bg_color = excluded.bg_color,
         text_color = excluded.text_color,
         icon = excluded.icon,
         group_name = excluded.group_name`,
      template.id,
      template.name,
      template.type,
      template.currency,
      template.bgColor,
      template.textColor,
      template.icon,
      template.group
    );
  }

  for (const [id, name, kind, icon, color] of CATEGORY_TEMPLATES) {
    const categoryId = `template-${id}`;
    const hidden = await db.getFirstAsync<{ template_id: string }>(
      'SELECT template_id FROM hidden_category_templates WHERE template_id = ?',
      categoryId
    );
    if (!hidden) {
      await db.runAsync(
        `INSERT OR IGNORE INTO categories
          (id, name, kind, icon, color, is_template, created_at)
         VALUES (?, ?, ?, ?, ?, 1, ?)`,
        categoryId,
        name,
        kind,
        icon,
        color,
        Date.now()
      );
    }
  }
  const legacyDemoCategories = [
    ['demo-food', 'template-expense-food'],
    ['demo-transport', 'template-expense-transport'],
    ['demo-bills', 'template-expense-bills'],
    ['demo-salary', 'template-income-salary'],
  ] as const;
  for (const [legacyId, templateId] of legacyDemoCategories) {
    await db.runAsync(
      'UPDATE transactions SET category_id = ? WHERE category_id = ?',
      templateId,
      legacyId
    );
    await db.runAsync(
      'UPDATE budget_category_limits SET category_id = ? WHERE category_id = ?',
      templateId,
      legacyId
    );
    await db.runAsync('DELETE FROM categories WHERE id = ?', legacyId);
  }

  const currentTemplateIds = new Set(ACCOUNT_TEMPLATES.map((template) => template.id));
  const storedTemplates = await db.getAllAsync<{ id: string }>(
    'SELECT id FROM account_templates'
  );
  for (const template of storedTemplates) {
    if (!currentTemplateIds.has(template.id)) {
      await db.runAsync('DELETE FROM account_templates WHERE id = ?', template.id);
    }
  }
  await db.runAsync(`
    UPDATE accounts
    SET template_id = (
      SELECT templates.id
      FROM account_templates AS templates
      WHERE templates.name = accounts.name COLLATE NOCASE
        AND templates.icon = accounts.icon
      LIMIT 1
    )
    WHERE template_id IS NULL
      AND is_template = 0
      AND icon NOT LIKE 'image:%'
      AND EXISTS (
        SELECT 1
        FROM account_templates AS templates
        WHERE templates.name = accounts.name COLLATE NOCASE
          AND templates.icon = accounts.icon
      )
  `);
}

export async function getNetWorth(db: SQLiteDatabase): Promise<NetWorthSummary> {
  const row = await db.getFirstAsync<{
    account_count: number;
    transaction_count: number;
    amount_cents: number;
  }>(`
    SELECT
      COUNT(DISTINCT a.id) AS account_count,
      (SELECT COUNT(*) FROM transactions) AS transaction_count,
      COALESCE(SUM(
        a.balance_cents + COALESCE(activity.amount_cents, 0)
      ), 0) AS amount_cents
    FROM accounts a
    LEFT JOIN (
      SELECT account_id, SUM(amount_cents) AS amount_cents
      FROM (
        SELECT
          account_id,
          CASE type
            WHEN 'income' THEN amount_cents
            WHEN 'expense' THEN -amount_cents
            WHEN 'transfer' THEN -amount_cents
          END AS amount_cents
        FROM transactions
        WHERE type IN ('income', 'expense', 'transfer')
        UNION ALL
        SELECT transfer_account_id AS account_id, amount_cents
        FROM transactions
        WHERE type = 'transfer'
      )
      GROUP BY account_id
    ) activity ON activity.account_id = a.id
    WHERE a.is_template = 0
      AND a.is_archived = 0
      AND a.exclude_from_net_worth = 0
  `);

  const accountCount = row?.account_count ?? 0;
  const transactionCount = row?.transaction_count ?? 0;
  return {
    amountCents: row?.amount_cents ?? 0,
    currency: 'PHP',
    accountCount,
    transactionCount,
    hasData: accountCount > 0 || transactionCount > 0,
  };
}

export async function getAccountsWithBalances(db: SQLiteDatabase): Promise<AccountSummary[]> {
  const rows = await db.getAllAsync<{
    id: string;
    name: string;
    type: AccountType;
    currency: 'PHP';
    bg_color: string;
    text_color: string;
    icon: AccountIcon;
    template_id: string | null;
    created_at: number;
    balance_cents: number;
    opening_balance_cents: number;
    is_archived: number;
    exclude_from_net_worth: number;
    receive_qr_uri: string | null;
  }>(`
    SELECT
      a.id,
      a.name,
      a.type,
      a.currency,
      COALESCE(account_templates.bg_color, a.bg_color) AS bg_color,
      COALESCE(account_templates.text_color, a.text_color) AS text_color,
      a.icon,
      a.template_id,
      a.created_at,
      a.balance_cents AS opening_balance_cents,
      a.is_archived,
      a.exclude_from_net_worth,
      a.receive_qr_uri,
      a.balance_cents + COALESCE(SUM(
        CASE
          WHEN t.account_id = a.id AND t.type = 'income' THEN t.amount_cents
          WHEN t.account_id = a.id AND t.type IN ('expense', 'transfer') THEN -t.amount_cents
          WHEN t.transfer_account_id = a.id AND t.type = 'transfer' THEN t.amount_cents
          ELSE 0
        END
      ), 0) AS balance_cents
    FROM accounts a
    LEFT JOIN transactions t
      ON t.account_id = a.id
      OR (t.type = 'transfer' AND t.transfer_account_id = a.id)
    LEFT JOIN wallet_account_order
      ON wallet_account_order.account_id = a.id
    LEFT JOIN account_templates
      ON account_templates.id = a.template_id
    WHERE a.is_template = 0
    GROUP BY a.id
    ORDER BY
      CASE WHEN wallet_account_order.account_id IS NULL THEN 1 ELSE 0 END,
      wallet_account_order.position,
      a.created_at DESC
  `);

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    type: row.type,
    currency: row.currency,
    bgColor: row.bg_color,
    textColor: row.text_color,
    icon: row.icon,
    templateId: row.template_id,
    balanceCents: row.balance_cents,
    openingBalanceCents: row.opening_balance_cents,
    createdAt: row.created_at,
    isArchived: row.is_archived === 1,
    excludeFromNetWorth: row.exclude_from_net_worth === 1,
    receiveQrUri: row.receive_qr_uri ?? null,
  }));
}

export async function getDailyBalanceTrend(
  db: SQLiteDatabase,
  now: Date = new Date()
): Promise<DailyBalance[]> {
  const firstDay = new Date(now);
  firstDay.setHours(0, 0, 0, 0);
  firstDay.setDate(firstDay.getDate() - 6);
  const end = new Date(now);
  end.setHours(0, 0, 0, 0);
  end.setDate(end.getDate() + 1);
  const [baseRow, newAccounts, priorRow, transactions] = await Promise.all([
    db.getFirstAsync<{ amount_cents: number }>(
      `SELECT COALESCE(SUM(balance_cents), 0) AS amount_cents
       FROM accounts
       WHERE is_template = 0 AND is_archived = 0 AND exclude_from_net_worth = 0
         AND created_at < ?`,
      firstDay.getTime()
    ),
    db.getAllAsync<{ created_at: number; balance_cents: number }>(
      `SELECT created_at, balance_cents
       FROM accounts
       WHERE is_template = 0 AND is_archived = 0 AND exclude_from_net_worth = 0
         AND created_at >= ? AND created_at < ?
       ORDER BY created_at`,
      firstDay.getTime(),
      end.getTime()
    ),
    db.getFirstAsync<{ amount_cents: number }>(
      `SELECT COALESCE(SUM(amount_cents), 0) AS amount_cents
       FROM (
         SELECT CASE t.type WHEN 'income' THEN t.amount_cents ELSE -t.amount_cents END AS amount_cents
         FROM transactions t
         JOIN accounts a ON a.id = t.account_id
         WHERE t.timestamp < ? AND t.type IN ('income', 'expense')
           AND a.is_template = 0 AND a.is_archived = 0 AND a.exclude_from_net_worth = 0
         UNION ALL
         SELECT -t.amount_cents
         FROM transactions t
         JOIN accounts a ON a.id = t.account_id
         WHERE t.timestamp < ? AND t.type = 'transfer'
           AND a.is_template = 0 AND a.is_archived = 0 AND a.exclude_from_net_worth = 0
         UNION ALL
         SELECT t.amount_cents
         FROM transactions t
         JOIN accounts a ON a.id = t.transfer_account_id
         WHERE t.timestamp < ? AND t.type = 'transfer'
           AND a.is_template = 0 AND a.is_archived = 0 AND a.exclude_from_net_worth = 0
       )`,
      firstDay.getTime(),
      firstDay.getTime(),
      firstDay.getTime()
    ),
    db.getAllAsync<{
      timestamp: number;
      amount_cents: number;
      type: TransactionType | 'transfer_in' | 'transfer_out';
      is_adjustment: number;
    }>(
      `SELECT timestamp, amount_cents, type, is_adjustment FROM (
         SELECT t.timestamp, t.amount_cents, t.type, COALESCE(t.is_adjustment, 0) AS is_adjustment
         FROM transactions t
         JOIN accounts a ON a.id = t.account_id
         WHERE t.timestamp >= ? AND t.timestamp < ? AND t.type IN ('income', 'expense')
           AND a.is_template = 0 AND a.is_archived = 0 AND a.exclude_from_net_worth = 0
         UNION ALL
         SELECT t.timestamp, t.amount_cents, 'transfer_out' AS type, 0 AS is_adjustment
         FROM transactions t
         JOIN accounts a ON a.id = t.account_id
         WHERE t.timestamp >= ? AND t.timestamp < ? AND t.type = 'transfer'
           AND a.is_template = 0 AND a.is_archived = 0 AND a.exclude_from_net_worth = 0
         UNION ALL
         SELECT t.timestamp, t.amount_cents, 'transfer_in' AS type, 0 AS is_adjustment
         FROM transactions t
         JOIN accounts a ON a.id = t.transfer_account_id
         WHERE t.timestamp >= ? AND t.timestamp < ? AND t.type = 'transfer'
           AND a.is_template = 0 AND a.is_archived = 0 AND a.exclude_from_net_worth = 0
       )
       ORDER BY timestamp`,
      firstDay.getTime(),
      end.getTime(),
      firstDay.getTime(),
      end.getTime(),
      firstDay.getTime(),
      end.getTime()
    ),
  ]);

  let balance = (baseRow?.amount_cents ?? 0) + (priorRow?.amount_cents ?? 0);
  let transactionIndex = 0;
  let newAccountIndex = 0;
  return Array.from({ length: 7 }, (_, index) => {
    const dayStart = new Date(firstDay);
    dayStart.setDate(firstDay.getDate() + index);
    const dayEnd = new Date(dayStart);
    dayEnd.setDate(dayEnd.getDate() + 1);
    while (
      newAccountIndex < newAccounts.length &&
      newAccounts[newAccountIndex].created_at < dayEnd.getTime()
    ) {
      balance += newAccounts[newAccountIndex].balance_cents;
      newAccountIndex += 1;
    }
    let incomingCents = 0;
    let spentCents = 0;
    while (
      transactionIndex < transactions.length &&
      transactions[transactionIndex].timestamp < dayEnd.getTime()
    ) {
      const transaction = transactions[transactionIndex];
      if (transaction.type === 'income') {
        if (!transaction.is_adjustment) incomingCents += transaction.amount_cents;
        balance += transaction.amount_cents;
      } else if (transaction.type === 'expense') {
        if (!transaction.is_adjustment) spentCents += transaction.amount_cents;
        balance -= transaction.amount_cents;
      } else {
        balance += transaction.type === 'transfer_in'
          ? transaction.amount_cents
          : -transaction.amount_cents;
      }
      transactionIndex += 1;
    }
    return {
      dateKey: getLocalDateKey(dayStart),
      label: new Intl.DateTimeFormat(undefined, { weekday: 'narrow' }).format(dayStart),
      balanceCents: balance,
      incomingCents,
      spentCents,
    };
  });
}

export async function getRecentIncome(
  db: SQLiteDatabase,
  period: WalletIncomePeriod = 'week',
  now: Date = new Date(),
  limit = 5
): Promise<RecentTransaction[]> {
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new Error('Recent income limit must be an integer between 1 and 50.');
  }
  let startTimestamp: number | null = null;
  if (period === 'week') {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - 6);
    startTimestamp = start.getTime();
  } else if (period === 'month') {
    startTimestamp = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  }
  const rows = await db.getAllAsync<{
    id: string;
    title: string;
    amount_cents: number;
    timestamp: number;
    account_id: string;
    account_name: string;
    account_bg_color: string;
    account_text_color: string;
    account_icon: string;
    category_id: string | null;
    category_name: string | null;
    category_color: string | null;
    category_icon: string | null;
    transfer_account_id: string | null;
    image_uri: string | null;
  }>(
    `SELECT
       t.id,
       t.title,
       t.amount_cents,
       t.timestamp,
       a.id AS account_id,
       a.name AS account_name,
       a.bg_color AS account_bg_color,
       a.text_color AS account_text_color,
       a.icon AS account_icon,
       t.category_id,
       t.transfer_account_id,
       t.image_uri,
       c.name AS category_name,
       c.color AS category_color,
       c.icon AS category_icon
     FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.type = 'income'
       AND COALESCE(t.is_adjustment, 0) = 0
       AND (? IS NULL OR t.timestamp >= ?)
       AND t.timestamp <= ?
     ORDER BY t.timestamp DESC, t.id DESC
     LIMIT ?`,
    startTimestamp,
    startTimestamp,
    now.getTime(),
    limit
  );
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    type: 'income',
    amountCents: row.amount_cents,
    timestamp: row.timestamp,
    accountId: row.account_id,
    accountName: row.account_name,
    accountBgColor: row.account_bg_color,
    accountTextColor: row.account_text_color,
    accountIcon: row.account_icon,
    categoryName: row.category_name,
    categoryColor: row.category_color,
    categoryIcon: row.category_icon,
    transferAccountName: null,
    categoryId: row.category_id,
    transferAccountId: row.transfer_account_id,
    imageUri: row.image_uri,
  }));
}

export async function saveWalletAccountOrder(
  db: SQLiteDatabase,
  accountIds: string[]
): Promise<void> {
  if (new Set(accountIds).size !== accountIds.length) {
    throw new Error('Account order cannot contain duplicate accounts.');
  }
  await runInTransaction(db, async () => {
    await db.runAsync('DELETE FROM wallet_account_order');
    for (const [position, accountId] of accountIds.entries()) {
      await db.runAsync(
        'INSERT INTO wallet_account_order (account_id, position) VALUES (?, ?)',
        accountId,
        position
      );
    }
  });
  notifyLiveQueries();
}

export async function getTodaysSnapshot(
  db: SQLiteDatabase,
  now: Date = new Date()
): Promise<TodaysSnapshot> {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const month = getMonthKey(now);

  const [spentRow, budget] = await Promise.all([
    db.getFirstAsync<{ spent_cents: number; transaction_count: number }>(
      `SELECT COALESCE(SUM(amount_cents), 0) AS spent_cents, COUNT(*) AS transaction_count
       FROM transactions
       WHERE type = 'expense' AND COALESCE(is_adjustment, 0) = 0 AND timestamp >= ? AND timestamp < ?`,
      start.getTime(),
      end.getTime()
    ),
    db.getFirstAsync<{ total_limit_cents: number }>(
      'SELECT total_limit_cents FROM budgets WHERE month = ?',
      month
    ),
  ]);

  const totalDaysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const spentTodayCents = spentRow?.spent_cents ?? 0;
  const categoryBudgets = await getCategoryBudgetProgress(db, month);
  const configuredExpenseBudgets = categoryBudgets.filter((item) => item.kind === 'expense');
  const dailyBudgetCents = configuredExpenseBudgets.length
    ? configuredExpenseBudgets.reduce(
        (total, item) => total + normalizeBudgetToPeriodCents(item.allocatedCents, item.interval, 'day', now),
        0
      )
    : budget?.total_limit_cents
      ? Math.round(budget.total_limit_cents / totalDaysInMonth)
      : 0;

  return {
    spentTodayCents,
    dailyBudgetCents,
    remainingCents: dailyBudgetCents - spentTodayCents,
    hasBudget: Boolean(budget?.total_limit_cents) || configuredExpenseBudgets.length > 0,
    hasTransactions: (spentRow?.transaction_count ?? 0) > 0,
  };
}

export async function getCategoryBudgetProgress(
  db: SQLiteDatabase,
  month: string = getMonthKey(),
  kind: CategoryKind | 'all' = 'expense'
): Promise<CategoryBudgetProgress[]> {
  validateMonth(month);
  const rows = await db.getAllAsync<{
    category_id: string;
    name: string;
    icon: string;
    color: string;
    kind: CategoryKind;
    allocated_cents: number;
    interval: BudgetInterval;
    allocation_type: BudgetAllocationType;
    allocation_value: number;
    rollover: number;
    effective_from: number | null;
  }>(
    `SELECT
       c.id AS category_id,
       c.name AS name,
       c.icon AS icon,
       c.color AS color,
       c.kind,
       l.allocated_amount_cents AS allocated_cents,
       l.interval,
       l.allocation_type,
       l.allocation_value,
       l.rollover,
       l.effective_from
     FROM budget_category_limits l
     JOIN budgets b ON b.id = l.budget_id
     JOIN categories c ON c.id = l.category_id
     WHERE b.month = ? AND (? = 'all' OR c.kind = ?)
     ORDER BY c.name COLLATE NOCASE`,
    month,
    kind,
    kind
  );

  const now = new Date();
  const monthStart = getMonthBounds(month);
  const currentMonth = getMonthKey(now) === month;
  const progress = await Promise.all(rows.map(async (row) => {
    const bounds = currentMonth ? getIntervalBounds(row.interval, now) : monthStart;
    const effectiveStart = row.effective_from !== null
      ? Math.max(bounds.start, row.effective_from)
      : bounds.start;
    const transactionType = row.kind;
    const [spentRow, incomeRow] = await Promise.all([
      db.getFirstAsync<{ amount_cents: number }>(
        `SELECT COALESCE(SUM(amount_cents), 0) AS amount_cents
         FROM transactions
         WHERE category_id = ? AND type = ? AND COALESCE(is_adjustment, 0) = 0 AND timestamp >= ? AND timestamp < ?`,
        row.category_id,
        transactionType,
        effectiveStart,
        bounds.end
      ),
      row.allocation_type === 'percent'
        ? db.getFirstAsync<{ amount_cents: number }>(
            `SELECT COALESCE(SUM(amount_cents), 0) AS amount_cents
             FROM transactions
             WHERE type = 'income' AND COALESCE(is_adjustment, 0) = 0 AND timestamp >= ? AND timestamp < ?`,
            effectiveStart,
            bounds.end
          )
        : Promise.resolve(null),
    ]);
    const incomeCents = incomeRow?.amount_cents ?? 0;
    let allocatedCents =
      row.allocation_type === 'percent'
        ? Math.floor((incomeCents * row.allocation_value) / 10_000)
        : row.allocated_cents;
    const spentCents = spentRow?.amount_cents ?? 0;
    if (row.rollover && currentMonth && (row.effective_from === null || row.effective_from < bounds.start)) {
      const previousBounds = getIntervalBounds(row.interval, new Date(bounds.start - 1));
      const [previousSpent, previousIncome] = await Promise.all([
        db.getFirstAsync<{ amount_cents: number }>(
          `SELECT COALESCE(SUM(amount_cents), 0) AS amount_cents
           FROM transactions
           WHERE category_id = ? AND type = ? AND COALESCE(is_adjustment, 0) = 0 AND timestamp >= ? AND timestamp < ?`,
          row.category_id,
          transactionType,
          previousBounds.start,
          previousBounds.end
        ),
        row.allocation_type === 'percent'
          ? db.getFirstAsync<{ amount_cents: number }>(
              `SELECT COALESCE(SUM(amount_cents), 0) AS amount_cents
               FROM transactions
               WHERE type = 'income' AND COALESCE(is_adjustment, 0) = 0 AND timestamp >= ? AND timestamp < ?`,
              previousBounds.start,
              previousBounds.end
            )
          : Promise.resolve(null),
      ]);
      const previousLimit = row.allocation_type === 'percent'
        ? Math.floor(((previousIncome?.amount_cents ?? 0) * row.allocation_value) / 10_000)
        : row.allocated_cents;
      allocatedCents += Math.max(previousLimit - (previousSpent?.amount_cents ?? 0), 0);
    }
    const isOverBudget = spentCents > allocatedCents;
    const percentage =
      allocatedCents > 0
        ? Math.min((spentCents / allocatedCents) * 100, 100)
        : isOverBudget
          ? 100
          : 0;
    return {
      categoryId: row.category_id,
      name: row.name,
      kind: row.kind,
      icon: row.icon,
      color: row.color,
      allocatedCents,
      spentCents,
      percentage,
      isOverBudget,
      interval: row.interval,
      allocationType: row.allocation_type,
      allocationValue: row.allocation_value,
      rollover: row.rollover === 1,
      effectiveFrom: row.effective_from ?? null,
    };
  }));
  return progress;
}

export async function getCategoryBudgetTransactions(
  db: SQLiteDatabase,
  categoryId: string,
  interval: BudgetInterval,
  effectiveFrom: number | null,
  month: string = getMonthKey()
): Promise<RecentTransaction[]> {
  validateMonth(month);
  const now = new Date();
  const currentMonth = getMonthKey(now) === month;
  const bounds = currentMonth ? getIntervalBounds(interval, now) : getMonthBounds(month);
  const effectiveStart = effectiveFrom !== null
    ? Math.max(bounds.start, effectiveFrom)
    : bounds.start;

  const rows = await db.getAllAsync<{
    id: string;
    title: string;
    type: TransactionType;
    amount_cents: number;
    timestamp: number;
    account_id: string;
    account_name: string;
    account_bg_color: string;
    account_text_color: string;
    account_icon: string;
    category_id: string | null;
    category_name: string | null;
    category_color: string | null;
    category_icon: string | null;
    transfer_account_id: string | null;
    image_uri: string | null;
  }>(
    `SELECT
       t.id,
       t.title,
       t.type,
       t.amount_cents,
       t.timestamp,
       a.id AS account_id,
       a.name AS account_name,
       a.bg_color AS account_bg_color,
       a.text_color AS account_text_color,
       a.icon AS account_icon,
       t.category_id,
       t.transfer_account_id,
       t.image_uri,
       c.name AS category_name,
       c.color AS category_color,
       c.icon AS category_icon
     FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.category_id = ?
       AND t.type = 'expense'
       AND COALESCE(t.is_adjustment, 0) = 0
       AND t.timestamp >= ?
       AND t.timestamp < ?
     ORDER BY t.timestamp DESC, t.id DESC`,
    categoryId,
    effectiveStart,
    bounds.end
  );

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    type: row.type,
    amountCents: row.amount_cents,
    timestamp: row.timestamp,
    accountId: row.account_id,
    accountName: row.account_name,
    accountBgColor: row.account_bg_color,
    accountTextColor: row.account_text_color,
    accountIcon: row.account_icon,
    categoryName: row.category_name,
    categoryColor: row.category_color,
    categoryIcon: row.category_icon,
    transferAccountName: null,
    categoryId: row.category_id,
    transferAccountId: row.transfer_account_id,
    imageUri: row.image_uri,
  }));
}

export async function getCategoryBudgetFullCycleSpent(
  db: SQLiteDatabase,
  categoryId: string,
  interval: BudgetInterval,
  month: string = getMonthKey()
): Promise<number> {
  validateMonth(month);
  const now = new Date();
  const currentMonth = getMonthKey(now) === month;
  const bounds = currentMonth ? getIntervalBounds(interval, now) : getMonthBounds(month);
  const row = await db.getFirstAsync<{ amount_cents: number }>(
    `SELECT COALESCE(SUM(amount_cents), 0) AS amount_cents
     FROM transactions
     WHERE category_id = ? AND type = 'expense' AND COALESCE(is_adjustment, 0) = 0 AND timestamp >= ? AND timestamp < ?`,
    categoryId,
    bounds.start,
    bounds.end
  );
  return row?.amount_cents ?? 0;
}

export function getIntervalBounds(interval: BudgetInterval, date: Date): { start: number; end: number } {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  if (interval === 'daily') {
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    return { start: start.getTime(), end: end.getTime() };
  }

  if (interval === 'weekly') {
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    return { start: start.getTime(), end: end.getTime() };
  }
  if (interval === 'biweekly') {
    const epoch = new Date(1970, 0, 5);
    const elapsedDays = Math.floor((start.getTime() - epoch.getTime()) / 86_400_000);
    start.setDate(start.getDate() - (elapsedDays % 14));
    const end = new Date(start);
    end.setDate(end.getDate() + 14);
    return { start: start.getTime(), end: end.getTime() };
  }
  if (interval === 'annual') {
    start.setMonth(0, 1);
    const end = new Date(start);
    end.setFullYear(end.getFullYear() + 1);
    return { start: start.getTime(), end: end.getTime() };
  }
  start.setDate(1);
  const end = new Date(start);
  end.setMonth(end.getMonth() + 1);
  return { start: start.getTime(), end: end.getTime() };
}

export function getBudgetIntervalLabel(interval: BudgetInterval): string {
  switch (interval) {
    case 'daily':
      return 'Daily';
    case 'weekly':
      return 'Weekly';
    case 'biweekly':
      return '2 Weeks';
    case 'monthly':
      return 'Monthly';
    case 'annual':
      return 'Yearly';
  }
}

export function normalizeBudgetToPeriodCents(
  allocatedCents: number,
  interval: BudgetInterval,
  period: SpendingPeriod,
  date: Date = new Date()
): number {
  const sourceDays = getIntervalDayCount(interval, date);
  const targetDays =
    period === 'day'
      ? 1
      : period === 'week'
        ? 7
        : new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  if (sourceDays === targetDays) return allocatedCents;
  return Math.round((allocatedCents * targetDays) / sourceDays);
}

function getIntervalDayCount(interval: BudgetInterval, date: Date): number {
  if (interval === 'daily') return 1;
  if (interval === 'weekly') return 7;
  if (interval === 'biweekly') return 14;
  if (interval === 'annual') {
    return new Date(date.getFullYear(), 1, 29).getMonth() === 1 ? 366 : 365;
  }
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}

export async function getRecentTransactions(
  db: SQLiteDatabase,
  limit = 5
): Promise<RecentTransaction[]> {
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new Error('Recent transaction limit must be an integer between 1 and 50.');
  }
  const rows = await db.getAllAsync<{
    id: string;
    title: string;
    type: TransactionType;
    amount_cents: number;
    timestamp: number;
    account_id: string;
    account_name: string;
    account_bg_color: string;
    account_text_color: string;
    account_icon: string;
    category_id: string | null;
    category_name: string | null;
    category_color: string | null;
    category_icon: string | null;
    transfer_account_id: string | null;
    transfer_account_name: string | null;
    image_uri: string | null;
  }>(
    `SELECT
       t.id,
       t.title,
       t.type,
       t.amount_cents,
       t.timestamp,
       a.id AS account_id,
       a.name AS account_name,
       a.bg_color AS account_bg_color,
       a.text_color AS account_text_color,
       a.icon AS account_icon,
       t.category_id,
       t.transfer_account_id,
       t.image_uri,
       c.name AS category_name,
       c.color AS category_color,
       c.icon AS category_icon,
       destination.name AS transfer_account_name
     FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     LEFT JOIN categories c ON c.id = t.category_id
     LEFT JOIN accounts destination ON destination.id = t.transfer_account_id
     ORDER BY t.timestamp DESC, t.id DESC
     LIMIT ?`,
    limit
  );
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    type: row.type,
    amountCents: row.amount_cents,
    timestamp: row.timestamp,
    accountId: row.account_id,
    accountName: row.account_name,
    accountBgColor: row.account_bg_color,
    accountTextColor: row.account_text_color,
    accountIcon: row.account_icon,
    categoryName: row.category_name,
    categoryColor: row.category_color,
    categoryIcon: row.category_icon,
    transferAccountName: row.transfer_account_name,
    categoryId: row.category_id,
    transferAccountId: row.transfer_account_id,
    imageUri: row.image_uri,
  }));
}

export async function getAllTransactions(
  db: SQLiteDatabase,
  timestampRange?: { start: number; end: number }
): Promise<HistoryTransaction[]> {
  if (
    timestampRange &&
    (!Number.isSafeInteger(timestampRange.start) ||
      !Number.isSafeInteger(timestampRange.end) ||
      timestampRange.end <= timestampRange.start)
  ) {
    throw new Error('Transaction date range must be a valid, increasing timestamp range.');
  }
  const transactionRangeClause = timestampRange
    ? 'WHERE t.timestamp >= ? AND t.timestamp < ?'
    : '';
  const rows = await db.getAllAsync<{
    id: string;
    title: string;
    type: TransactionType;
    amount_cents: number;
    timestamp: number;
    account_id: string;
    account_name: string;
    account_bg_color: string;
    account_text_color: string;
    account_icon: string;
    category_id: string | null;
    category_name: string | null;
    category_color: string | null;
    category_icon: string | null;
    transfer_account_id: string | null;
    transfer_account_name: string | null;
    image_uri: string | null;
    is_adjustment: number;
    previous_balance_cents: number | null;
    new_balance_cents: number | null;
  }>(
    `SELECT
       t.id, t.title, t.type, t.amount_cents, t.timestamp,
       a.id AS account_id, a.name AS account_name, a.bg_color AS account_bg_color,
       a.text_color AS account_text_color, a.icon AS account_icon,
       t.category_id, t.transfer_account_id, t.image_uri,
       COALESCE(t.is_adjustment, 0) AS is_adjustment,
       t.previous_balance_cents, t.new_balance_cents,
       c.name AS category_name, c.color AS category_color, c.icon AS category_icon,
       destination.name AS transfer_account_name
     FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     LEFT JOIN categories c ON c.id = t.category_id
     LEFT JOIN accounts destination ON destination.id = t.transfer_account_id
     ${transactionRangeClause}
     ORDER BY t.timestamp DESC, t.id DESC`,
    ...(timestampRange ? [timestampRange.start, timestampRange.end] : [])
  );
  const transactions: HistoryTransaction[] = rows.map((row) => ({
    id: row.id,
    title: row.title,
    type: row.type,
    amountCents: row.amount_cents,
    timestamp: row.timestamp,
    accountId: row.account_id,
    accountName: row.account_name,
    accountBgColor: row.account_bg_color,
    accountTextColor: row.account_text_color,
    accountIcon: row.account_icon,
    categoryName: row.category_name,
    categoryColor: row.category_color,
    categoryIcon: row.category_icon,
    transferAccountName: row.transfer_account_name,
    categoryId: row.category_id,
    transferAccountId: row.transfer_account_id,
    imageUri: row.image_uri,
    direction: row.type === 'income' ? 'in' : 'out',
    isAdjustment: row.is_adjustment === 1,
    previousBalanceCents: row.previous_balance_cents ?? null,
    newBalanceCents: row.new_balance_cents ?? null,
  }));
  const openingBalances = await db.getAllAsync<{
    id: string;
    name: string;
    type: AccountType;
    bg_color: string;
    text_color: string;
    icon: string;
    balance_cents: number;
    created_at: number;
  }>(
    `SELECT id, name, type, bg_color, text_color, icon, balance_cents, created_at
     FROM accounts
     WHERE is_template = 0 AND balance_cents <> 0
       ${timestampRange ? 'AND created_at >= ? AND created_at < ?' : ''}`,
    ...(timestampRange ? [timestampRange.start, timestampRange.end] : [])
  );
  for (const account of openingBalances) {
    transactions.push({
      id: `beginning-balance-${account.id}`,
      title: 'Balance adjustment',
      type: 'beginning_balance',
      amountCents: Math.abs(account.balance_cents),
      timestamp: account.created_at,
      accountId: account.id,
      accountName: account.name,
      accountBgColor: account.bg_color,
      accountTextColor: account.text_color,
      accountIcon: account.icon,
      categoryName: null,
      categoryColor: null,
      categoryIcon: null,
      transferAccountName: null,
      categoryId: null,
      transferAccountId: null,
      imageUri: null,
      direction: account.balance_cents > 0 ? 'in' : 'out',
    });
  }
  return transactions.sort((first, second) =>
    second.timestamp - first.timestamp || second.id.localeCompare(first.id)
  );
}

export async function getTransactionsForMonth(
  db: SQLiteDatabase,
  year: number,
  monthIndex: number
): Promise<HistoryTransaction[]> {
  if (!Number.isInteger(year) || year < 1 || year > 9999) {
    throw new Error('Statement year is invalid.');
  }
  if (!Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex > 11) {
    throw new Error('Statement month is invalid.');
  }
  const start = new Date(year, monthIndex, 1).getTime();
  const end = new Date(year, monthIndex + 1, 1).getTime();
  return getAllTransactions(db, { start, end });
}

export async function resetFinancialData(db: SQLiteDatabase): Promise<void> {
  await runInTransaction(db, async () => {
    await db.execAsync(`
      DELETE FROM transactions;
      DELETE FROM budgets;
      DELETE FROM personal_goals;
      DELETE FROM debts;
      DELETE FROM accounts WHERE is_template = 0;
      DELETE FROM categories WHERE is_template = 0;
      DELETE FROM hidden_category_templates;
      DELETE FROM budget_alert_log;
      DELETE FROM wallet_account_order;
      UPDATE accounts SET balance_cents = 0, is_archived = 0, exclude_from_net_worth = 0;
    `);
  });
  notifyLiveQueries();
}

export async function claimBudgetAlert(
  db: SQLiteDatabase,
  categoryId: string,
  interval: BudgetInterval,
  threshold: 80 | 100,
  now: Date = new Date(),
  effectiveFrom: number | null = null
): Promise<boolean> {
  const periodStart = effectiveFrom !== null
    ? Math.max(getIntervalBounds(interval, now).start, effectiveFrom)
    : getIntervalBounds(interval, now).start;
  const result = await db.runAsync(
    `INSERT OR IGNORE INTO budget_alert_log (category_id, period_start, threshold, notified_at)
     VALUES (?, ?, ?, ?)`,
    categoryId,
    periodStart,
    threshold,
    now.getTime()
  );
  return result.changes > 0;
}

export async function getAccountTransactions(
  db: SQLiteDatabase,
  accountId: string,
  period: AccountTransactionPeriod,
  now: Date = new Date()
): Promise<AccountTransaction[]> {
  let start: number | null = null;
  let end: number | null = null;
  if (period === 'week') {
    const firstDay = new Date(now);
    firstDay.setHours(0, 0, 0, 0);
    firstDay.setDate(firstDay.getDate() - 6);
    const tomorrow = new Date(now);
    tomorrow.setHours(0, 0, 0, 0);
    tomorrow.setDate(tomorrow.getDate() + 1);
    start = firstDay.getTime();
    end = tomorrow.getTime();
  } else if (period === 'month') {
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    start = firstDay.getTime();
    end = nextMonth.getTime();
  }

  const rows = await db.getAllAsync<{
    id: string;
    title: string;
    type: TransactionType;
    amount_cents: number;
    timestamp: number;
    account_id: string;
    transfer_account_id: string | null;
    category_id: string | null;
    image_uri: string | null;
    is_adjustment: number;
    previous_balance_cents: number | null;
    new_balance_cents: number | null;
    category_name: string | null;
    category_color: string | null;
    category_icon: string | null;
    transfer_account_name: string | null;
  }>(
    `SELECT
       t.id,
       t.title,
       t.type,
       t.amount_cents,
       t.timestamp,
       t.account_id,
       t.transfer_account_id,
       t.category_id,
       t.image_uri,
       COALESCE(t.is_adjustment, 0) AS is_adjustment,
       t.previous_balance_cents,
       t.new_balance_cents,
       c.name AS category_name,
       c.color AS category_color,
       c.icon AS category_icon,
       CASE
         WHEN t.account_id = ? THEN destination.name
         ELSE source.name
       END AS transfer_account_name
     FROM transactions t
     LEFT JOIN categories c ON c.id = t.category_id
     LEFT JOIN accounts source ON source.id = t.account_id
     LEFT JOIN accounts destination ON destination.id = t.transfer_account_id
     WHERE (t.account_id = ? OR t.transfer_account_id = ?)
       AND (? IS NULL OR t.timestamp >= ?)
       AND (? IS NULL OR t.timestamp < ?)
     ORDER BY t.timestamp DESC, t.id DESC`,
    accountId,
    accountId,
    accountId,
    start,
    start,
    end,
    end
  );
  const transactions: AccountTransaction[] = rows.map((row) => ({
    id: row.id,
    title: row.title,
    type: row.type,
    amountCents: row.amount_cents,
    timestamp: row.timestamp,
    direction: row.type === 'transfer'
      ? row.account_id === accountId ? 'out' : 'in'
      : row.type === 'income' ? 'in' : 'out',
    accountId: row.account_id,
    transferAccountId: row.transfer_account_id,
    categoryId: row.category_id,
    categoryName: row.category_name,
    categoryColor: row.category_color,
    categoryIcon: row.category_icon,
    transferAccountName: row.transfer_account_name,
    imageUri: row.image_uri,
    isAdjustment: row.is_adjustment === 1,
    previousBalanceCents: row.previous_balance_cents ?? null,
    newBalanceCents: row.new_balance_cents ?? null,
  }));
  const account = await db.getFirstAsync<{
    opening_balance_cents: number;
    created_at: number;
  }>(
    'SELECT balance_cents AS opening_balance_cents, created_at FROM accounts WHERE id = ?',
    accountId
  );
  if (
    account &&
    account.opening_balance_cents !== 0 &&
    (start === null || account.created_at >= start) &&
    (end === null || account.created_at < end)
  ) {
    transactions.push({
      id: `beginning-balance-${accountId}`,
      title: 'Beginning balance',
      type: 'beginning_balance',
      amountCents: Math.abs(account.opening_balance_cents),
      timestamp: account.created_at,
      direction: account.opening_balance_cents > 0 ? 'in' : 'out',
      accountId,
      transferAccountId: null,
      categoryId: null,
      categoryName: null,
      categoryColor: null,
      categoryIcon: null,
      transferAccountName: null,
      imageUri: null,
    });
  }
  return transactions.sort((first, second) =>
    second.timestamp - first.timestamp || second.id.localeCompare(first.id)
  );
}

export async function getLastSevenDaysSpending(
  db: SQLiteDatabase,
  now: Date = new Date()
): Promise<SpendingDay[]> {
  const firstDay = new Date(now);
  firstDay.setHours(0, 0, 0, 0);
  firstDay.setDate(firstDay.getDate() - 6);
  const end = new Date(now);
  end.setHours(0, 0, 0, 0);
  end.setDate(end.getDate() + 1);
  const rows = await db.getAllAsync<{ timestamp: number; amount_cents: number }>(
    `SELECT timestamp, amount_cents
     FROM transactions
     WHERE type = 'expense' AND COALESCE(is_adjustment, 0) = 0 AND timestamp >= ? AND timestamp < ?`,
    firstDay.getTime(),
    end.getTime()
  );
  const amounts = new Map<string, number>();
  for (const row of rows) {
    const date = new Date(row.timestamp);
    const dateKey = getLocalDateKey(date);
    amounts.set(dateKey, (amounts.get(dateKey) ?? 0) + row.amount_cents);
  }

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(firstDay);
    date.setDate(firstDay.getDate() + index);
    return {
      dateKey: getLocalDateKey(date),
      label: new Intl.DateTimeFormat(undefined, { weekday: 'narrow' }).format(date),
      amountCents: amounts.get(getLocalDateKey(date)) ?? 0,
    };
  });
}

export async function getSpendingPeriodSummary(
  db: SQLiteDatabase,
  period: SpendingPeriod,
  now: Date = new Date()
): Promise<SpendingPeriodSummary> {
  const end = new Date(now);
  end.setHours(0, 0, 0, 0);
  end.setDate(end.getDate() + 1);

  let start: Date;
  let bucketCount: number;
  if (period === 'day') {
    start = new Date(now);
    start.setHours(0, 0, 0, 0);
    bucketCount = 1;
  } else if (period === 'week') {
    start = new Date(end);
    start.setDate(start.getDate() - 7);
    bucketCount = 7;
  } else {
    start = new Date(now.getFullYear(), now.getMonth(), 1);
    bucketCount = Math.ceil(now.getDate() / 7);
  }

  const rows = await db.getAllAsync<{
    timestamp: number;
    amount_cents: number;
    category_id: string | null;
  }>(
    `SELECT timestamp, amount_cents, category_id
     FROM transactions
     WHERE type = 'expense' AND COALESCE(is_adjustment, 0) = 0 AND timestamp >= ? AND timestamp < ?`,
    start.getTime(),
    end.getTime()
  );
  const amounts = new Map<number, number>();
  let uncategorizedCents = 0;
  for (const row of rows) {
    if (!row.category_id) {
      uncategorizedCents += row.amount_cents;
    }
    const transactionDate = new Date(row.timestamp);
    let bucketIndex: number;
    if (period === 'day') {
      bucketIndex = 0;
    } else if (period === 'week') {
      const dateStart = new Date(transactionDate);
      dateStart.setHours(0, 0, 0, 0);
      bucketIndex = Math.floor((dateStart.getTime() - start.getTime()) / 86_400_000);
    } else {
      bucketIndex = Math.floor((transactionDate.getDate() - 1) / 7);
    }
    amounts.set(bucketIndex, (amounts.get(bucketIndex) ?? 0) + row.amount_cents);
  }

  const buckets = Array.from({ length: bucketCount }, (_, index) => {
    const date = new Date(start);
    if (period === 'week') {
      date.setDate(start.getDate() + index);
    } else if (period === 'month') {
      date.setDate(1 + index * 7);
    }
    const label =
      period === 'day'
        ? 'Today'
        : period === 'week'
          ? new Intl.DateTimeFormat(undefined, { weekday: 'narrow' }).format(date)
          : `W${index + 1}`;
    return {
      key: period === 'month' ? `${getMonthKey(now)}-${index + 1}` : getLocalDateKey(date),
      label,
      amountCents: amounts.get(index) ?? 0,
    };
  });

  const month = getMonthKey(now);
  const categoryBudgets = await getCategoryBudgetProgress(db, month, 'expense');
  const activeBudgetByCategory = new Map(
    categoryBudgets
      .filter((item) => item.allocatedCents > 0)
      .map((item) => [item.categoryId, item.effectiveFrom])
  );

  let budgetedCents = 0;
  let unbudgetedCents = 0;
  for (const row of rows) {
    if (row.category_id && activeBudgetByCategory.has(row.category_id)) {
      const effectiveFrom = activeBudgetByCategory.get(row.category_id) ?? null;
      if (effectiveFrom === null || row.timestamp >= effectiveFrom) {
        budgetedCents += row.amount_cents;
        continue;
      }
    }
    unbudgetedCents += row.amount_cents;
  }

  return {
    period,
    totalCents: buckets.reduce((total, bucket) => total + bucket.amountCents, 0),
    budgetedCents,
    unbudgetedCents,
    uncategorizedCents,
    hasTransactions: rows.length > 0,
    buckets,
  };
}

export async function getCategories(
  db: SQLiteDatabase,
  kind: CategoryKind
): Promise<{ id: string; name: string; icon: string; color: string }[]> {
  return db.getAllAsync(
    `SELECT id, name, icon, color
     FROM categories
     WHERE kind = ?
     ORDER BY is_template DESC, name COLLATE NOCASE`,
    kind
  );
}

export async function getAccountTemplates(db: SQLiteDatabase): Promise<AccountTemplate[]> {
  const rows = await db.getAllAsync<AccountTemplateRow>(
    `SELECT id, name, type, currency, bg_color, text_color, icon, group_name
     FROM account_templates
     ORDER BY rowid`
  );
  return rows.map(({ bg_color, text_color, group_name, ...row }) => ({
    ...row,
    bgColor: bg_color,
    textColor: text_color,
    group: group_name,
  }));
}

export async function getUserMeta(db: SQLiteDatabase): Promise<UserMeta> {
  const row = await db.getFirstAsync<{
    streak_count: number;
    last_active_date: string | null;
    appearance_mode: ThemePreference;
    theme_palette: ThemePalette;
    daily_reminder_enabled: number;
    daily_reminder_hour: number;
    daily_reminder_minute: number;
    budget_alerts_enabled: number;
    hide_balances: number;
    nickname: string | null;
  }>(
    `SELECT m.streak_count, m.last_active_date,
            s.appearance_mode, s.theme_palette, s.daily_reminder_enabled,
            s.daily_reminder_hour, s.daily_reminder_minute, s.budget_alerts_enabled,
            m.hide_balances, m.nickname
     FROM user_meta m CROSS JOIN app_settings s
     WHERE m.id = 1 AND s.id = 1`
  );
  if (!row) {
    throw new Error('User preferences are missing; initialize the Sinop database first.');
  }
  return {
    streakCount: row.streak_count,
    lastActiveDate: row.last_active_date,
    themePreference: row.appearance_mode,
    themePalette: row.theme_palette,
    dailyReminderEnabled: row.daily_reminder_enabled === 1,
    dailyReminderHour: row.daily_reminder_hour,
    dailyReminderMinute: row.daily_reminder_minute,
    budgetAlertsEnabled: row.budget_alerts_enabled === 1,
    hideBalances: row.hide_balances === 1,
    nickname: row.nickname,
  };
}

export async function createAccount(
  db: SQLiteDatabase,
  account: {
    name: string;
    type: AccountType;
    currency?: 'PHP';
    openingBalanceCents?: number;
    bgColor: string;
    textColor: string;
    icon: AccountIcon;
    templateId?: string | null;
  }
): Promise<string> {
  const id = createId('account');
  await db.runAsync(
    `INSERT INTO accounts
      (id, name, type, currency, balance_cents, bg_color, text_color, icon, template_id, is_template, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    id,
    account.name,
    account.type,
    account.currency ?? 'PHP',
    assertNonNegativeCents(account.openingBalanceCents ?? 0, 'opening balance'),
    account.bgColor,
    account.textColor,
    account.icon,
    account.templateId ?? null,
    Date.now()
  );
  notifyLiveQueries();
  return id;
}

export async function createAccountFromTemplate(
  db: SQLiteDatabase,
  templateId: string,
  options: {
    name?: string;
    type?: AccountType;
    openingBalanceCents?: number;
    bgColor?: string;
    textColor?: string;
    icon?: AccountIcon;
    accountTemplateId?: string | null;
  } = {}
): Promise<string> {
  const template = await db.getFirstAsync<AccountTemplateRow>(
    `SELECT id, name, type, currency, bg_color, text_color, icon
     FROM account_templates WHERE id = ?`,
    templateId
  );
  if (!template) {
    throw new Error(`Account template "${templateId}" does not exist.`);
  }
  return createAccount(db, {
    name: options.name?.trim() || template.name,
    type: options.type ?? template.type,
    currency: template.currency,
    openingBalanceCents: options.openingBalanceCents ?? 0,
    bgColor: options.bgColor ?? template.bg_color,
    textColor: options.textColor ?? template.text_color,
    icon: options.icon ?? template.icon,
    templateId: options.accountTemplateId === undefined ? templateId : options.accountTemplateId,
  });
}

export async function updateAccount(
  db: SQLiteDatabase,
  accountId: string,
  account: {
    name: string;
    type: AccountType;
    openingBalanceCents: number;
    bgColor: string;
    textColor: string;
    icon: AccountIcon;
    templateId?: string | null;
  }
): Promise<void> {
  const name = account.name.trim();
  if (!name) throw new Error('Account name cannot be empty.');
  if (!Number.isSafeInteger(account.openingBalanceCents)) {
    throw new Error('Enter a valid current balance.');
  }
  const desiredBalance = account.openingBalanceCents;
  await runInTransaction(db, async () => {
    const activity = await db.getFirstAsync<{ net_cents: number }>(
      `SELECT COALESCE(SUM(
         CASE
           WHEN account_id = ? AND type = 'income' THEN amount_cents
           WHEN account_id = ? AND type IN ('expense', 'transfer') THEN -amount_cents
           WHEN transfer_account_id = ? AND type = 'transfer' THEN amount_cents
           ELSE 0
         END
       ), 0) AS net_cents
       FROM transactions
       WHERE account_id = ? OR (type = 'transfer' AND transfer_account_id = ?)`,
      accountId,
      accountId,
      accountId,
      accountId,
      accountId
    );
    const openingBalance = desiredBalance - (activity?.net_cents ?? 0);
    if (!Number.isSafeInteger(openingBalance)) {
      throw new Error('The resulting account balance is outside the supported range.');
    }
    const result = await db.runAsync(
      `UPDATE accounts
       SET name = ?, type = ?, balance_cents = ?, bg_color = ?, text_color = ?, icon = ?,
           template_id = ?
       WHERE id = ? AND is_template = 0`,
      name,
      account.type,
      openingBalance,
      account.bgColor,
      account.textColor,
      account.icon,
      account.templateId ?? null,
      accountId
    );
    if (result.changes === 0) throw new Error('Account was not found or cannot be edited.');
  });
  notifyLiveQueries();
}

export async function setAccountArchived(
  db: SQLiteDatabase,
  accountId: string,
  archived: boolean
): Promise<void> {
  const result = await db.runAsync(
    'UPDATE accounts SET is_archived = ? WHERE id = ? AND is_template = 0',
    archived ? 1 : 0,
    accountId
  );
  if (result.changes === 0) throw new Error('Account was not found or cannot be archived.');
  notifyLiveQueries();
}

export async function setAccountReceiveQr(
  db: SQLiteDatabase,
  accountId: string,
  receiveQrUri: string | null
): Promise<void> {
  const result = await db.runAsync(
    'UPDATE accounts SET receive_qr_uri = ? WHERE id = ? AND is_template = 0',
    receiveQrUri,
    accountId
  );
  if (result.changes === 0) throw new Error('Account was not found or cannot be updated.');
  notifyLiveQueries();
}

export async function setAccountExcludedFromNetWorth(
  db: SQLiteDatabase,
  accountId: string,
  excluded: boolean
): Promise<void> {
  const result = await db.runAsync(
    'UPDATE accounts SET exclude_from_net_worth = ? WHERE id = ? AND is_template = 0',
    excluded ? 1 : 0,
    accountId
  );
  if (result.changes === 0) throw new Error('Account was not found or cannot be updated.');
  notifyLiveQueries();
}

export async function deleteAccount(db: SQLiteDatabase, accountId: string): Promise<void> {
  await runInTransaction(db, async () => {
    const account = await db.getFirstAsync<{ id: string }>(
      'SELECT id FROM accounts WHERE id = ? AND is_template = 0',
      accountId
    );
    if (!account) throw new Error('Account was not found or cannot be deleted.');

    await db.runAsync(
      'DELETE FROM transactions WHERE account_id = ? OR transfer_account_id = ?',
      accountId,
      accountId
    );
    await db.runAsync('DELETE FROM accounts WHERE id = ?', accountId);
  });
  notifyLiveQueries();
}

export async function createCategory(
  db: SQLiteDatabase,
  category: { name: string; kind: CategoryKind; icon: string; color: string }
): Promise<string> {
  const name = category.name.trim();
  if (!name) throw new Error('Category name cannot be empty.');
  const id = createId('category');
  await db.runAsync(
    `INSERT INTO categories (id, name, kind, icon, color, is_template, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`,
    id,
    name,
    category.kind,
    category.icon,
    category.color,
    Date.now()
  );
  notifyLiveQueries();
  return id;
}

export async function updateCategory(
  db: SQLiteDatabase,
  categoryId: string,
  category: { name: string; icon: string; color: string }
): Promise<void> {
  const name = category.name.trim();
  if (!name) throw new Error('Category name cannot be empty.');
  const result = await db.runAsync(
    'UPDATE categories SET name = ?, icon = ?, color = ? WHERE id = ?',
    name,
    category.icon,
    category.color,
    categoryId
  );
  if (result.changes === 0) throw new Error('Category was not found or could not be updated.');
  notifyLiveQueries();
}

export async function deleteCategory(db: SQLiteDatabase, categoryId: string): Promise<void> {
  await runInTransaction(db, async () => {
    const category = await db.getFirstAsync<{ is_template: number }>(
      'SELECT is_template FROM categories WHERE id = ?',
      categoryId
    );
    if (!category) throw new Error('Category was not found or could not be deleted.');
    if (category.is_template) {
      await db.runAsync(
        'INSERT OR IGNORE INTO hidden_category_templates (template_id) VALUES (?)',
        categoryId
      );
    }
    await db.runAsync('DELETE FROM categories WHERE id = ?', categoryId);
  });
  notifyLiveQueries();
}

export async function getPersonalGoals(db: SQLiteDatabase): Promise<PersonalGoal[]> {
  const rows = await db.getAllAsync<{
    id: string;
    name: string;
    target_cents: number;
    saved_cents: number;
    target_date: number | null;
    account_id: string | null;
    account_name: string | null;
    linked_balance_cents: number | null;
    icon: string;
    color: string;
    image_uri: string | null;
    created_at: number;
  }>(
    `SELECT g.*, a.name AS account_name,
       CASE WHEN a.id IS NULL THEN NULL ELSE
         a.balance_cents + COALESCE((
           SELECT SUM(
             CASE
               WHEN t.account_id = a.id AND t.type = 'income' THEN t.amount_cents
               WHEN t.account_id = a.id AND t.type IN ('expense', 'transfer') THEN -t.amount_cents
               WHEN t.transfer_account_id = a.id AND t.type = 'transfer' THEN t.amount_cents
               ELSE 0
             END
           )
           FROM transactions t
           WHERE t.account_id = a.id
              OR (t.type = 'transfer' AND t.transfer_account_id = a.id)
         ), 0)
       END AS linked_balance_cents
     FROM personal_goals g
     LEFT JOIN accounts a ON a.id = g.account_id
     ORDER BY g.created_at DESC`
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    targetCents: row.target_cents,
    savedCents: row.linked_balance_cents === null
      ? row.saved_cents
      : Math.max(row.linked_balance_cents, 0),
    manualSavedCents: row.saved_cents,
    targetDate: row.target_date,
    accountId: row.account_id,
    accountName: row.account_name,
    icon: row.icon,
    color: row.color,
    imageUri: row.image_uri,
    createdAt: row.created_at,
  }));
}

export async function savePersonalGoal(
  db: SQLiteDatabase,
  goal: Omit<PersonalGoal, 'id' | 'createdAt' | 'accountName' | 'manualSavedCents'> & { id?: string }
): Promise<string> {
  const name = goal.name.trim();
  if (!name) throw new Error('Goal name cannot be empty.');
  if (!Number.isSafeInteger(goal.targetCents) || goal.targetCents <= 0) {
    throw new Error('Goal target must be greater than zero.');
  }
  assertNonNegativeCents(goal.savedCents, 'goal progress');
  if (goal.savedCents > goal.targetCents) throw new Error('Goal progress cannot exceed its target.');
  const id = goal.id ?? createId('goal');
  const existing = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM personal_goals WHERE id = ?',
    id
  );
  if (existing) {
    await db.runAsync(
      `UPDATE personal_goals
       SET name = ?, target_cents = ?, saved_cents = ?, target_date = ?, icon = ?, color = ?,
           image_uri = ?, account_id = ?
       WHERE id = ?`,
      name, goal.targetCents, goal.savedCents, goal.targetDate, goal.icon, goal.color,
      goal.imageUri, goal.accountId, id
    );
  } else {
    await db.runAsync(
      `INSERT INTO personal_goals
        (id, name, target_cents, saved_cents, target_date, icon, color, image_uri, account_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, name, goal.targetCents, goal.savedCents, goal.targetDate, goal.icon, goal.color,
      goal.imageUri, goal.accountId, Date.now()
    );
  }
  notifyLiveQueries();
  return id;
}

export async function deletePersonalGoal(db: SQLiteDatabase, goalId: string): Promise<void> {
  const result = await db.runAsync('DELETE FROM personal_goals WHERE id = ?', goalId);
  if (result.changes === 0) throw new Error('Goal was not found or could not be deleted.');
  notifyLiveQueries();
}

export async function getDebts(db: SQLiteDatabase): Promise<DebtRecord[]> {
  const rows = await db.getAllAsync<{
    id: string;
    name: string;
    lender: string;
    original_cents: number;
    remaining_cents: number;
    due_date: number | null;
    account_id: string | null;
    account_name: string | null;
    account_icon: string | null;
    account_template_id: string | null;
    created_at: number;
  }>(
    `SELECT d.id, d.name, d.lender, d.original_cents, d.remaining_cents,
            d.due_date, d.account_id, a.name AS account_name, a.icon AS account_icon,
            a.template_id AS account_template_id, d.created_at
     FROM debts d
     LEFT JOIN accounts a ON a.id = d.account_id
     ORDER BY d.created_at DESC`
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    lender: row.lender,
    originalCents: row.original_cents,
    remainingCents: row.remaining_cents,
    dueDate: row.due_date,
    accountId: row.account_id,
    accountName: row.account_name,
    accountIcon: row.account_icon,
    accountTemplateId: row.account_template_id,
    createdAt: row.created_at,
  }));
}

export async function saveDebt(
  db: SQLiteDatabase,
  debt: Omit<DebtRecord, 'id' | 'createdAt' | 'accountName' | 'accountIcon' | 'accountTemplateId'> & {
    id?: string;
  }
): Promise<string> {
  const name = debt.name.trim();
  const lender = debt.lender.trim();
  if (!name || !lender) throw new Error('Debt name and lender are required.');
  if (!Number.isSafeInteger(debt.originalCents) || debt.originalCents <= 0) {
    throw new Error('Original debt must be greater than zero.');
  }
  assertNonNegativeCents(debt.remainingCents, 'remaining debt');
  if (debt.remainingCents > debt.originalCents) {
    throw new Error('Remaining debt cannot exceed the original amount.');
  }
  const id = debt.id ?? createId('debt');
  const existing = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM debts WHERE id = ?',
    id
  );
  if (existing) {
    await db.runAsync(
      `UPDATE debts SET name = ?, lender = ?, original_cents = ?, remaining_cents = ?,
       due_date = ?, account_id = ? WHERE id = ?`,
      name, lender, debt.originalCents, debt.remainingCents, debt.dueDate, debt.accountId, id
    );
  } else {
    await db.runAsync(
      `INSERT INTO debts
        (id, name, lender, original_cents, remaining_cents, due_date, account_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      id, name, lender, debt.originalCents, debt.remainingCents, debt.dueDate,
      debt.accountId, Date.now()
    );
  }
  notifyLiveQueries();
  return id;
}

export async function deleteDebt(db: SQLiteDatabase, debtId: string): Promise<void> {
  const result = await db.runAsync('DELETE FROM debts WHERE id = ?', debtId);
  if (result.changes === 0) throw new Error('Debt was not found or could not be deleted.');
  notifyLiveQueries();
}

export async function createTransaction(
  db: SQLiteDatabase,
  transaction: {
    accountId: string;
    transferAccountId?: string | null;
    categoryId?: string | null;
    title: string;
    amountCents: number;
    type: TransactionType;
    timestamp?: number;
    imageUri?: string | null;
    isAdjustment?: boolean;
    previousBalanceCents?: number | null;
    newBalanceCents?: number | null;
  }
): Promise<string> {
  const amountCents = assertPositiveCents(transaction.amountCents);
  if (transaction.type === 'transfer') {
    if (!transaction.transferAccountId || transaction.transferAccountId === transaction.accountId) {
      throw new Error('A transfer must have two different accounts.');
    }
    if (transaction.categoryId) {
      throw new Error('A transfer cannot be assigned to an income or expense category.');
    }
  } else if (transaction.transferAccountId) {
    throw new Error('Only transfer transactions can specify a destination account.');
  }

  const id = createId('transaction');
  await db.runAsync(
    `INSERT INTO transactions
      (id, account_id, transfer_account_id, category_id, title, amount_cents, type, timestamp, image_uri, is_adjustment, previous_balance_cents, new_balance_cents)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    transaction.accountId,
    transaction.transferAccountId ?? null,
    transaction.type === 'transfer' || transaction.isAdjustment ? null : transaction.categoryId ?? null,
    transaction.title.trim(),
    amountCents,
    transaction.type,
    transaction.timestamp ?? Date.now(),
    transaction.imageUri ?? null,
    transaction.isAdjustment ? 1 : 0,
    transaction.isAdjustment ? (transaction.previousBalanceCents ?? null) : null,
    transaction.isAdjustment ? (transaction.newBalanceCents ?? null) : null
  );
  notifyLiveQueries();
  return id;
}

export async function updateTransaction(
  db: SQLiteDatabase,
  transactionId: string,
  transaction: {
    accountId: string;
    transferAccountId?: string | null;
    categoryId?: string | null;
    title: string;
    amountCents: number;
    type: TransactionType;
    timestamp: number;
    imageUri?: string | null;
    isAdjustment?: boolean;
    previousBalanceCents?: number | null;
    newBalanceCents?: number | null;
  }
): Promise<void> {
  const title = transaction.title.trim();
  if (!title) throw new Error('Transaction description cannot be empty.');
  const amountCents = assertPositiveCents(transaction.amountCents);
  if (transaction.type === 'transfer') {
    if (!transaction.transferAccountId || transaction.transferAccountId === transaction.accountId) {
      throw new Error('A transfer must have two different accounts.');
    }
    if (transaction.categoryId) {
      throw new Error('A transfer cannot be assigned to an income or expense category.');
    }
  } else if (transaction.transferAccountId) {
    throw new Error('Only transfer transactions can specify a destination account.');
  }

  const result = await db.runAsync(
    `UPDATE transactions
     SET account_id = ?, transfer_account_id = ?, category_id = ?, title = ?,
         amount_cents = ?, type = ?, timestamp = ?, image_uri = ?,
         is_adjustment = ?, previous_balance_cents = ?, new_balance_cents = ?
     WHERE id = ?`,
    transaction.accountId,
    transaction.type === 'transfer' ? transaction.transferAccountId ?? null : null,
    transaction.type === 'transfer' || transaction.isAdjustment ? null : transaction.categoryId ?? null,
    title,
    amountCents,
    transaction.type,
    transaction.timestamp,
    transaction.imageUri ?? null,
    transaction.isAdjustment ? 1 : 0,
    transaction.isAdjustment ? (transaction.previousBalanceCents ?? null) : null,
    transaction.isAdjustment ? (transaction.newBalanceCents ?? null) : null,
    transactionId
  );
  if (result.changes === 0) throw new Error('Transaction was not found or could not be updated.');
  notifyLiveQueries();
}

export async function deleteTransaction(db: SQLiteDatabase, transactionId: string): Promise<void> {
  const result = await db.runAsync('DELETE FROM transactions WHERE id = ?', transactionId);
  if (result.changes === 0) throw new Error('Transaction was not found or could not be deleted.');
  notifyLiveQueries();
}

export async function clearAccountOpeningBalance(
  db: SQLiteDatabase,
  accountId: string
): Promise<void> {
  const result = await db.runAsync(
    'UPDATE accounts SET balance_cents = 0 WHERE id = ? AND is_template = 0',
    accountId
  );
  if (result.changes === 0) throw new Error('Account was not found or could not be updated.');
  notifyLiveQueries();
}

export async function saveBudget(
  db: SQLiteDatabase,
  month: string,
  totalLimitCents: number,
  categoryLimits: { categoryId: string; allocatedAmountCents: number }[]
): Promise<void> {
  validateMonth(month);
  assertNonNegativeCents(totalLimitCents, 'total budget');
  const uniqueCategoryIds = new Set<string>();
  for (const limit of categoryLimits) {
    assertNonNegativeCents(limit.allocatedAmountCents, 'category budget');
    if (uniqueCategoryIds.has(limit.categoryId)) {
      throw new Error(`Duplicate category budget for "${limit.categoryId}".`);
    }
    uniqueCategoryIds.add(limit.categoryId);
  }

  await runInTransaction(db, async () => {
    const existing = await db.getFirstAsync<{ id: string }>(
      'SELECT id FROM budgets WHERE month = ?',
      month
    );
    const budgetId = existing?.id ?? createId('budget');
    if (existing) {
      await db.runAsync('UPDATE budgets SET total_limit_cents = ? WHERE id = ?', totalLimitCents, budgetId);
    } else {
      await db.runAsync(
        'INSERT INTO budgets (id, month, total_limit_cents, created_at) VALUES (?, ?, ?, ?)',
        budgetId,
        month,
        totalLimitCents,
        Date.now()
      );
    }

    await db.runAsync('DELETE FROM budget_category_limits WHERE budget_id = ?', budgetId);
    for (const limit of categoryLimits) {
      await db.runAsync(
        `INSERT INTO budget_category_limits (budget_id, category_id, allocated_amount_cents)
         VALUES (?, ?, ?)`,
        budgetId,
        limit.categoryId,
        limit.allocatedAmountCents
      );
    }
  });
  notifyLiveQueries();
}

export async function saveCategoryBudget(
  db: SQLiteDatabase,
  input: {
    month?: string;
    categoryId: string;
    interval: BudgetInterval;
    allocationType: BudgetAllocationType;
    amountCents: number;
    allocationValue?: number;
    rollover: boolean;
    effectiveFrom?: number | null;
  }
): Promise<void> {
  const month = input.month ?? getMonthKey();
  validateMonth(month);
  assertNonNegativeCents(input.amountCents, 'category budget');
  const allocationValue = input.allocationType === 'percent'
    ? input.allocationValue ?? 0
    : 0;
  if (!Number.isSafeInteger(allocationValue) || allocationValue < 0 || allocationValue > 10_000) {
    throw new Error('Income percentage must be between 0 and 100 percent.');
  }
  const category = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM categories WHERE id = ?',
    input.categoryId
  );
  if (!category) throw new Error('Category was not found.');

  await runInTransaction(db, async () => {
    const existing = await db.getFirstAsync<{ id: string }>(
      'SELECT id FROM budgets WHERE month = ?',
      month
    );
    const budgetId = existing?.id ?? createId('budget');
    if (!existing) {
      await db.runAsync(
        'INSERT INTO budgets (id, month, total_limit_cents, created_at) VALUES (?, ?, 0, ?)',
        budgetId,
        month,
        Date.now()
      );
    }
    await db.runAsync(
      `INSERT INTO budget_category_limits
        (budget_id, category_id, allocated_amount_cents, interval, allocation_type,
         allocation_value, rollover, effective_from)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(budget_id, category_id) DO UPDATE SET
         allocated_amount_cents = excluded.allocated_amount_cents,
         interval = excluded.interval,
         allocation_type = excluded.allocation_type,
         allocation_value = excluded.allocation_value,
         rollover = excluded.rollover,
         effective_from = excluded.effective_from`,
      budgetId,
      input.categoryId,
      input.allocationType === 'fixed' ? input.amountCents : 0,
      input.interval,
      input.allocationType,
      allocationValue,
      input.rollover ? 1 : 0,
      input.effectiveFrom === undefined ? Date.now() : input.effectiveFrom
    );
  });
  notifyLiveQueries();
}

export async function deleteCategoryBudget(
  db: SQLiteDatabase,
  categoryId: string,
  month: string = getMonthKey()
): Promise<void> {
  validateMonth(month);
  await db.runAsync(
    `DELETE FROM budget_category_limits
     WHERE category_id = ? AND budget_id = (SELECT id FROM budgets WHERE month = ?)`,
    categoryId,
    month
  );
  notifyLiveQueries();
}

export async function updateUserMeta(
  db: SQLiteDatabase,
  updates: Partial<UserMeta>
): Promise<void> {
  const assignments: string[] = [];
  const values: (string | number | null)[] = [];
  const settingAssignments: string[] = [];
  const settingValues: (string | number | null)[] = [];

  if (updates.streakCount !== undefined) {
    if (!Number.isInteger(updates.streakCount) || updates.streakCount < 0) {
      throw new Error('Streak count must be a non-negative integer.');
    }
    assignments.push('streak_count = ?');
    values.push(updates.streakCount);
  }
  if (updates.lastActiveDate !== undefined) {
    assignments.push('last_active_date = ?');
    values.push(updates.lastActiveDate);
  }
  if (updates.themePreference !== undefined) {
    if (!['dark', 'light', 'system'].includes(updates.themePreference)) {
      throw new Error('Theme preference must be dark, light, or system.');
    }
    assignments.push('theme_preference = ?');
    values.push(updates.themePreference === 'light' ? 'light' : 'dark');
    settingAssignments.push('appearance_mode = ?');
    settingValues.push(updates.themePreference);
  }
  if (updates.themePalette !== undefined) {
    if (!['forest', 'ocean', 'warm'].includes(updates.themePalette)) {
      throw new Error('Theme palette is not supported.');
    }
    settingAssignments.push('theme_palette = ?');
    settingValues.push(updates.themePalette);
  }
  if (updates.dailyReminderEnabled !== undefined) {
    settingAssignments.push('daily_reminder_enabled = ?');
    settingValues.push(updates.dailyReminderEnabled ? 1 : 0);
  }
  if (updates.dailyReminderHour !== undefined) {
    if (!Number.isInteger(updates.dailyReminderHour) || updates.dailyReminderHour < 0 || updates.dailyReminderHour > 23) {
      throw new Error('Reminder hour must be between 0 and 23.');
    }
    settingAssignments.push('daily_reminder_hour = ?');
    settingValues.push(updates.dailyReminderHour);
  }
  if (updates.dailyReminderMinute !== undefined) {
    if (!Number.isInteger(updates.dailyReminderMinute) || updates.dailyReminderMinute < 0 || updates.dailyReminderMinute > 59) {
      throw new Error('Reminder minute must be between 0 and 59.');
    }
    settingAssignments.push('daily_reminder_minute = ?');
    settingValues.push(updates.dailyReminderMinute);
  }
  if (updates.budgetAlertsEnabled !== undefined) {
    settingAssignments.push('budget_alerts_enabled = ?');
    settingValues.push(updates.budgetAlertsEnabled ? 1 : 0);
  }
  if (updates.hideBalances !== undefined) {
    assignments.push('hide_balances = ?');
    values.push(updates.hideBalances ? 1 : 0);
  }
  if (updates.nickname !== undefined) {
    const nickname = updates.nickname?.trim() ?? '';
    if (!nickname) throw new Error('Nickname cannot be empty.');
    if (nickname.length > 32) throw new Error('Nickname must be 32 characters or fewer.');
    assignments.push('nickname = ?');
    values.push(nickname);
  }
  if (assignments.length === 0 && settingAssignments.length === 0) {
    return;
  }

  await runInTransaction(db, async () => {
    if (assignments.length > 0) {
      await db.runAsync(`UPDATE user_meta SET ${assignments.join(', ')} WHERE id = 1`, values);
    }
    if (settingAssignments.length > 0) {
      await db.runAsync(
        `UPDATE app_settings SET ${settingAssignments.join(', ')} WHERE id = 1`,
        settingValues
      );
    }
  });
  notifyLiveQueries();
}

export async function recordActiveDay(db: SQLiteDatabase, today: Date = new Date()): Promise<number> {
  const meta = await getUserMeta(db);
  const todayKey = getLocalDateKey(today);
  if (meta.lastActiveDate === todayKey) {
    return meta.streakCount;
  }

  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const nextStreak =
    meta.lastActiveDate === getLocalDateKey(yesterday) ? meta.streakCount + 1 : 1;
  await updateUserMeta(db, { streakCount: nextStreak, lastActiveDate: todayKey });
  return nextStreak;
}

export function liveQuery<T>(
  db: SQLiteDatabase,
  query: (database: SQLiteDatabase) => Promise<T>,
  observer: { next: (value: T) => void; error: (error: Error) => void }
): () => void {
  let active = true;
  const refresh = async () => {
    try {
      const value = await query(db);
      if (active) {
        observer.next(value);
      }
    } catch (error) {
      if (active) {
        observer.error(toError(error));
      }
    }
  };

  liveQueryListeners.add(refresh);
  void refresh();
  return () => {
    active = false;
    liveQueryListeners.delete(refresh);
  };
}

export function useLiveQuery<T>(
  queryKey: string,
  query: (db: SQLiteDatabase) => Promise<T>,
  dependencies: readonly unknown[] = []
): LiveQueryState<T> {
  const db = useSQLiteContext();
  const queryRef = useRef(query);
  queryRef.current = query;
  const serializedDependencies = JSON.stringify(dependencies);
  const [state, setState] = useState<LiveQueryState<T>>({
    data: undefined,
    error: null,
    loading: true,
  });

  useEffect(() => {
    let active = true;
    let refreshing = false;
    let refreshPending = false;
    const refresh = async () => {
      if (refreshing) {
        refreshPending = true;
        return;
      }

      refreshing = true;
      do {
        refreshPending = false;
        setState((current) => ({ ...current, loading: current.data === undefined, error: null }));
        try {
          const data = await queryRef.current(db);
          if (active) setState({ data, error: null, loading: false });
        } catch (error) {
          if (active) {
            setState((current) => ({ ...current, error: toError(error), loading: false }));
          }
        }
      } while (active && refreshPending);
      refreshing = false;
    };

    liveQueryListeners.add(refresh);
    void refresh();
    return () => {
      active = false;
      liveQueryListeners.delete(refresh);
    };
  }, [db, queryKey, serializedDependencies]);

  return state;
}

export function useNetWorth(): LiveQueryState<NetWorthSummary> {
  return useLiveQuery('net-worth', getNetWorth);
}

export function useAccountsWithBalances(): LiveQueryState<AccountSummary[]> {
  return useLiveQuery('account-balances', getAccountsWithBalances);
}

export function useAccountTemplates(): LiveQueryState<AccountTemplate[]> {
  return useLiveQuery('account-templates', getAccountTemplates);
}

export function useDailyBalanceTrend(now: Date = new Date()): LiveQueryState<DailyBalance[]> {
  const dayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  return useLiveQuery('daily-balance-trend', (db) => getDailyBalanceTrend(db, now), [dayKey]);
}

export function useRecentIncome(
  period: WalletIncomePeriod,
  now: Date = new Date(),
  limit = 5
): LiveQueryState<RecentTransaction[]> {
  const dayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  return useLiveQuery(
    `recent-income-${period}`,
    (db) => getRecentIncome(db, period, now, limit),
    [period, dayKey, limit]
  );
}

export function useTodaysSnapshot(now: Date = new Date()): LiveQueryState<TodaysSnapshot> {
  const dayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  return useLiveQuery('todays-snapshot', (db) => getTodaysSnapshot(db, now), [dayKey]);
}

export function useCategoryBudgetProgress(
  month: string = getMonthKey(),
  kind: CategoryKind | 'all' = 'expense'
): LiveQueryState<CategoryBudgetProgress[]> {
  return useLiveQuery(
    `category-budget-progress-${kind}`,
    (db) => getCategoryBudgetProgress(db, month, kind),
    [month, kind]
  );
}

export function useCategoryBudgetTransactions(
  categoryId: string | null,
  interval: BudgetInterval,
  effectiveFrom: number | null,
  month: string = getMonthKey()
): LiveQueryState<RecentTransaction[]> {
  return useLiveQuery(
    `category-budget-tx-${categoryId ?? 'none'}-${interval}-${effectiveFrom ?? 'full'}-${month}`,
    (db) =>
      categoryId
        ? getCategoryBudgetTransactions(db, categoryId, interval, effectiveFrom, month)
        : Promise.resolve([]),
    [categoryId, interval, effectiveFrom, month]
  );
}

export function useCategoryBudgetFullCycleSpent(
  categoryId: string | null,
  interval: BudgetInterval,
  month: string = getMonthKey()
): LiveQueryState<number> {
  return useLiveQuery(
    `category-budget-full-spent-${categoryId ?? 'none'}-${interval}-${month}`,
    (db) =>
      categoryId
        ? getCategoryBudgetFullCycleSpent(db, categoryId, interval, month)
        : Promise.resolve(0),
    [categoryId, interval, month]
  );
}

export function usePersonalGoals(): LiveQueryState<PersonalGoal[]> {
  return useLiveQuery('personal-goals', getPersonalGoals);
}

export function useDebts(): LiveQueryState<DebtRecord[]> {
  return useLiveQuery('debts', getDebts);
}

export function useRecentTransactions(
  limit = 5
): LiveQueryState<RecentTransaction[]> {
  return useLiveQuery('recent-transactions', (db) => getRecentTransactions(db, limit), [limit]);
}

export function useAllTransactions(): LiveQueryState<HistoryTransaction[]> {
  return useLiveQuery('all-transactions', getAllTransactions);
}

export function useAccountTransactions(
  accountId: string,
  period: AccountTransactionPeriod,
  now: Date = new Date()
): LiveQueryState<AccountTransaction[]> {
  const dayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  return useLiveQuery(
    `account-transactions-${accountId}-${period}`,
    (db) => getAccountTransactions(db, accountId, period, now),
    [accountId, period, dayKey]
  );
}

export function useLastSevenDaysSpending(
  now: Date = new Date()
): LiveQueryState<SpendingDay[]> {
  const dayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  return useLiveQuery('seven-day-spending', (db) => getLastSevenDaysSpending(db, now), [dayKey]);
}

export function useSpendingPeriodSummary(
  period: SpendingPeriod,
  now: Date = new Date()
): LiveQueryState<SpendingPeriodSummary> {
  const dayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  return useLiveQuery(
    `spending-period-${period}`,
    (db) => getSpendingPeriodSummary(db, period, now),
    [period, dayKey]
  );
}

export function useCategories(
  kind: CategoryKind
): LiveQueryState<{ id: string; name: string; icon: string; color: string }[]> {
  return useLiveQuery(`categories-${kind}`, (db) => getCategories(db, kind), [kind]);
}

export function useUserMeta(): LiveQueryState<UserMeta> {
  return useLiveQuery('user-meta', getUserMeta);
}

export function getMonthKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function getLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

function getMonthBounds(month: string): { start: number; end: number } {
  validateMonth(month);
  const [yearText, monthText] = month.split('-');
  const year = Number(yearText);
  const monthIndex = Number(monthText) - 1;
  return {
    start: new Date(year, monthIndex, 1).getTime(),
    end: new Date(year, monthIndex + 1, 1).getTime(),
  };
}

function validateMonth(month: string): void {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new Error(`Invalid budget month "${month}". Expected YYYY-MM.`);
  }
}

function assertNonNegativeCents(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative integer amount in centavos.`);
  }
  return value;
}

function assertPositiveCents(value: number): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error('Transaction amount must be a positive integer amount in centavos.');
  }
  return value;
}

function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function notifyLiveQueries(): void {
  for (const listener of liveQueryListeners) {
    listener();
  }
}

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}
