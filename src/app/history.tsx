import { SymbolView } from 'expo-symbols';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import type { ComponentProps } from 'react';
import { useMemo, useState } from 'react';
import { useSQLiteContext } from 'expo-sqlite';
import {
  Modal,
  Platform,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AddAccountModal } from '@/components/add-account-modal';
import { AppButton } from '@/components/app-button';
import { useDesignSystem } from '@/components/design-system-provider';
import { QuickTransactionModal } from '@/components/quick-transaction-modal';
import { useToast } from '@/components/toast-provider';
import { getCategoryIconSymbol } from '@/constants/category-icons';
import {
  clearAccountOpeningBalance,
  deleteTransaction,
  useAccountsWithBalances,
  useAllTransactions,
  type AccountSummary,
  type AccountTransaction,
  type HistoryTransaction,
} from '@/db';

type HistoryFilter = 'all' | 'income' | 'expense' | 'transfer' | 'beginning_balance';
type HistorySection = {
  title: string;
  dateKey: string;
  dateDescription: string;
  incomingCents: number;
  expenseCents: number;
  endOfDayBalanceCents?: number;
  data: HistoryTransaction[];
};
type TransactionEditor = { transaction: AccountTransaction; mode: 'edit' | 'duplicate' } | null;
type SymbolName = NonNullable<ComponentProps<typeof SymbolView>['name']>;

const FILTERS: { label: string; value: HistoryFilter }[] = [
  { label: 'All', value: 'all' },
  { label: 'Income', value: 'income' },
  { label: 'Expenses', value: 'expense' },
  { label: 'Transfers', value: 'transfer' },
  { label: 'Adjustments', value: 'beginning_balance' },
];

function localTimeKey(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function parseTimeKey(value: string): string | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  return match ? `${match[1]}:${match[2]}` : null;
}

function formatTimeKey(value: string): string {
  const parsed = parseTimeKey(value);
  if (!parsed) return value;
  const [h, m] = parsed.split(':').map(Number);
  const date = new Date(2000, 0, 1, h, m);
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date);
}

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function dateFromKey(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.getFullYear() === Number(match[1]) &&
    date.getMonth() === Number(match[2]) - 1 &&
    date.getDate() === Number(match[3])
    ? date
    : null;
}

function formatMoney(cents: number): string {
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

function formatDateTime(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(timestamp));
}

function transactionKind(transaction: HistoryTransaction): string {
  if (transaction.type === 'beginning_balance' || transaction.isAdjustment) return 'Adjustment';
  if (transaction.type === 'income') return 'Incoming';
  if (transaction.type === 'expense') return 'Expenses';
  return 'Transfer';
}

function toAccountTransaction(transaction: HistoryTransaction): AccountTransaction {
  return {
    id: transaction.id,
    title: transaction.title,
    type: transaction.type,
    amountCents: transaction.amountCents,
    timestamp: transaction.timestamp,
    direction: transaction.direction,
    accountId: transaction.accountId,
    transferAccountId: transaction.transferAccountId,
    categoryId: transaction.categoryId,
    categoryName: transaction.categoryName,
    categoryColor: transaction.categoryColor,
    categoryIcon: transaction.categoryIcon,
    transferAccountName: transaction.transferAccountName,
    imageUri: transaction.imageUri,
    isAdjustment: transaction.isAdjustment,
    previousBalanceCents: transaction.previousBalanceCents,
    newBalanceCents: transaction.newBalanceCents,
  };
}

function getDateLabel(date: Date, todayKey: string): string {
  const today = dateFromKey(todayKey) ?? new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (localDateKey(date) === localDateKey(today)) return 'Today';
  if (localDateKey(date) === localDateKey(yesterday)) return 'Yesterday';
  return new Intl.DateTimeFormat(undefined, { weekday: 'long' }).format(date);
}

