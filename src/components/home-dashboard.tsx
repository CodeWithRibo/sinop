import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';
import { useEffect, useState } from 'react';
import { useSQLiteContext } from 'expo-sqlite';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useDesignSystem } from '@/components/design-system-provider';
import { SegmentedControl } from '@/components/segmented-control';
import { QuickTransactionModal } from '@/components/quick-transaction-modal';
import { getCategoryIconSymbol } from '@/constants/category-icons';
import {
  TransactionDetailsModal,
} from '@/components/transaction-details-modal';
import {
  getBudgetIntervalLabel,
  getMonthKey,
  recordActiveDay,
  useCategoryBudgetProgress,
  deleteTransaction,
  useNetWorth,
  useRecentTransactions,
  useSpendingPeriodSummary,
  useTodaysSnapshot,
  useUserMeta,
  type RecentTransaction,
  type AccountTransaction,
  type SpendingPeriod,
  type SpendingPeriodSummary,
  type TransactionType,
} from '@/db';

type HomeDashboardProps = {
  onOpenHistory: () => void;
  onOpenSettings: () => void;
  onOpenCategoryBudget: () => void;
};

const MASKED_BALANCE = '••••••';
const spendingPeriodOptions = [
  { label: 'Day', value: 'day' },
  { label: 'Week', value: 'week' },
  { label: 'Month', value: 'month' },
] as const;