export default function HistoryScreen() {
  const db = useSQLiteContext();
  const { tokens, resolvedTheme, hideBalances } = useDesignSystem();
  const { showToast } = useToast();
  const history = useAllTransactions();
  const accountsState = useAccountsWithBalances();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [dateFromFilter, setDateFromFilter] = useState('');
  const [dateToFilter, setDateToFilter] = useState('');
  const [timeFromFilter, setTimeFromFilter] = useState('');
  const [timeToFilter, setTimeToFilter] = useState('');
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<'from' | 'to'>('from');
  const [pickerDate, setPickerDate] = useState(() => new Date());
  const [collapsedDates, setCollapsedDates] = useState<Set<string>>(() => new Set());
  const [activeAction, setActiveAction] = useState<HistoryTransaction | null>(null);
  const [pendingDelete, setPendingDelete] = useState<HistoryTransaction | null>(null);
  const [editor, setEditor] = useState<TransactionEditor>(null);
  const [editingBalanceAccount, setEditingBalanceAccount] = useState<AccountSummary | null>(null);
  const accounts = accountsState.data ?? [];
  const todayKey = localDateKey(new Date());

  const balanceAfterByTxId = useMemo(() => {
    const running = new Map<string, number>();
    for (const account of accounts) {
      running.set(account.id, account.balanceCents);
    }
    const result = new Map<string, number>();
    const sorted = [...(history.data ?? [])].sort((a, b) => b.timestamp - a.timestamp);
    for (const tx of sorted) {
      const currentBal = running.get(tx.accountId);
      if (currentBal !== undefined) {
        result.set(tx.id, currentBal);
        let delta = 0;
        if (tx.type === 'income') delta = tx.amountCents;
        else if (tx.type === 'expense') delta = -tx.amountCents;
        else if (tx.type === 'transfer') delta = -tx.amountCents;
        else if (tx.type === 'beginning_balance') delta = tx.direction === 'in' ? tx.amountCents : -tx.amountCents;
        running.set(tx.accountId, currentBal - delta);
      }
      if (tx.type === 'transfer' && tx.transferAccountId) {
        const destBal = running.get(tx.transferAccountId);
        if (destBal !== undefined) {
          running.set(tx.transferAccountId, destBal - tx.amountCents);
        }
      }
    }
    return result;
  }, [accounts, history.data]);

  const netWorthByDateKey = useMemo(() => {
    const result = new Map<string, number>();
    const includedAccountIds = new Set(
      accounts
        .filter((account) => !account.isArchived && !account.excludeFromNetWorth)
        .map((account) => account.id)
    );
    let runningNetWorth = accounts
      .filter((account) => includedAccountIds.has(account.id))
      .reduce((sum, account) => sum + account.balanceCents, 0);
    const sorted = [...(history.data ?? [])].sort((a, b) => b.timestamp - a.timestamp);
    for (const tx of sorted) {
      const key = localDateKey(new Date(tx.timestamp));
      if (!result.has(key)) {
        result.set(key, runningNetWorth);
      }
      if (!includedAccountIds.has(tx.accountId)) continue;
      if (tx.type === 'income') {
        runningNetWorth -= tx.amountCents;
      } else if (tx.type === 'expense') {
        runningNetWorth += tx.amountCents;
      } else if (tx.type === 'beginning_balance') {
        runningNetWorth -= tx.direction === 'in' ? tx.amountCents : -tx.amountCents;
      }
    }
    return result;
  }, [accounts, history.data]);

  const visibleTransactions = useMemo(() => {
    const text = query.trim().toLocaleLowerCase();
    const validFrom = dateFromKey(dateFromFilter) ? dateFromFilter : null;
    const validTo = dateFromKey(dateToFilter) ? dateToFilter : null;
    const validTimeFrom = parseTimeKey(timeFromFilter);
    const validTimeTo = parseTimeKey(timeToFilter);
    return (history.data ?? []).filter((transaction) => {
      const isAdjustment = transaction.type === 'beginning_balance' || Boolean(transaction.isAdjustment);
      if (filter === 'beginning_balance' && !isAdjustment) return false;
      if (filter !== 'all' && filter !== 'beginning_balance' && (isAdjustment || transaction.type !== filter)) return false;
      const txDate = new Date(transaction.timestamp);
      const transactionDate = localDateKey(txDate);
      if (validFrom && transactionDate < validFrom) return false;
      if (validTo && transactionDate > validTo) return false;
      const transactionTime = localTimeKey(txDate);
      if (validTimeFrom && transactionTime < validTimeFrom) return false;
      if (validTimeTo && transactionTime > validTimeTo) return false;
      if (!text) return true;
      const searchable = [
        transaction.title,
        transaction.accountName,
        transaction.categoryName,
        transaction.transferAccountName,
        transactionKind(transaction),
      ].filter(Boolean).join(' ').toLocaleLowerCase();
      return searchable.includes(text);
    });
  }, [dateFromFilter, dateToFilter, filter, history.data, query, timeFromFilter, timeToFilter]);

  const sections = useMemo<HistorySection[]>(() => {
    const groups = new Map<string, HistoryTransaction[]>();
    for (const transaction of visibleTransactions) {
      const key = localDateKey(new Date(transaction.timestamp));
      const group = groups.get(key);
      if (group) group.push(transaction);
      else groups.set(key, [transaction]);
    }
    return Array.from(groups, ([dateKey, transactions]) => {
      const date = dateFromKey(dateKey) ?? new Date();
      const incomingCents = transactions.reduce(
        (sum, transaction) =>
          sum + (transaction.type === 'income' && !transaction.isAdjustment
            ? transaction.amountCents
            : 0),
        0
      );
      const expenseCents = transactions.reduce(
        (sum, transaction) =>
          sum + (transaction.type === 'expense' && !transaction.isAdjustment
            ? transaction.amountCents
            : 0),
        0
      );
      return {
        title: getDateLabel(date, todayKey),
        dateKey,
        dateDescription: new Intl.DateTimeFormat(undefined, {
          month: 'long',
          day: 'numeric',
          year: 'numeric',
        }).format(date),
        incomingCents,
        expenseCents,
        endOfDayBalanceCents: netWorthByDateKey.get(dateKey),
        data: collapsedDates.has(dateKey) ? [] : transactions,
      };
    });
  }, [collapsedDates, netWorthByDateKey, todayKey, visibleTransactions]);
  const hasExpandedSection = sections.some((section) => section.data.length > 0);

  const setRangeBoundary = (target: 'from' | 'to', date: Date) => {
    const key = localDateKey(date);
    if (target === 'from') {
      setDateFromFilter(key);
      if (dateToFilter && dateToFilter < key) setDateToFilter(key);
    } else {
      setDateToFilter(key);
      if (dateFromFilter && dateFromFilter > key) setDateFromFilter(key);
    }
  };

  const openDatePicker = (target: 'from' | 'to') => {
    setPickerTarget(target);
    const selectedKey = target === 'from' ? dateFromFilter : dateToFilter;
    const initialDate = dateFromKey(selectedKey) ?? new Date();
    setPickerDate(initialDate);
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: initialDate,
        mode: 'date',
        display: 'calendar',
        onChange: (_event, date) => {
          if (date) setRangeBoundary(target, date);
        },
      });
    } else {
      setDatePickerVisible(true);
    }
  };

  const openTimePicker = (target: 'from' | 'to') => {
    const current = target === 'from' ? timeFromFilter : timeToFilter;
    const parsed = parseTimeKey(current);
    const initialDate = new Date();
    if (parsed) {
      const [h, m] = parsed.split(':').map(Number);
      initialDate.setHours(h, m, 0, 0);
    }
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: initialDate,
        mode: 'time',
        is24Hour: false,
        onChange: (_event, date) => {
          if (date) {
            const key = localTimeKey(date);
            if (target === 'from') setTimeFromFilter(key);
            else setTimeToFilter(key);
          }
        },
      });
    }
  };

  const openEditor = (transaction: HistoryTransaction, mode: 'edit' | 'duplicate') => {
    setActiveAction(null);
    if (transaction.type === 'beginning_balance' && mode === 'edit') {
      const account = accounts.find((item) => item.id === transaction.accountId);
      if (!account) {
        showToast('This account is no longer available.', 'error');
        return;
      }
      setEditingBalanceAccount(account);
      return;
    }
    setEditor({ transaction: toAccountTransaction(transaction), mode });
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const transaction = pendingDelete;
    try {
      if (transaction.type === 'beginning_balance') {
        await clearAccountOpeningBalance(db, transaction.accountId);
      } else {
        await deleteTransaction(db, transaction.id);
      }
      showToast(transaction.type === 'beginning_balance' ? 'Balance adjustment deleted.' : 'Transaction deleted.');
      setPendingDelete(null);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not delete transaction.', 'error');
    }
  };

  const toggleDate = (dateKey: string) => {
    setCollapsedDates((current) => {
      const next = new Set(current);
      if (next.has(dateKey)) next.delete(dateKey);
      else next.add(dateKey);
      return next;
    });
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.safeArea, { backgroundColor: tokens.bgApp }]}>
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        renderSectionHeader={({ section }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: !collapsedDates.has(section.dateKey) }}
            onPress={() => toggleDate(section.dateKey)}
            style={[styles.dayHeader, { backgroundColor: tokens.bgApp, borderBottomColor: tokens.border }]}>
            <View style={styles.dayTitleBlock}>
              <SymbolView
                name={{
                  ios: collapsedDates.has(section.dateKey) ? 'chevron.right' : 'chevron.down',
                  android: collapsedDates.has(section.dateKey) ? 'chevron_right' : 'expand_more',
                  web: collapsedDates.has(section.dateKey) ? 'chevron_right' : 'expand_more',
                }}
                tintColor={tokens.textMuted}
                size={15}
              />
              <View>
                <Text style={[styles.dayTitle, { color: tokens.textPrimary }]}>{section.title}</Text>
                <Text style={[styles.dayDate, { color: tokens.textMuted }]}>{section.dateDescription}</Text>
                {section.endOfDayBalanceCents !== undefined ? (
                  <Text style={[styles.dayBalance, { color: tokens.textMuted }]}>
                    Net Worth: {hideBalances ? '••••' : formatMoney(section.endOfDayBalanceCents)}
                  </Text>
                ) : null}
              </View>
            </View>
            <View style={styles.dayTotals}>
              {section.expenseCents > 0 ? (
                <Text style={[styles.totalPill, { color: tokens.statusExpense, backgroundColor: `${tokens.statusExpense}20` }]}>
                  −{hideBalances ? '••••' : formatMoney(section.expenseCents)}
                </Text>
              ) : null}
              {section.incomingCents > 0 ? (
                <Text style={[styles.totalPill, { color: tokens.statusIncome, backgroundColor: `${tokens.statusIncome}20` }]}>
                  +{hideBalances ? '••••' : formatMoney(section.incomingCents)}
                </Text>
              ) : null}
            </View>
          </Pressable>
        )}
        renderItem={({ item }) => (
          <HistoryRow
            transaction={item}
            balanceAfterCents={balanceAfterByTxId.get(item.id)}
            hideBalances={hideBalances}
            onOpenActions={() => setActiveAction(item)}
          />
        )}
        ListHeaderComponent={
          <Animated.View entering={FadeIn.duration(260)} style={styles.pageHeader}>
            <View style={styles.titleRow}>
              <View style={styles.titleCopy}>
                <Text style={[styles.title, { color: tokens.textPrimary }]}>History</Text>
                <Text style={[styles.subtitle, { color: tokens.textMuted }]}>Every money movement, all in one place</Text>
              </View>
              <View style={[styles.countBadge, { backgroundColor: tokens.bgElevated }]}>
                <Text style={[styles.countText, { color: tokens.textMuted }]}>{visibleTransactions.length}</Text>
              </View>
            </View>

            <View style={[styles.searchBox, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
              <SymbolView name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }} tintColor={tokens.textMuted} size={19} />
              <TextInput
                accessibilityLabel="Search transactions"
                onChangeText={setQuery}
                placeholder="Search transactions, accounts..."
                placeholderTextColor={tokens.textMuted}
                returnKeyType="search"
                style={[styles.searchInput, { color: tokens.textPrimary }]}
                value={query}
              />
              {query ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery('')}>
                  <SymbolView name={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' }} tintColor={tokens.textMuted} size={18} />
                </Pressable>
              ) : null}
            </View>

            <View style={styles.filterToolbar}>
              {Platform.OS === 'web' ? (
                <View style={styles.rangeInputs}>
                  <View style={[styles.webDateFilter, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
                    <Text style={[styles.rangeLabel, { color: tokens.textMuted }]}>From</Text>
                    <TextInput
                      accessibilityLabel="Start date"
                      onChangeText={setDateFromFilter}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={tokens.textMuted}
                      style={[styles.webDateInput, { color: tokens.textPrimary }]}
                      value={dateFromFilter}
                    />
                  </View>
                  <View style={[styles.webDateFilter, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
                    <Text style={[styles.rangeLabel, { color: tokens.textMuted }]}>To</Text>
                    <TextInput
                      accessibilityLabel="End date"
                      onChangeText={setDateToFilter}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={tokens.textMuted}
                      style={[styles.webDateInput, { color: tokens.textPrimary }]}
                      value={dateToFilter}
                    />
                  </View>
                </View>
              ) : (
                <View style={styles.rangeInputs}>
                  {(['from', 'to'] as const).map((target) => {
                    const value = target === 'from' ? dateFromFilter : dateToFilter;
                    const date = dateFromKey(value);
                    return (
                      <Pressable
                        key={target}
                        accessibilityRole="button"
                        accessibilityLabel={target === 'from' ? 'Choose start date' : 'Choose end date'}
                        onPress={() => openDatePicker(target)}
                        style={[styles.dateFilter, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
                        <SymbolView name={{ ios: 'calendar', android: 'calendar_month', web: 'calendar_month' }} tintColor={tokens.accentPrimary} size={16} />
                        <Text numberOfLines={1} style={[styles.dateFilterText, { color: date ? tokens.textPrimary : tokens.textMuted }]}>
                          {date
                            ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date)
                            : target === 'from' ? 'From date' : 'To date'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
              {dateFromFilter || dateToFilter ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Clear date range" onPress={() => { setDateFromFilter(''); setDateToFilter(''); }} style={[styles.clearDate, { backgroundColor: tokens.bgElevated }]}>
                  <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} tintColor={tokens.textMuted} size={15} />
                </Pressable>
              ) : null}
            </View>

            <View style={styles.filterToolbar}>
              {Platform.OS === 'web' ? (
                <View style={styles.rangeInputs}>
                  <View style={[styles.webDateFilter, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
                    <Text style={[styles.rangeLabel, { color: tokens.textMuted }]}>From</Text>
                    <TextInput
                      accessibilityLabel="Start time"
                      onChangeText={setTimeFromFilter}
                      placeholder="HH:MM"
                      placeholderTextColor={tokens.textMuted}
                      style={[styles.webDateInput, { color: tokens.textPrimary }]}
                      value={timeFromFilter}
                    />
                  </View>
                  <View style={[styles.webDateFilter, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
                    <Text style={[styles.rangeLabel, { color: tokens.textMuted }]}>To</Text>
                    <TextInput
                      accessibilityLabel="End time"
                      onChangeText={setTimeToFilter}
                      placeholder="HH:MM"
                      placeholderTextColor={tokens.textMuted}
                      style={[styles.webDateInput, { color: tokens.textPrimary }]}
                      value={timeToFilter}
                    />
                  </View>
                </View>
              ) : (
                <View style={styles.rangeInputs}>
                  {(['from', 'to'] as const).map((target) => {
                    const value = target === 'from' ? timeFromFilter : timeToFilter;
                    const valid = parseTimeKey(value);
                    return (
                      <Pressable
                        key={`time-${target}`}
                        accessibilityRole="button"
                        accessibilityLabel={target === 'from' ? 'Choose start time' : 'Choose end time'}
                        onPress={() => openTimePicker(target)}
                        style={[styles.dateFilter, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
                        <SymbolView name={{ ios: 'clock', android: 'schedule', web: 'schedule' }} tintColor={tokens.accentPrimary} size={16} />
                        <Text numberOfLines={1} style={[styles.dateFilterText, { color: valid ? tokens.textPrimary : tokens.textMuted }]}>
                          {valid ? formatTimeKey(valid) : target === 'from' ? 'From time' : 'To time'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
              {timeFromFilter || timeToFilter ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Clear time range" onPress={() => { setTimeFromFilter(''); setTimeToFilter(''); }} style={[styles.clearDate, { backgroundColor: tokens.bgElevated }]}>
                  <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} tintColor={tokens.textMuted} size={15} />
                </Pressable>
              ) : null}
            </View>

            <SectionListFilters value={filter} onChange={setFilter} />

            {datePickerVisible && Platform.OS === 'ios' ? (
              <View style={[styles.datePickerCard, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
                <DateTimePicker
                  mode="date"
                  display="inline"
                  value={pickerDate}
                  themeVariant={resolvedTheme}
                  onChange={(_event, date) => {
                    if (date) setPickerDate(date);
                  }}
                />
                <View style={[styles.pickerActions, { borderTopColor: tokens.border }]}>
                  <Pressable onPress={() => setDatePickerVisible(false)} style={styles.pickerAction}>
                    <Text style={[styles.pickerActionText, { color: tokens.textMuted }]}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setRangeBoundary(pickerTarget, pickerDate);
                      setDatePickerVisible(false);
                    }}
                    style={styles.pickerAction}>
                    <Text style={[styles.pickerActionText, { color: tokens.accentPrimary }]}>Apply {pickerTarget === 'from' ? 'start' : 'end'}</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
            {history.error || accountsState.error ? (
              <Text accessibilityRole="alert" style={[styles.errorText, { color: tokens.statusExpense }]}>
                {history.error?.message ?? accountsState.error?.message}
              </Text>
            ) : null}
          </Animated.View>
        }
        ListEmptyComponent={hasExpandedSection || sections.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
            {history.loading ? (
              <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>Loading history…</Text>
            ) : (
              <>
                <View style={[styles.emptyIcon, { backgroundColor: tokens.bgElevated }]}>
                  <SymbolView name={{ ios: 'clock', android: 'history', web: 'history' }} tintColor={tokens.accentPrimary} size={22} />
                </View>
                <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                  {history.data?.length ? 'No matching transactions' : 'No transactions yet'}
                </Text>
                <Text style={[styles.emptyMessage, { color: tokens.textMuted }]}>
                  {history.data?.length ? 'Try another search or date filter.' : 'Income, expenses, transfers, and balance changes will appear here.'}
                </Text>
              </>
            )}
          </View>
        ) : undefined}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        stickySectionHeadersEnabled={false}
      />

      <Modal visible={activeAction !== null} transparent animationType="fade" onRequestClose={() => setActiveAction(null)}>
        <View style={styles.overlay}>
          <Pressable style={styles.scrim} onPress={() => setActiveAction(null)} />
          <View style={[styles.actionSheet, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
            <View style={[styles.sheetHandle, { backgroundColor: tokens.border }]} />
            <Text style={[styles.actionTitle, { color: tokens.textPrimary }]} numberOfLines={1}>
              {activeAction?.title}
            </Text>
            {activeAction ? (
              <>
                <ActionButton
                  label={activeAction.type === 'beginning_balance' ? 'Edit balance' : 'Edit'}
                  icon={{ ios: 'pencil', android: 'edit', web: 'edit' }}
                  color={tokens.accentPrimary}
                  onPress={() => openEditor(activeAction, 'edit')}
                />
                <ActionButton
                  label="Duplicate"
                  icon={{ ios: 'plus.square.on.square', android: 'content_copy', web: 'content_copy' }}
                  color={tokens.accentPrimary}
                  onPress={() => openEditor(activeAction, 'duplicate')}
                />
                <ActionButton
                  label={activeAction.type === 'beginning_balance' ? 'Delete balance adjustment' : 'Delete'}
                  icon={{ ios: 'trash', android: 'delete', web: 'delete' }}
                  color={tokens.statusExpense}
                  onPress={() => {
                    setPendingDelete(activeAction);
                    setActiveAction(null);
                  }}
                />
              </>
            ) : null}
            <Pressable onPress={() => setActiveAction(null)} style={[styles.cancelButton, { backgroundColor: tokens.bgElevated }]}>
              <Text style={[styles.cancelLabel, { color: tokens.textMuted }]}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={pendingDelete !== null} transparent animationType="fade" onRequestClose={() => setPendingDelete(null)}>
        <View style={styles.overlay}>
          <Pressable style={styles.scrim} onPress={() => setPendingDelete(null)} />
          <View style={[styles.confirmCard, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
            <Text style={[styles.confirmTitle, { color: tokens.textPrimary }]}>Delete this {pendingDelete?.type === 'beginning_balance' ? 'adjustment' : 'transaction'}?</Text>
            <Text style={[styles.confirmMessage, { color: tokens.textMuted }]}>The balance will update immediately. This cannot be undone.</Text>
            <View style={styles.confirmActions}>
              <View style={styles.confirmButton}>
                <AppButton variant="secondary" onPress={() => setPendingDelete(null)}>
                  <Text style={[styles.confirmButtonText, { color: tokens.textPrimary }]}>Cancel</Text>
                </AppButton>
              </View>
              <View style={styles.confirmButton}>
                <AppButton onPress={() => void confirmDelete()} style={{ backgroundColor: tokens.statusExpense, borderColor: tokens.statusExpense }}>
                  <Text style={[styles.confirmButtonText, { color: '#FFFFFF' }]}>Delete</Text>
                </AppButton>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      <QuickTransactionModal
        visible={editor !== null}
        initialTransaction={editor?.transaction}
        mode={editor?.mode ?? 'create'}
        onClose={() => setEditor(null)}
      />
      <AddAccountModal
        key={editingBalanceAccount?.id ?? 'edit-balance-account'}
        visible={editingBalanceAccount !== null}
        account={editingBalanceAccount}
        onClose={() => setEditingBalanceAccount(null)}
      />
    </SafeAreaView>
  );
}

function SectionListFilters({
  value,
  onChange,
}: {
  value: HistoryFilter;
  onChange: (value: HistoryFilter) => void;
}) {
  const { tokens } = useDesignSystem();
  return (
    <View style={styles.filterScroll}>
      {FILTERS.map((item) => {
        const selected = value === item.value;
        return (
          <Pressable
            key={item.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(item.value)}
            style={[
              styles.filterChip,
              {
                backgroundColor: selected ? `${tokens.accentPrimary}22` : tokens.bgCard,
                borderColor: selected ? tokens.accentPrimary : tokens.border,
              },
            ]}>
            <Text style={[styles.filterText, { color: selected ? tokens.accentPrimary : tokens.textMuted }]}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function HistoryRow({
  transaction,
  balanceAfterCents,
  hideBalances,
  onOpenActions,
}: {
  transaction: HistoryTransaction;
  balanceAfterCents?: number;
  hideBalances: boolean;
  onOpenActions: () => void;
}) {
  const { tokens } = useDesignSystem();
  const isAdjustment = transaction.type === 'beginning_balance' || Boolean(transaction.isAdjustment);
  const isIncoming = transaction.type === 'income' ||
    (transaction.type === 'beginning_balance' && transaction.direction === 'in');
  const color = isAdjustment
    ? tokens.textMuted
    : isIncoming
      ? tokens.statusIncome
      : transaction.type === 'expense'
        ? tokens.statusExpense
        : tokens.textPrimary;
  const symbol: SymbolName = isAdjustment
    ? { ios: 'slider.horizontal.3', android: 'tune', web: 'tune' }
    : transaction.type === 'transfer'
      ? { ios: 'arrow.left.arrow.right', android: 'swap_horiz', web: 'swap_horiz' }
      : transaction.type === 'income'
        ? { ios: 'plus', android: 'add', web: 'add' }
        : getCategoryIconSymbol(transaction.categoryIcon ?? 'apps');
  const accountCaption = isAdjustment &&
    transaction.previousBalanceCents !== null &&
    transaction.previousBalanceCents !== undefined &&
    transaction.newBalanceCents !== null &&
    transaction.newBalanceCents !== undefined
    ? `From ${hideBalances ? '••••' : formatMoney(transaction.previousBalanceCents)} → ${hideBalances ? '••••' : formatMoney(transaction.newBalanceCents)} · ${transaction.accountName}`
    : transaction.type === 'transfer' && transaction.transferAccountName
      ? `${transaction.accountName} → ${transaction.transferAccountName}`
      : transaction.accountName;
  const amountLabel = transaction.type === 'income' ||
    (transaction.type === 'beginning_balance' && transaction.direction === 'in')
    ? `+${hideBalances ? '••••••' : formatMoney(transaction.amountCents)}`
    : transaction.type === 'expense' || transaction.type === 'beginning_balance'
      ? `−${hideBalances ? '••••••' : formatMoney(transaction.amountCents)}`
      : hideBalances ? '••••••' : formatMoney(transaction.amountCents);

  return (
    <View style={styles.rowContainer}>
      <Text style={[styles.timeLabel, { color: tokens.textMuted }]}>{formatDateTime(transaction.timestamp)}</Text>
      <View style={styles.timelineRow}>
        <View style={styles.timeline}>
          <View style={[styles.timelineDot, { backgroundColor: isAdjustment ? tokens.border : color }]} />
          <View style={[styles.timelineLine, { backgroundColor: tokens.border }]} />
        </View>
        <View style={[styles.transactionCard, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
          <View style={[styles.transactionIcon, { backgroundColor: isAdjustment ? tokens.bgElevated : `${color}20` }]}>
            <SymbolView name={symbol} tintColor={color} size={21} />
          </View>
          <View style={styles.transactionCopy}>
            <Text numberOfLines={1} style={[styles.transactionTitle, { color: tokens.textPrimary }]}>
              {transaction.title}
            </Text>
            <Text numberOfLines={1} style={[styles.transactionMeta, { color: tokens.textMuted }]}>
              {transaction.categoryName && transaction.type !== 'transfer' && !isAdjustment
                ? `${transaction.categoryName} · ${accountCaption}`
                : accountCaption}
            </Text>
          </View>
          <View style={styles.transactionValues}>
            <Text numberOfLines={1} style={[styles.amountText, { color }]}>{amountLabel}</Text>
            {isAdjustment ? (
              <View style={[styles.adjustmentBadge, { backgroundColor: tokens.bgElevated, borderColor: tokens.border }]}>
                <Text style={[styles.adjustmentBadgeText, { color: tokens.textMuted }]}>
                  {transactionKind(transaction)}
                </Text>
              </View>
            ) : (
              <Text style={[styles.typeText, { color }]}>{transactionKind(transaction)}</Text>
            )}
            {balanceAfterCents !== undefined ? (
              <Text numberOfLines={1} style={[styles.typeText, { color: tokens.textMuted }]}>
                Bal: {hideBalances ? '••••' : formatMoney(balanceAfterCents)}
              </Text>
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`More options for ${transaction.title}`}
            onPress={onOpenActions}
            hitSlop={8}
            style={styles.moreButton}>
            <SymbolView name={{ ios: 'ellipsis', android: 'more_vert', web: 'more_vert' }} tintColor={tokens.textMuted} size={21} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function ActionButton({
  label,
  icon,
  color,
  onPress,
}: {
  label: string;
  icon: SymbolName;
  color: string;
  onPress: () => void;
}) {
  const { tokens } = useDesignSystem();
  return (
    <Pressable onPress={onPress} style={[styles.actionButton, { backgroundColor: tokens.bgElevated }]}>
      <SymbolView name={icon} tintColor={color} size={19} />
      <Text style={[styles.actionButtonText, { color: tokens.textPrimary }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  listContent: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 126, flexGrow: 1 },
  pageHeader: { gap: 14, paddingBottom: 12 },
  titleRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titleCopy: { flex: 1, gap: 3 },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  subtitle: { fontSize: 12, fontWeight: '500' },
  countBadge: { minWidth: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 9 },
  countText: { fontSize: 12, fontWeight: '800' },
  searchBox: { minHeight: 48, borderWidth: 1, borderRadius: 16, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchInput: { flex: 1, minWidth: 0, minHeight: 46, fontSize: 13 },
  filterToolbar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rangeInputs: { flex: 1, minWidth: 0, flexDirection: 'row', gap: 7 },
  dateFilter: { flex: 1, minWidth: 0, minHeight: 40, paddingHorizontal: 9, borderWidth: 1, borderRadius: 13, flexDirection: 'row', alignItems: 'center', gap: 6 },
  webDateFilter: { flex: 1, minWidth: 0, minHeight: 40, paddingHorizontal: 8, borderWidth: 1, borderRadius: 13, flexDirection: 'row', alignItems: 'center', gap: 5 },
  rangeLabel: { fontSize: 10, fontWeight: '700' },
  webDateInput: { flex: 1, minWidth: 0, fontSize: 12, fontWeight: '700' },
  dateFilterText: { fontSize: 12, fontWeight: '700' },
  clearDate: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  filterScroll: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  filterChip: { minHeight: 34, paddingHorizontal: 12, borderWidth: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  filterText: { fontSize: 11, fontWeight: '700' },
  errorText: { fontSize: 12, lineHeight: 18 },
  dayHeader: { minHeight: 68, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  dayTitleBlock: { flexDirection: 'row', alignItems: 'center', gap: 9, flex: 1 },
  dayTitle: { fontSize: 16, fontWeight: '800' },
  dayDate: { marginTop: 2, fontSize: 10, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase' },
  dayBalance: { marginTop: 2, fontSize: 10, fontWeight: '700' },
  dayTotals: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  totalPill: { paddingHorizontal: 8, paddingVertical: 6, borderRadius: 10, fontSize: 10, fontWeight: '800' },
  rowContainer: { paddingTop: 11 },
  timeLabel: { marginLeft: 28, marginBottom: 6, fontSize: 11, fontWeight: '700' },
  timelineRow: { minHeight: 76, flexDirection: 'row', alignItems: 'stretch' },
  timeline: { width: 24, alignItems: 'center', paddingTop: 22 },
  timelineDot: { width: 9, height: 9, borderRadius: 5, zIndex: 1 },
  timelineLine: { position: 'absolute', top: 28, bottom: -12, width: 2, opacity: 0.7 },
  transactionCard: { flex: 1, minWidth: 0, minHeight: 76, paddingHorizontal: 11, paddingVertical: 10, borderWidth: 1, borderRadius: 21, flexDirection: 'row', alignItems: 'center', gap: 10 },
  transactionIcon: { width: 42, height: 42, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  transactionCopy: { flex: 1, minWidth: 0, gap: 5 },
  transactionTitle: { fontSize: 13, fontWeight: '800' },
  transactionMeta: { fontSize: 10, fontWeight: '600' },
  transactionValues: { maxWidth: 112, alignItems: 'flex-end', gap: 5 },
  amountText: { fontSize: 12, fontWeight: '800' },
  typeText: { fontSize: 9, fontWeight: '800' },
  adjustmentBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  adjustmentBadgeText: { fontSize: 9, fontWeight: '700', letterSpacing: 0.2 },
  moreButton: { width: 28, height: 40, alignItems: 'center', justifyContent: 'center' },
  emptyCard: { marginTop: 8, minHeight: 160, padding: 22, borderWidth: 1, borderRadius: 23, alignItems: 'center', justifyContent: 'center', gap: 9 },
  emptyIcon: { width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 15, fontWeight: '800', textAlign: 'center' },
  emptyMessage: { maxWidth: 260, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  datePickerCard: { overflow: 'hidden', borderWidth: 1, borderRadius: 18, paddingHorizontal: 7 },
  pickerActions: { minHeight: 46, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  pickerAction: { minWidth: 78, minHeight: 42, alignItems: 'center', justifyContent: 'center' },
  pickerActionText: { fontSize: 13, fontWeight: '700' },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.6)' },
  actionSheet: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 26, borderWidth: 1, borderTopLeftRadius: 27, borderTopRightRadius: 27, gap: 10 },
  sheetHandle: { width: 38, height: 4, alignSelf: 'center', borderRadius: 3, marginBottom: 4 },
  actionTitle: { fontSize: 17, fontWeight: '800', marginBottom: 2 },
  actionButton: { minHeight: 49, paddingHorizontal: 14, borderRadius: 15, flexDirection: 'row', alignItems: 'center', gap: 12 },
  actionButtonText: { fontSize: 14, fontWeight: '700' },
  cancelButton: { minHeight: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  cancelLabel: { fontSize: 13, fontWeight: '800' },
  confirmCard: { marginHorizontal: 22, marginBottom: 'auto', marginTop: 'auto', padding: 20, borderWidth: 1, borderRadius: 23, gap: 10 },
  confirmTitle: { fontSize: 18, fontWeight: '800', textAlign: 'center' },
  confirmMessage: { fontSize: 12, lineHeight: 18, textAlign: 'center' },
  confirmActions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  confirmButton: { flex: 1, minWidth: 0 },
  confirmButtonText: { fontSize: 13, fontWeight: '800', textAlign: 'center' },
});