export function HomeDashboard({
  onOpenHistory,
  onOpenSettings,
  onOpenCategoryBudget,
}: HomeDashboardProps) {
  const db = useSQLiteContext();
  const { tokens, resolvedTheme, setPreference, hideBalances, setHideBalances } = useDesignSystem();
  const netWorth = useNetWorth();
  const snapshot = useTodaysSnapshot();
  const recent = useRecentTransactions(5);
  const categoryBudgets = useCategoryBudgetProgress(getMonthKey());
  const userMeta = useUserMeta();
  const [activityError, setActivityError] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [selectedTransaction, setSelectedTransaction] = useState<RecentTransaction | null>(null);
  const [transactionToEdit, setTransactionToEdit] = useState<AccountTransaction | null>(null);
  const [spendingPeriod, setSpendingPeriod] = useState<SpendingPeriod>('day');
  const [now, setNow] = useState(() => new Date());
  const spending = useSpendingPeriodSummary(spendingPeriod, now);

  useEffect(() => {
    let active = true;
    recordActiveDay(db).catch((error: unknown) => {
      if (active) {
        setActivityError(error instanceof Error ? error.message : String(error));
      }
    });
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [db]);

  const hasData = netWorth.data?.hasData ?? false;
  const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'long' }).format(now);
  const monthDay = new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric' }).format(now);
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const todayLabel = `${weekday}, ${monthDay}`.toUpperCase();
  const daySnapshot = snapshot.data;
  const spendingData = spending.data;
  const recentTransactions = recent.data ?? [];
  const maxPeriodSpend = Math.max(...(spendingData?.buckets.map((bucket) => bucket.amountCents) ?? []), 1);
  const displayAmount = (cents: number) => (hideBalances ? MASKED_BALANCE : formatMoney(cents));
  const dashboardError =
    netWorth.error ??
    snapshot.error ??
    recent.error ??
    categoryBudgets.error ??
    userMeta.error;

  const toggleBalances = async () => {
    setSettingsError(null);
    try {
      await setHideBalances(!hideBalances);
    } catch (error) {
      setSettingsError(error instanceof Error ? error.message : String(error));
    }
  };
  const toggleTheme = async () => {
    setSettingsError(null);
    try {
      await setPreference(resolvedTheme === 'dark' ? 'light' : 'dark');
    } catch (error) {
      setSettingsError(error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.safeArea, { backgroundColor: tokens.bgApp }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <View style={styles.page}>
          <View style={styles.topRow}>
            <View style={[styles.streakPill, { backgroundColor: tokens.bgElevated }]}>
              <SymbolView
                name={{ ios: 'leaf.fill', android: 'eco', web: 'eco' }}
                tintColor={tokens.accentPrimary}
                size={14}
              />
              <Text style={[styles.streakText, { color: tokens.textPrimary }]}>
              {userMeta.loading
                ? 'Loading streak'
                : userMeta.error
                  ? 'Streak unavailable'
                  : `${userMeta.data?.streakCount ?? 0} day streak`}
              </Text>
            </View>
            <View style={styles.headerActions}>
              <HeaderAction
                accessibilityLabel={hideBalances ? 'Show balances' : 'Hide balances'}
                icon={{
                  ios: hideBalances ? 'eye.slash.fill' : 'eye.fill',
                  android: hideBalances ? 'visibility_off' : 'visibility',
                  web: hideBalances ? 'visibility_off' : 'visibility',
                }}
                color={tokens.textMuted}
                backgroundColor={tokens.bgElevated}
                onPress={toggleBalances}
              />
              <HeaderAction
                accessibilityLabel={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
                icon={{
                  ios: resolvedTheme === 'dark' ? 'sun.max.fill' : 'moon.fill',
                  android: resolvedTheme === 'dark' ? 'light_mode' : 'dark_mode',
                  web: resolvedTheme === 'dark' ? 'light_mode' : 'dark_mode',
                }}
                color={tokens.textMuted}
                backgroundColor={tokens.bgElevated}
                onPress={toggleTheme}
              />
              <HeaderAction
                accessibilityLabel="Open settings"
                icon={{
                  ios: 'gearshape.fill',
                  android: 'settings',
                  web: 'settings',
                }}
                color={tokens.textMuted}
                backgroundColor={tokens.bgElevated}
                onPress={onOpenSettings}
              />
            </View>
          </View>

          <Text style={[styles.date, { color: tokens.textMuted }]}>{todayLabel}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.greeting, { color: tokens.textPrimary }]}>
            {greeting}, {userMeta.data?.nickname ?? 'Friend'}!
          </Text>
          <Text style={[styles.intro, { color: tokens.textMuted }]}>
            A clearer view of your money starts here.
          </Text>

          {activityError ? (
            <Text accessibilityRole="alert" style={[styles.inlineError, { color: tokens.statusExpense }]}>
              Daily check-in could not be saved: {activityError}
            </Text>
          ) : null}
          {settingsError ? (
            <Text accessibilityRole="alert" style={[styles.inlineError, { color: tokens.statusExpense }]}>
              Settings could not be saved: {settingsError}
            </Text>
          ) : null}
          {dashboardError ? (
            <Text accessibilityRole="alert" style={[styles.inlineError, { color: tokens.statusExpense }]}>
              Dashboard data could not be loaded: {dashboardError.message}
            </Text>
          ) : null}

          <Animated.View
            entering={FadeInDown.duration(320).delay(60)}
            style={[
              styles.netWorthCard,
              { backgroundColor: tokens.bgCard, borderColor: tokens.border },
            ]}>
            <View style={styles.cardHeadingRow}>
              <Text style={[styles.cardEyebrow, { color: tokens.textMuted }]}>TOTAL NET WORTH</Text>
              <SymbolView
                name={{ ios: 'arrow.up.right', android: 'north_east', web: 'north_east' }}
                tintColor={tokens.accentPrimary}
                size={16}
              />
            </View>
            <Text style={[styles.netWorthAmount, { color: tokens.textPrimary }]}>
              {netWorth.error
                ? 'Unavailable'
                : netWorth.loading && !netWorth.data
                  ? 'Loading…'
                  : displayAmount(netWorth.data?.amountCents ?? 0)}
            </Text>
            <View style={styles.netWorthFooter}>
              <View style={[styles.accountCountDot, { backgroundColor: tokens.accentPrimary }]} />
              <Text style={[styles.netWorthCaption, { color: tokens.textMuted }]}>
                {hasData
                  ? `${netWorth.data?.accountCount ?? 0} ${netWorth.data?.accountCount === 1 ? 'account' : 'accounts'}`
                  : 'Add an account to see your full picture'}
              </Text>
            </View>
          </Animated.View>

          <Animated.View
            entering={FadeInDown.duration(320).delay(180)}
            style={[
              styles.spendingCard,
              { backgroundColor: tokens.bgCard, borderColor: tokens.border },
            ]}>
            <View style={styles.spendingHeading}>
              <View>
                <Text style={[styles.cardEyebrow, { color: tokens.textMuted }]}>SPENDING</Text>
                <Text style={[styles.spendingTotal, { color: tokens.textPrimary }]}>
                  {spending.error
                    ? 'Unavailable'
                    : spending.loading && !spending.data
                      ? 'Loading…'
                      : displayAmount(spendingData?.totalCents ?? 0)}
                </Text>
                <Text style={[styles.spendingCaption, { color: tokens.textMuted }]}>
                  {getSpendingCaption(spendingPeriod, spendingData?.hasTransactions ?? false)}
                </Text>
              </View>
              <View style={[styles.spendingIcon, { backgroundColor: tokens.bgElevated }]}>
                <SymbolView
                  name={{ ios: 'chart.bar.fill', android: 'bar_chart', web: 'bar_chart' }}
                  tintColor={tokens.accentPrimary}
                  size={19}
                />
              </View>
            </View>

            <SegmentedControl
              options={spendingPeriodOptions}
              value={spendingPeriod}
              onValueChange={setSpendingPeriod}
            />

            {spendingPeriod !== 'day' ? (
              spending.error ? (
                <Text style={[styles.inlineError, { color: tokens.statusExpense }]}>
                  Spending chart unavailable: {spending.error.message}
                </Text>
              ) : spending.loading && !spending.data ? (
                <View style={styles.chartLoading}>
                  <Text style={[styles.summaryFootnote, { color: tokens.textMuted }]}>
                    Loading spending…
                  </Text>
                </View>
              ) : (
                <SpendingPeriodChart
                  summary={spendingData}
                  maxAmount={maxPeriodSpend}
                  tokens={tokens}
                  hideBalances={hideBalances}
                />
              )
            ) : null}

            {spending.error ? null : (
              <SpendingSplitBreakdown
                totalCents={spendingData?.totalCents ?? 0}
                budgetedCents={spendingData?.budgetedCents ?? 0}
                unbudgetedCents={spendingData?.unbudgetedCents ?? 0}
                hasTransactions={spendingData?.hasTransactions ?? false}
                displayAmount={displayAmount}
                onPress={onOpenCategoryBudget}
                tokens={tokens}
              />
            )}
          </Animated.View>

          <View style={styles.activityHeading}>
            <View>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>Recent activity</Text>
              <Text style={[styles.sectionSubtitle, { color: tokens.textMuted }]}>
                {recentTransactions.length
                  ? 'Your latest money moves'
                  : 'Transactions you add will appear here'}
              </Text>
            </View>
            {recentTransactions.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={onOpenHistory}
                style={styles.viewAllButton}>
                <Text style={[styles.viewAllText, { color: tokens.accentPrimary }]}>See all</Text>
                <SymbolView
                  name={{ ios: 'arrow.right', android: 'arrow_forward', web: 'arrow_forward' }}
                  tintColor={tokens.accentPrimary}
                  size={13}
                />
              </Pressable>
            ) : null}
          </View>

          {recent.loading && !recent.data ? (
            <View style={[styles.activityEmpty, { backgroundColor: tokens.bgCard }]}>
              <Text style={[styles.emptyTitle, { color: tokens.textMuted }]}>Loading activity…</Text>
            </View>
          ) : recentTransactions.length > 0 ? (
            <View style={[styles.activityList, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
              {recentTransactions.map((transaction, index) => (
                  <TransactionRow
                    key={transaction.id}
                    transaction={transaction}
                    now={now}
                    hideBalances={hideBalances}
                    isLast={index === recentTransactions.length - 1}
                    onPress={() => setSelectedTransaction(transaction)}
                  />
              ))}
            </View>
          ) : (
            <View
              style={[
                styles.activityEmpty,
                { backgroundColor: tokens.bgCard, borderColor: tokens.border },
              ]}>
              <View style={[styles.emptyIcon, { backgroundColor: tokens.bgElevated }]}>
                <SymbolView
                  name={{ ios: 'tray', android: 'inbox', web: 'inbox' }}
                  tintColor={tokens.textMuted}
                  size={20}
                />
              </View>
              <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                {recent.error ? 'Activity unavailable' : hasData ? 'No activity yet' : 'A fresh start'}
              </Text>
              <Text style={[styles.emptyDescription, { color: tokens.textMuted }]}>
                {recent.error
                  ? 'We could not load your recent transactions. Check the message above and try again.'
                  : hasData
                    ? 'Your transactions will show up here once you start recording them.'
                    : 'Your balance and activity will grow as you record transactions.'}
              </Text>
            </View>
          )}

          {categoryBudgets.data && categoryBudgets.data.length > 0 ? (
            <View style={styles.categorySection}>
              <View style={styles.categoryHeading}>
                <View>
                  <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>Budget check-in</Text>
                  <Text style={[styles.sectionSubtitle, { color: tokens.textMuted }]}>
                   Your active category budgets
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={onOpenCategoryBudget}
                  style={styles.viewAllButton}>
                  <Text style={[styles.viewAllText, { color: tokens.accentPrimary }]}>Manage</Text>
                  <SymbolView
                    name={{ ios: 'arrow.right', android: 'arrow_forward', web: 'arrow_forward' }}
                    tintColor={tokens.accentPrimary}
                    size={13}
                  />
                </Pressable>
              </View>
              <View style={[styles.categoryList, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
                {categoryBudgets.data.map((category, index) => (
                  <Pressable
                    key={category.categoryId}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${category.name} in Category budget`}
                    onPress={onOpenCategoryBudget}
                    style={({ pressed }) => [
                      styles.categoryItem,
                      pressed && styles.rowPressed,
                    ]}>
                    {index > 0 ? <View style={[styles.categoryDivider, { backgroundColor: tokens.border }]} /> : null}
                    <View style={styles.categoryRowContent}>
                      <View style={styles.categoryCopy}>
                        <View style={styles.categoryLine}>
                          <View style={[styles.categoryDot, { backgroundColor: category.color }]} />
                          <Text numberOfLines={1} style={[styles.categoryName, { color: tokens.textPrimary }]}>
                            {category.name}
                          </Text>
                          <Text
                            style={[
                              styles.categoryPercent,
                              { color: tokens.textPrimary },
                            ]}>
                            {displayAmount(category.spentCents)}
                            <Text style={{ color: tokens.textMuted }}>
                              {' / '}
                              {displayAmount(category.allocatedCents)}
                            </Text>
                          </Text>
                        </View>
                        <View style={[styles.categoryProgressTrack, { backgroundColor: tokens.bgElevated }]}>
                          <View
                            style={[
                              styles.categoryProgressFill,
                              {
                                backgroundColor: category.isOverBudget ? tokens.statusExpense : category.color,
                                width: `${Math.min(category.percentage, 100)}%`,
                              },
                            ]}
                          />
                        </View>
                        <Text
                          style={[
                            styles.categoryBudgetStatus,
                            {
                              color: category.allocatedCents === 0
                                ? tokens.statusWarning
                                : category.isOverBudget
                                  ? tokens.statusExpense
                                  : tokens.textMuted,
                            },
                          ]}>
                          {category.allocatedCents === 0
                            ? 'No category limit set'
                            : category.isOverBudget
                              ? `${displayAmount(category.spentCents - category.allocatedCents)} over limit`
                              : `${displayAmount(category.allocatedCents - category.spentCents)} left`}
                          {category.allocatedCents > 0 ? ` · ${Math.round(category.percentage)}% used` : ''}
                          {` · ${getBudgetIntervalLabel(category.interval)}`}
                        </Text>
                      </View>
                      <SymbolView
                        name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
                        tintColor={tokens.textMuted}
                        size={14}
                      />
                    </View>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          <Text style={[styles.footerNote, { color: tokens.textMuted }]}>
            Your data stays on this device.
          </Text>
        </View>
      </ScrollView>
      <TransactionDetailsModal
        transaction={selectedTransaction}
        visible={selectedTransaction !== null}
        onClose={() => setSelectedTransaction(null)}
        onEdit={() => {
          if (!selectedTransaction) return;
          setTransactionToEdit({
            id: selectedTransaction.id,
            title: selectedTransaction.title,
            type: selectedTransaction.type,
            amountCents: selectedTransaction.amountCents,
            timestamp: selectedTransaction.timestamp,
            direction: selectedTransaction.type === 'income' ? 'in' : 'out',
            accountId: selectedTransaction.accountId,
            transferAccountId: selectedTransaction.transferAccountId,
            categoryId: selectedTransaction.categoryId,
            categoryName: selectedTransaction.categoryName,
            categoryColor: selectedTransaction.categoryColor,
            categoryIcon: selectedTransaction.categoryIcon,
            transferAccountName: selectedTransaction.transferAccountName,
            imageUri: selectedTransaction.imageUri,
          });
          setSelectedTransaction(null);
        }}
        onDelete={() => {
          if (!selectedTransaction) return Promise.resolve();
          return deleteTransaction(db, selectedTransaction.id);
        }}
      />
      <QuickTransactionModal
        visible={transactionToEdit !== null}
        initialTransaction={transactionToEdit}
        mode="edit"
        onClose={() => setTransactionToEdit(null)}
      />
    </SafeAreaView>
  );
}

function HeaderAction({
  accessibilityLabel,
  icon,
  color,
  backgroundColor,
  onPress,
}: {
  accessibilityLabel: string;
  icon: ComponentProps<typeof SymbolView>['name'];
  color: string;
  backgroundColor: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.headerAction,
        { backgroundColor },
        pressed && styles.pressed,
      ]}>
      <SymbolView name={icon} tintColor={color} size={17} />
    </Pressable>
  );
}

function SpendingPeriodChart({
  summary,
  maxAmount,
  tokens,
  hideBalances,
}: {
  summary: SpendingPeriodSummary | undefined;
  maxAmount: number;
  tokens: ReturnType<typeof useDesignSystem>['tokens'];
  hideBalances: boolean;
}) {
  const buckets = summary?.buckets ?? [];
  return (
    <View>
      <View
        accessibilityLabel={
          summary?.period === 'month'
            ? 'Spending by week this month'
            : 'Spending by day for the last seven days'
        }
        style={styles.chart}
        accessibilityRole="image">
        {buckets.map((bucket, index) => {
          const height =
            bucket.amountCents === 0 ? 4 : Math.max(6, (bucket.amountCents / maxAmount) * 48);
          return (
            <View key={bucket.key} style={styles.chartColumn}>
              <Text numberOfLines={1} style={[styles.chartAmount, { color: tokens.textMuted }]}>
                {bucket.amountCents > 0
                  ? hideBalances
                    ? '••'
                    : formatCompactMoney(bucket.amountCents)
                  : ''}
              </Text>
              <View style={styles.chartBarTrack}>
                <View
                  style={[
                    styles.chartBar,
                    {
                      height,
                      backgroundColor:
                        bucket.amountCents > 0 ? tokens.accentPrimary : tokens.border,
                    },
                  ]}
                />
              </View>
              <Text style={[styles.chartLabel, { color: tokens.textMuted }]}>{bucket.label}</Text>
            </View>
          );
        })}
      </View>
      {!summary?.hasTransactions ? (
        <Text style={[styles.chartEmptyText, { color: tokens.textMuted }]}>
          No expenses recorded for this period yet.
        </Text>
      ) : null}
    </View>
  );
}

function SpendingSplitBreakdown({
  totalCents,
  budgetedCents,
  unbudgetedCents,
  hasTransactions,
  displayAmount,
  onPress,
  tokens,
}: {
  totalCents: number;
  budgetedCents: number;
  unbudgetedCents: number;
  hasTransactions: boolean;
  displayAmount: (cents: number) => string;
  onPress: () => void;
  tokens: ReturnType<typeof useDesignSystem>['tokens'];
}) {
  const budgetedPct = totalCents > 0 ? (budgetedCents / totalCents) * 100 : 0;
  const unbudgetedPct = totalCents > 0 ? (unbudgetedCents / totalCents) * 100 : 0;

  return (
    <View style={styles.splitContainer}>
      {hasTransactions && totalCents > 0 ? (
        <>
          <View
            accessibilityLabel={`Spending split: ${Math.round(budgetedPct)} percent budgeted, ${Math.round(unbudgetedPct)} percent unbudgeted or other`}
            style={[styles.splitBarTrack, { backgroundColor: tokens.bgElevated }]}>
            {budgetedCents > 0 ? (
              <View
                style={[
                  styles.splitBarSegment,
                  { backgroundColor: tokens.accentPrimary, width: `${budgetedPct}%` },
                ]}
              />
            ) : null}
            {unbudgetedCents > 0 ? (
              <View
                style={[
                  styles.splitBarSegment,
                  { backgroundColor: tokens.border, width: `${unbudgetedPct}%` },
                ]}
              />
            ) : null}
          </View>
          <View style={styles.splitLegendRow}>
            <View style={styles.splitLegendItem}>
              <View style={[styles.splitLegendDot, { backgroundColor: tokens.accentPrimary }]} />
              <Text numberOfLines={1} style={[styles.splitLegendLabel, { color: tokens.textMuted }]}>
                Budgeted:{' '}
                <Text style={[styles.splitLegendValue, { color: tokens.textPrimary }]}>
                  {displayAmount(budgetedCents)}
                </Text>
              </Text>
            </View>
            <View style={styles.splitLegendItem}>
              <View style={[styles.splitLegendDot, { backgroundColor: tokens.border }]} />
              <Text numberOfLines={1} style={[styles.splitLegendLabel, { color: tokens.textMuted }]}>
                Unbudgeted / other:{' '}
                <Text style={[styles.splitLegendValue, { color: tokens.textPrimary }]}>
                  {displayAmount(unbudgetedCents)}
                </Text>
              </Text>
            </View>
          </View>
        </>
      ) : (
        <Text style={[styles.splitEmptyHint, { color: tokens.textMuted }]}>
          No expenses recorded in this period
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Manage category limits"
        onPress={onPress}
        style={({ pressed }) => [styles.splitFooterRow, pressed && styles.rowPressed]}>
        <Text style={[styles.splitFooterText, { color: tokens.accentPrimary }]}>
          Manage category limits
        </Text>
        <SymbolView
          name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
          tintColor={tokens.accentPrimary}
          size={12}
        />
      </Pressable>
    </View>
  );
}

function TransactionRow({
  transaction,
  now,
  hideBalances,
  isLast,
  onPress,
}: {
  transaction: RecentTransaction;
  now: Date;
  hideBalances: boolean;
  isLast: boolean;
  onPress: () => void;
}) {
  const { tokens } = useDesignSystem();
  const typeColor =
    transaction.type === 'income'
      ? tokens.statusIncome
      : transaction.type === 'expense'
        ? tokens.statusExpense
        : tokens.textMuted;
  const icon = transaction.type === 'transfer'
    ? getTransactionIcon(transaction.type)
    : transaction.categoryIcon
      ? getCategoryIconSymbol(transaction.categoryIcon)
      : getTransactionIcon(transaction.type);
  const iconColor = transaction.categoryColor ?? typeColor;
  const signedAmount =
    transaction.type === 'income'
      ? `+${formatMoney(transaction.amountCents)}`
      : transaction.type === 'expense'
        ? `−${formatMoney(transaction.amountCents)}`
        : formatMoney(transaction.amountCents);
  const when = formatRelativeTimestamp(transaction.timestamp, now);
  const detail =
    transaction.type === 'transfer'
      ? `${transaction.accountName} → ${transaction.transferAccountName ?? 'Account'}`
      : transaction.categoryName ?? transaction.accountName;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`View details for ${transaction.title}`}
      onPress={onPress}
      style={[
        styles.transactionRow,
        !isLast && { borderBottomColor: tokens.border, borderBottomWidth: StyleSheet.hairlineWidth },
      ]}>
      <View style={[styles.transactionIcon, { backgroundColor: `${iconColor}20` }]}>
        <SymbolView name={icon} tintColor={iconColor} size={18} />
      </View>
      <View style={styles.transactionCopy}>
        <Text numberOfLines={1} style={[styles.transactionTitle, { color: tokens.textPrimary }]}>
          {transaction.title}
        </Text>
        <Text numberOfLines={1} style={[styles.transactionDetail, { color: tokens.textMuted }]}>
          {when} · {detail}
        </Text>
      </View>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[styles.transactionAmount, { color: typeColor }]}>
        {hideBalances ? MASKED_BALANCE : signedAmount}
      </Text>
    </Pressable>
  );
}

function formatRelativeTimestamp(timestamp: number, now: Date): string {
  const date = new Date(timestamp);
  const time = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dateStart = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const dayDiff = Math.round((todayStart - dateStart) / 86_400_000);
  if (dayDiff === 0) return `Today, ${time}`;
  if (dayDiff === 1) return `Yesterday, ${time}`;
  const shortDate = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  }).format(date);
  return `${shortDate}, ${time}`;
}

function getTransactionIcon(type: TransactionType): ComponentProps<typeof SymbolView>['name'] {
  switch (type) {
    case 'income':
      return { ios: 'arrow.down.left', android: 'south_west', web: 'south_west' };
    case 'expense':
      return { ios: 'arrow.up.right', android: 'north_east', web: 'north_east' };
    case 'transfer':
      return { ios: 'arrow.left.arrow.right', android: 'swap_horiz', web: 'swap_horiz' };
  }
}

function formatMoney(cents: number): string {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

function formatCompactMoney(cents: number): string {
  return new Intl.NumberFormat(undefined, {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(cents / 100);
}

function getSpendingCaption(period: SpendingPeriod, hasTransactions: boolean): string {
  if (!hasTransactions) {
    return period === 'day'
      ? 'No expenses today'
      : period === 'week'
        ? 'No expenses this week'
        : 'No expenses this month';
  }
  if (period === 'day') {
    return 'Spent today';
  }
  if (period === 'week') {
    return 'Spent this week';
  }
  return 'Spent this month';
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  page: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 30,
    gap: 16,
  },
  topRow: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  streakPill: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: 999,
    paddingHorizontal: 12,
  },
  streakText: {
    fontSize: 11,
    fontWeight: '700',
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  headerAction: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.72,
    transform: [{ scale: 0.96 }],
  },
  date: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.9,
    marginBottom: -11,
  },
  greeting: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  intro: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: -14,
  },
  inlineError: {
    fontSize: 12,
    lineHeight: 17,
  },
  netWorthCard: {
    borderWidth: 1,
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingVertical: 14,
    gap: 6,
  },
  cardHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  netWorthAmount: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  netWorthFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  accountCountDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  netWorthCaption: {
    fontSize: 11,
  },
  spendingCard: {
    borderWidth: 1,
    borderRadius: 22,
    padding: 18,
    gap: 16,
  },
  spendingHeading: {
    minHeight: 75,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  spendingTotal: {
    marginTop: 5,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '700',
  },
  spendingCaption: {
    marginTop: 2,
    fontSize: 11,
  },
  spendingIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
  },
  dailyBudget: {
    gap: 8,
  },
  dailyBudgetHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  budgetLabelGroup: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  budgetRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  budgetSubnote: {
    fontSize: 9,
    lineHeight: 12,
  },
  budgetStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 4,
  },
  rowPressed: {
    opacity: 0.72,
  },
  dailyBudgetAmount: {
    fontSize: 13,
    fontWeight: '600',
  },
  chart: {
    height: 90,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingTop: 6,
  },
  chartColumn: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 5,
  },
  chartAmount: {
    minHeight: 12,
    fontSize: 9,
    fontWeight: '600',
  },
  chartBarTrack: {
    height: 48,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  chartBar: {
    width: 14,
    maxWidth: '60%',
    borderRadius: 6,
  },
  chartLabel: {
    fontSize: 9,
    fontWeight: '600',
  },
  chartEmptyText: {
    marginTop: 5,
    fontSize: 10,
    textAlign: 'center',
  },
  chartLoading: {
    height: 90,
    justifyContent: 'center',
    alignItems: 'center',
  },
  summaryFootnote: {
    fontSize: 10,
    lineHeight: 14,
  },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  remainingText: {
    fontSize: 9,
    fontWeight: '600',
  },
  activityHeading: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 5,
  },
  sectionTitle: {
    fontSize: 17,
    lineHeight: 21,
    fontWeight: '700',
  },
  sectionSubtitle: {
    marginTop: 3,
    fontSize: 11,
  },
  viewAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
  },
  viewAllText: {
    fontSize: 12,
    fontWeight: '600',
  },
  activityList: {
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 14,
  },
  transactionRow: {
    minHeight: 70,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 11,
  },
  transactionIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  transactionCopy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  transactionTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  transactionDetail: {
    fontSize: 10,
  },
  transactionAmount: {
    maxWidth: 106,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'right',
  },
  activityEmpty: {
    minHeight: 190,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 20,
    padding: 20,
  },
  emptyIcon: {
    width: 42,
    height: 42,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  emptyDescription: {
    maxWidth: 250,
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
    marginTop: 5,
  },
  categorySection: {
    gap: 10,
  },
  splitContainer: {
    gap: 8,
  },
  splitBarTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  splitBarSegment: {
    height: '100%',
  },
  splitLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  splitLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  splitLegendDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  splitLegendLabel: {
    fontSize: 10,
    fontWeight: '500',
  },
  splitLegendValue: {
    fontWeight: '700',
  },
  splitEmptyHint: {
    fontSize: 11,
    lineHeight: 15,
  },
  splitFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  splitFooterText: {
    fontSize: 11,
    fontWeight: '600',
  },
  categoryHeading: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  categoryList: {
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 14,
  },
  categoryItem: {
    minHeight: 68,
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 11,
  },
  categoryRowContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  categoryCopy: {
    flex: 1,
    minWidth: 0,
    gap: 7,
  },
  categoryLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  categoryDivider: {
    height: StyleSheet.hairlineWidth,
    marginBottom: 8,
  },
  categoryProgressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
    marginLeft: 17,
  },
  categoryProgressFill: {
    height: '100%',
    borderRadius: 2,
  },
  categoryDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  categoryName: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  categoryPercent: {
    flexShrink: 0,
    fontSize: 12,
    fontWeight: '700',
  },
  categoryBudgetStatus: {
    marginLeft: 17,
    fontSize: 10,
    fontWeight: '500',
  },
  footerNote: {
    fontSize: 10,
    textAlign: 'center',
    marginTop: 4,
  },
});
