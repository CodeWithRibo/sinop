import { SymbolView } from 'expo-symbols';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentProps } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { QuickTransactionModal } from '@/components/quick-transaction-modal';
import { ReceiveQrModal } from '@/components/receive-qr-modal';
import { TransactionDetailsModal } from '@/components/transaction-details-modal';
import { SegmentedControl } from '@/components/segmented-control';
import { useDesignSystem } from '@/components/design-system-provider';
import { useToast } from '@/components/toast-provider';
import { getAccountIconImageUri, getAccountIconSymbol } from '@/constants/account-icons';
import { getCategoryIconSymbol } from '@/constants/category-icons';
import { accountTemplateLogos } from '@/constants/account-template-logos';
import { deleteReceiveQrFile } from '@/utils/receive-qr-storage';
import {
  useAccountTransactions,
  useAccountsWithBalances,
  clearAccountOpeningBalance,
  deleteTransaction,
  type AccountSummary,
  type AccountTransaction,
  type AccountTransactionPeriod,
} from '@/db';
import { useSQLiteContext } from 'expo-sqlite';

const periodOptions = [
  { label: '7 days', value: 'week' },
  { label: 'This month', value: 'month' },
  { label: 'All time', value: 'all' },
] as const;

const MASKED_BALANCE = '••••••';

function formatMoney(cents: number): string {
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 2,
  }).format(cents / 100);
}

function groupByCategory(transactions: AccountTransaction[], type: 'expense' | 'income') {
  const grouped = new Map<string, { name: string; cents: number; color: string | null }>();
  for (const transaction of transactions) {
    if (transaction.type !== type) continue;
    const name = transaction.categoryName ?? 'Other';
    const current = grouped.get(name);
    grouped.set(name, {
      name,
      cents: (current?.cents ?? 0) + transaction.amountCents,
      color: current?.color ?? transaction.categoryColor,
    });
  }
  return [...grouped.values()].sort((first, second) => second.cents - first.cents);
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function dateLabel(timestamp: number, now: Date): string {
  const date = new Date(timestamp);
  if (dayKey(date) === dayKey(now)) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (dayKey(date) === dayKey(yesterday)) return 'Yesterday';
  return new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'short', day: 'numeric' }).format(date);
}

function timeLabel(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(timestamp);
}

export function AccountDetailsModal({
  visible,
  account: initialAccount,
  onClose,
  onEdit,
  onArchive,
  onDelete,
}: {
  visible: boolean;
  account: AccountSummary | null;
  onClose: () => void;
  onEdit: () => void;
  onArchive: () => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const db = useSQLiteContext();
  const { tokens, hideBalances } = useDesignSystem();
  const { showToast } = useToast();
  const liveAccounts = useAccountsWithBalances();
  const account = liveAccounts.data?.find((item) => item.id === initialAccount?.id) ?? initialAccount;
  const [period, setPeriod] = useState<AccountTransactionPeriod>('week');
  const [statisticsVisible, setStatisticsVisible] = useState(false);
  const [qrModalVisible, setQrModalVisible] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [archiveConfirm, setArchiveConfirm] = useState(false);
  const [busyAction, setBusyAction] = useState<'archive' | 'delete' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [transactionAction, setTransactionAction] = useState<AccountTransaction | null>(null);
  const [transactionDetails, setTransactionDetails] = useState<AccountTransaction | null>(null);
  const [transactionToDelete, setTransactionToDelete] = useState<AccountTransaction | null>(null);
  const [transactionEditor, setTransactionEditor] = useState<{
    transaction: AccountTransaction;
    mode: 'edit' | 'duplicate';
  } | null>(null);
  const [collapsedDates, setCollapsedDates] = useState<Record<string, boolean>>({});
  const [statisticsType, setStatisticsType] = useState<'expense' | 'income'>('expense');
  const [selectedBarIndex, setSelectedBarIndex] = useState<number | null>(null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const currentTransactions = useAccountTransactions(account?.id ?? '', period, now);
  const weekTransactions = useAccountTransactions(account?.id ?? '', 'week', now);
  const monthTransactions = useAccountTransactions(account?.id ?? '', 'month', now);
  const transactions = useMemo(() => currentTransactions.data ?? [], [currentTransactions.data]);
  const expenses = transactions
    .filter((transaction) => transaction.type === 'expense')
    .reduce((total, transaction) => total + transaction.amountCents, 0);
  const income = transactions
    .filter((transaction) => transaction.type === 'income')
    .reduce((total, transaction) => total + transaction.amountCents, 0);
  const categories = useMemo(
    () => groupByCategory(transactions, statisticsType),
    [transactions, statisticsType]
  );
  const categoryTotal = categories.reduce((total, category) => total + category.cents, 0);
  const dailyBars = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(now);
      date.setHours(0, 0, 0, 0);
      date.setDate(date.getDate() - (6 - index));
      return {
        key: dayKey(date),
        label: new Intl.DateTimeFormat(undefined, { weekday: 'narrow' }).format(date),
        expense: 0,
        income: 0,
      };
    });
    const byKey = new Map(days.map((day) => [day.key, day]));
    for (const transaction of weekTransactions.data ?? []) {
      const day = byKey.get(dayKey(new Date(transaction.timestamp)));
      if (!day) continue;
      if (transaction.type === 'expense') day.expense += transaction.amountCents;
      if (transaction.type === 'income') day.income += transaction.amountCents;
    }
    return days;
  }, [now, weekTransactions.data]);
  const maxDailyTotal = Math.max(
    1,
    ...dailyBars.map((day) => day.expense + day.income)
  );
  const upcoming = (monthTransactions.data ?? []).filter(
    (transaction) => transaction.timestamp > now.getTime()
  );
  const daysRemaining = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate();
  const expectedIncome = upcoming
    .filter((transaction) => transaction.type === 'income' || (transaction.type === 'transfer' && transaction.direction === 'in'))
    .reduce((sum, transaction) => sum + transaction.amountCents, 0);
  const expectedOut = upcoming
    .filter((transaction) => transaction.type === 'expense' || (transaction.type === 'transfer' && transaction.direction === 'out'))
    .reduce((sum, transaction) => sum + transaction.amountCents, 0);
  const transactionsByDate = useMemo(() => {
    const grouped = new Map<string, AccountTransaction[]>();
    for (const transaction of transactions) {
      const label = dateLabel(transaction.timestamp, now);
      const group = grouped.get(label) ?? [];
      group.push(transaction);
      grouped.set(label, group);
    }
    return [...grouped.entries()];
  }, [now, transactions]);

  if (!account) return null;

  const money = (cents: number) => hideBalances ? MASKED_BALANCE : formatMoney(cents);
  const runAction = async (action: 'archive' | 'delete') => {
    setBusyAction(action);
    setActionError(null);
    try {
      if (action === 'archive') await onArchive();
      else {
        const qrToClean = account.receiveQrUri;
        await onDelete();
        if (qrToClean) await deleteReceiveQrFile(qrToClean);
      }
      showToast(
        action === 'archive'
          ? account.isArchived ? 'Account restored.' : 'Account archived.'
          : 'Account deleted.'
      );
      setDeleteConfirm(false);
      setArchiveConfirm(false);
      if (action === 'delete') onClose();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : String(error));
      showToast(
        action === 'archive' ? 'Could not update account archive status.' : 'Could not delete account.',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };
  const openEdit = () => {
    setStatisticsVisible(false);
    onEdit();
  };
  const confirmTransactionDelete = async () => {
    if (!transactionToDelete || !account) return;
    setBusyAction('delete');
    setActionError(null);
    try {
      if (transactionToDelete.type === 'beginning_balance') {
        await clearAccountOpeningBalance(db, account.id);
      } else {
        await deleteTransaction(db, transactionToDelete.id);
      }
      setTransactionToDelete(null);
      setTransactionAction(null);
      showToast(
        transactionToDelete.type === 'beginning_balance'
          ? 'Starting balance deleted.'
          : 'Transaction deleted.'
      );
    } catch (error) {
      setActionError(error instanceof Error ? error.message : String(error));
      showToast('Could not delete transaction.', 'error');
    } finally {
      setBusyAction(null);
    }
  };
  const startTransactionEdit = (transaction: AccountTransaction) => {
    setTransactionAction(null);
    if (transaction.type === 'beginning_balance') {
      openEdit();
      return;
    }
    setTransactionEditor({ transaction, mode: 'edit' });
  };

  return (
    <Modal animationType="slide" onRequestClose={onClose} visible={visible} statusBarTranslucent>
      <SafeAreaView style={[styles.screen, { backgroundColor: tokens.bgApp }]} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to accounts"
              onPress={onClose}
              style={[styles.headerButton, { backgroundColor: tokens.bgCard }]}>
              <SymbolView name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }} tintColor={tokens.textPrimary} size={19} />
            </Pressable>
            <View style={styles.headerActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Delete ${account.name}`}
                onPress={() => {
                  setDeleteConfirm(true);
                  setActionError(null);
                }}
                style={[styles.headerButton, { backgroundColor: `${tokens.statusExpense}24` }]}>
                <SymbolView name={{ ios: 'trash', android: 'delete', web: 'delete' }} tintColor={tokens.statusExpense} size={18} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={account.isArchived ? 'Restore account' : 'Archive account'}
                disabled={busyAction !== null}
                onPress={() => {
                  setActionError(null);
                  if (account.isArchived) void runAction('archive');
                  else setArchiveConfirm(true);
                }}
                style={[styles.headerButton, { backgroundColor: `${tokens.accentPrimary}20` }]}>
                <SymbolView name={{ ios: 'archivebox', android: 'inventory_2', web: 'inventory_2' }} tintColor={tokens.accentPrimary} size={18} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${account.name} Receive QR`}
                onPress={() => setQrModalVisible(true)}
                style={[styles.headerButton, { backgroundColor: tokens.bgCard }]}>
                <SymbolView
                  name={{ ios: 'qrcode', android: 'qr_code_2', web: 'qr_code_2' }}
                  tintColor={account.receiveQrUri ? tokens.accentPrimary : tokens.textPrimary}
                  size={18}
                />
                {account.receiveQrUri ? (
                  <View
                    style={[
                      styles.qrSavedDot,
                      {
                        backgroundColor: tokens.accentPrimary,
                        borderColor: tokens.bgCard,
                      },
                    ]}
                  />
                ) : null}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Edit ${account.name}`}
                onPress={openEdit}
                style={[styles.headerButton, { backgroundColor: tokens.bgCard }]}>
                <SymbolView name={{ ios: 'pencil', android: 'edit', web: 'edit' }} tintColor={tokens.accentPrimary} size={18} />
              </Pressable>
            </View>
          </View>

          <View style={[styles.accountCard, { backgroundColor: account.bgColor }]}>
            <View pointerEvents="none" style={styles.accountWatermark} />
            <LinearGradient
              pointerEvents="none"
              colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0)']}
              locations={[0, 0.52, 1]}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={styles.accountSheen}
            />
            <View style={styles.accountCardTop}>
              <View style={[styles.accountIcon, { backgroundColor: `${account.textColor}24` }]}>
                {getAccountIconImageUri(account.icon) ? (
                  <Image
                    source={{ uri: getAccountIconImageUri(account.icon) ?? undefined }}
                    style={styles.accountLogo}
                    resizeMode="contain"
                  />
                ) : account.templateId && accountTemplateLogos[account.templateId] ? (
                  <Image
                    source={accountTemplateLogos[account.templateId]}
                    style={styles.accountLogo}
                    resizeMode="contain"
                  />
                ) : (
                  <SymbolView name={getAccountIconSymbol(account.icon)} tintColor={account.textColor} size={21} />
                )}
              </View>
              <Text numberOfLines={1} style={[styles.accountName, { color: account.textColor }]}>{account.name}</Text>
              <Text style={[styles.accountKind, { color: account.textColor }]}>{account.type}</Text>
            </View>
            <View>
              <Text style={[styles.cardLabel, { color: account.textColor }]}>BALANCE</Text>
              <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.cardBalance, { color: account.textColor }]}>
                {money(account.balanceCents)}
              </Text>
            </View>
          </View>

          <View style={[styles.balancePanel, { backgroundColor: tokens.bgCard }]}>
            <View style={styles.balanceMetrics}>
              <View style={styles.metric}>
                <Text style={[styles.eyebrow, { color: tokens.textMuted }]}>NET BALANCE</Text>
                <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.metricValue, { color: tokens.textPrimary }]}>
                  {money(account.balanceCents)}
                </Text>
              </View>
              <View style={styles.metric}>
                <Text style={[styles.eyebrow, { color: tokens.textMuted }]}>SPENDABLE</Text>
                <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.metricValue, { color: tokens.textPrimary }]}>
                  {money(account.balanceCents)}
                </Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => setStatisticsVisible(true)}
              style={({ pressed }) => [styles.statisticsButton, { backgroundColor: tokens.bgApp, opacity: pressed ? 0.75 : 1 }]}>
              <SymbolView name={{ ios: 'chart.bar.fill', android: 'bar_chart', web: 'bar_chart' }} tintColor={tokens.accentPrimary} size={19} />
              <Text style={[styles.actionText, { color: tokens.textPrimary }]}>Statistics</Text>
            </Pressable>
          </View>

          <View style={styles.transactionsHeading}>
            <View>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>Transactions</Text>
              <Text style={[styles.sectionSubtitle, { color: tokens.textMuted }]}>{account.name} activity</Text>
            </View>
          </View>
          <SegmentedControl options={periodOptions} value={period} onValueChange={setPeriod} />
          {currentTransactions.error ? (
            <Text accessibilityRole="alert" style={[styles.emptyCopy, { color: tokens.statusExpense }]}>
              Could not load transactions: {currentTransactions.error.message}
            </Text>
          ) : transactionsByDate.length ? (
            transactionsByDate.map(([label, dayTransactions]) => (
              <View key={label} style={styles.transactionGroup}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: !collapsedDates[label] }}
                  onPress={() => setCollapsedDates((current) => ({
                    ...current,
                    [label]: !current[label],
                  }))}
                  style={styles.dateHeading}>
                  <SymbolView
                    name={collapsedDates[label]
                      ? { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }
                      : { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }}
                    tintColor={tokens.textMuted}
                    size={14}
                  />
                  <Text style={[styles.eyebrow, styles.dateLabel, { color: tokens.textMuted }]}>
                    {label.toUpperCase()}
                  </Text>
                  <View style={styles.dayTotals}>
                    <Text
                      accessibilityLabel={`Expenses ${money(dayTransactions
                        .filter((transaction) => transaction.direction === 'out' && !transaction.isAdjustment && transaction.type !== 'beginning_balance')
                        .reduce((sum, transaction) => sum + transaction.amountCents, 0))}`}
                      style={[styles.dayTotal, { color: tokens.statusExpense }]}>
                      -{money(dayTransactions
                        .filter((transaction) => transaction.direction === 'out' && !transaction.isAdjustment && transaction.type !== 'beginning_balance')
                        .reduce((sum, transaction) => sum + transaction.amountCents, 0))}
                    </Text>
                    <Text
                      accessibilityLabel={`Income ${money(dayTransactions
                        .filter((transaction) => transaction.direction === 'in' && !transaction.isAdjustment && transaction.type !== 'beginning_balance')
                        .reduce((sum, transaction) => sum + transaction.amountCents, 0))}`}
                      style={[styles.dayTotal, { color: tokens.statusIncome }]}>
                      +{money(dayTransactions
                        .filter((transaction) => transaction.direction === 'in' && !transaction.isAdjustment && transaction.type !== 'beginning_balance')
                        .reduce((sum, transaction) => sum + transaction.amountCents, 0))}
                    </Text>
                  </View>
                </Pressable>
                {!collapsedDates[label] ? dayTransactions.map((transaction) => (
                  <SwipeableTransactionRow
                    key={transaction.id}
                    transaction={transaction}
                    account={account}
                    money={money}
                    onPress={() => setTransactionDetails(transaction)}
                    onDelete={() => setTransactionToDelete(transaction)}
                    onMore={() => {
                      setActionError(null);
                      setTransactionAction(transaction);
                    }}
                  />
                )) : null}
              </View>
            ))
          ) : (
            <View style={[styles.emptyCard, { backgroundColor: tokens.bgCard }]}>
              <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                {currentTransactions.loading ? 'Loading activity…' : 'No transactions in this timeframe'}
              </Text>
              {!currentTransactions.loading ? (
                <Text style={[styles.emptyCopy, { color: tokens.textMuted }]}>
                  Transactions recorded for this account will appear here.
                </Text>
              ) : null}
            </View>
          )}
        </ScrollView>

        <ReceiveQrModal
          visible={qrModalVisible}
          account={account}
          onClose={() => setQrModalVisible(false)}
        />
        <TransactionDetailsModal
          transaction={transactionDetails && account ? {
            id: transactionDetails.id,
            title: transactionDetails.title,
            type: transactionDetails.type === 'beginning_balance' ? 'income' : transactionDetails.type,
            amountCents: transactionDetails.amountCents,
            timestamp: transactionDetails.timestamp,
            accountName: transactionDetails.type === 'transfer' && transactionDetails.direction === 'in'
              ? transactionDetails.transferAccountName ?? account.name
              : account.name,
            transferAccountName: transactionDetails.type === 'transfer'
              ? transactionDetails.direction === 'in'
                ? account.name
                : transactionDetails.transferAccountName
              : null,
            categoryName: transactionDetails.categoryName,
            imageUri: transactionDetails.imageUri,
          } : null}
          visible={transactionDetails !== null}
          onClose={() => setTransactionDetails(null)}
          onEdit={() => {
            if (!transactionDetails) return;
            const selected = transactionDetails;
            setTransactionDetails(null);
            startTransactionEdit(selected);
          }}
          onDelete={() => {
            if (!transactionDetails || !account) return Promise.resolve();
            return transactionDetails.type === 'beginning_balance'
              ? clearAccountOpeningBalance(db, account.id)
              : deleteTransaction(db, transactionDetails.id);
          }}
        />

        {transactionAction ? (
          <View style={styles.confirmOverlay}>
            <Pressable
              style={styles.confirmBackdrop}
              onPress={() => setTransactionAction(null)}
            />
            <View style={[styles.transactionActions, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
              <Text style={[styles.actionSheetTitle, { color: tokens.textPrimary }]}>
                {transactionAction.title}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => startTransactionEdit(transactionAction)}
                style={[styles.transactionActionButton, { backgroundColor: tokens.bgElevated }]}>
                <SymbolView name={{ ios: 'pencil', android: 'edit', web: 'edit' }} tintColor={tokens.accentPrimary} size={18} />
                <Text style={[styles.actionText, { color: tokens.textPrimary }]}>
                  {transactionAction.type === 'beginning_balance' ? 'Edit starting balance' : 'Edit'}
                </Text>
              </Pressable>
              {transactionAction.type !== 'beginning_balance' ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setTransactionEditor({ transaction: transactionAction, mode: 'duplicate' });
                    setTransactionAction(null);
                  }}
                  style={[styles.transactionActionButton, { backgroundColor: tokens.bgElevated }]}>
                  <SymbolView name={{ ios: 'plus.square.on.square', android: 'content_copy', web: 'content_copy' }} tintColor={tokens.accentPrimary} size={18} />
                  <Text style={[styles.actionText, { color: tokens.textPrimary }]}>Duplicate</Text>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setTransactionToDelete(transactionAction);
                  setTransactionAction(null);
                }}
                style={[styles.transactionActionButton, { backgroundColor: `${tokens.statusExpense}18` }]}>
                <SymbolView name={{ ios: 'trash', android: 'delete', web: 'delete' }} tintColor={tokens.statusExpense} size={18} />
                <Text style={[styles.actionText, { color: tokens.statusExpense }]}>Delete</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => setTransactionAction(null)}
                style={[styles.cancelButton, { backgroundColor: tokens.bgApp }]}>
                <Text style={[styles.actionText, { color: tokens.textMuted }]}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {transactionToDelete ? (
          <View style={styles.confirmOverlay}>
            <Pressable
              style={styles.confirmBackdrop}
              onPress={() => setTransactionToDelete(null)}
            />
            <View style={[styles.confirmCard, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
              <View style={[styles.confirmIcon, { backgroundColor: `${tokens.statusExpense}20` }]}>
                <SymbolView name={{ ios: 'trash', android: 'delete', web: 'delete' }} tintColor={tokens.statusExpense} size={22} />
              </View>
              <Text style={[styles.sheetTitle, { color: tokens.textPrimary }]}>
                Delete {transactionToDelete.type === 'beginning_balance' ? 'starting balance' : 'transaction'}?
              </Text>
              <Text style={[styles.sectionSubtitle, { color: tokens.textMuted }]}>
                {transactionToDelete.type === 'beginning_balance'
                  ? 'This removes the opening balance from this account. The account balance will update immediately.'
                  : 'This transaction will be permanently removed and the account balance will update immediately.'}
              </Text>
              {actionError ? (
                <Text accessibilityRole="alert" style={[styles.emptyCopy, { color: tokens.statusExpense }]}>
                  {actionError}
                </Text>
              ) : null}
              <Pressable
                accessibilityRole="button"
                disabled={busyAction !== null}
                onPress={() => void confirmTransactionDelete()}
                style={[styles.confirmDeleteButton, { backgroundColor: tokens.statusExpense }]}>
                <Text style={[styles.actionText, { color: tokens.bgApp }]}>
                  {busyAction === 'delete' ? 'Deleting…' : 'Delete'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busyAction !== null}
                onPress={() => setTransactionToDelete(null)}
                style={[styles.cancelButton, { backgroundColor: tokens.bgElevated }]}>
                <Text style={[styles.actionText, { color: tokens.textPrimary }]}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {statisticsVisible ? (
          <View style={styles.statisticsOverlay}>
            <Pressable style={styles.sheetBackdrop} onPress={() => setStatisticsVisible(false)} />
            <View style={[styles.statisticsSheet, { backgroundColor: tokens.bgCard }]}>
              <View style={[styles.handle, { backgroundColor: tokens.border }]} />
              <View style={styles.sheetHeading}>
                <View>
                  <Text style={[styles.sheetTitle, { color: tokens.textPrimary }]}>Statistics</Text>
                  <Text style={[styles.sectionSubtitle, { color: tokens.textMuted }]}>{account.name} activity and balance insights.</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close statistics"
                  onPress={() => setStatisticsVisible(false)}
                  style={[styles.headerButton, { backgroundColor: tokens.bgApp }]}>
                  <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} tintColor={tokens.textMuted} size={18} />
                </Pressable>
              </View>
              <ScrollView contentContainerStyle={styles.statisticsContent} showsVerticalScrollIndicator={false}>
                <View style={[styles.statCard, { backgroundColor: tokens.bgApp }]}>
                  <View style={styles.statCardHeading}>
                    <Text style={[styles.statTitle, { color: tokens.textPrimary }]}>Cashflow distribution</Text>
                    <Text style={[styles.statTotal, { color: tokens.textMuted }]}>
                      {money(statisticsType === 'expense' ? expenses : income)}
                    </Text>
                  </View>
                  <SegmentedControl
                    options={[
                      { label: 'Expense', value: 'expense' },
                      { label: 'Income', value: 'income' },
                    ]}
                    value={statisticsType}
                    onValueChange={setStatisticsType}
                  />
                  <View style={[styles.stackedTrack, { backgroundColor: tokens.bgElevated }]}>
                    {categories.map((category) => (
                      <View
                        key={category.name}
                        style={{
                          width: `${categoryTotal ? (category.cents / categoryTotal) * 100 : 0}%`,
                          backgroundColor: category.color ?? (statisticsType === 'expense' ? tokens.statusExpense : tokens.statusIncome),
                        }}
                      />
                    ))}
                  </View>
                  {categories.length ? categories.slice(0, 6).map((category, index) => (
                    <View key={category.name} style={styles.categoryRow}>
                      <View style={[styles.categoryDot, {
                        backgroundColor: category.color ?? [
                          tokens.statusExpense,
                          tokens.statusIncome,
                          tokens.accentPrimary,
                          tokens.statusWarning,
                        ][index % 4],
                      }]} />
                      <Text numberOfLines={1} style={[styles.categoryName, { color: tokens.textMuted }]}>{category.name}</Text>
                      <Text style={[styles.categoryPercent, { color: tokens.textMuted }]}>
                        {categoryTotal ? `${Math.round(category.cents / categoryTotal * 100)}%` : '0%'}
                      </Text>
                      <Text style={[styles.categoryAmount, { color: tokens.textPrimary }]}>{money(category.cents)}</Text>
                    </View>
                  )) : (
                    <Text style={[styles.emptyCopy, { color: tokens.textMuted }]}>No {statisticsType} activity for this timeframe.</Text>
                  )}
                </View>

                <View style={[styles.statCard, { backgroundColor: tokens.bgApp }]}>
                  <View style={styles.statCardHeading}>
                    <Text style={[styles.statTitle, { color: tokens.textPrimary }]}>Last 7 days</Text>
                    <Text style={[styles.eyebrow, { color: tokens.textMuted }]}>INCOME / EXPENSE</Text>
                  </View>
                  {selectedBarIndex !== null && dailyBars[selectedBarIndex] ? (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        backgroundColor: tokens.bgElevated,
                        borderRadius: 10,
                        borderWidth: StyleSheet.hairlineWidth,
                        borderColor: tokens.border,
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        gap: 8,
                      }}>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: tokens.textPrimary }}>
                        {dailyBars[selectedBarIndex].label}
                      </Text>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: tokens.statusIncome }}>
                        Income: {money(dailyBars[selectedBarIndex].income)}
                      </Text>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: tokens.statusExpense }}>
                        Expense: {money(dailyBars[selectedBarIndex].expense)}
                      </Text>
                    </View>
                  ) : null}
                  <View style={styles.chart}>
                    {dailyBars.map((day, index) => {
                      const isSelected = selectedBarIndex === index;
                      return (
                        <Pressable
                          key={`${day.key}-${index}`}
                          accessibilityRole="button"
                          accessibilityLabel={`${day.label}: Income ${money(day.income)}, Expense ${money(day.expense)}`}
                          onPress={() => setSelectedBarIndex((current) => (current === index ? null : index))}
                          onHoverIn={() => setSelectedBarIndex(index)}
                          onHoverOut={() => setSelectedBarIndex(null)}
                          style={styles.chartColumn}>
                          <View
                            style={[
                              styles.barArea,
                              {
                                backgroundColor: tokens.bgElevated,
                                borderWidth: isSelected ? 1 : 0,
                                borderColor: isSelected ? tokens.accentPrimary : 'transparent',
                              },
                            ]}>
                            <View style={styles.barStack}>
                              <View style={{
                                height: Math.max(day.income ? 4 : 0, day.income / maxDailyTotal * 104),
                                backgroundColor: tokens.statusIncome,
                                borderTopLeftRadius: 6,
                                borderTopRightRadius: 6,
                              }} />
                              <View style={{
                                height: Math.max(day.expense ? 4 : 0, day.expense / maxDailyTotal * 104),
                                backgroundColor: tokens.statusExpense,
                                borderBottomLeftRadius: 6,
                                borderBottomRightRadius: 6,
                              }} />
                            </View>
                          </View>
                        <Text style={[styles.chartLabel, { color: isSelected || index === dailyBars.length - 1 ? tokens.textPrimary : tokens.textMuted }]}>{day.label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <View style={styles.chartLegend}>
                    <Legend color={tokens.statusIncome} label="Income" textColor={tokens.textMuted} />
                    <Legend color={tokens.statusExpense} label="Expense" textColor={tokens.textMuted} />
                  </View>
                </View>

                <View style={[styles.statCard, { backgroundColor: tokens.bgApp }]}>
                  <View style={styles.statCardHeading}>
                    <Text style={[styles.statTitle, { color: tokens.textPrimary }]}>Rest of month</Text>
                    <Text style={[styles.eyebrow, { color: tokens.textMuted }]}>SCHEDULED THIS MONTH</Text>
                  </View>
                  <Text style={[styles.projectionNote, { color: tokens.textMuted }]}>
                    Totals include this account’s future-dated transactions{daysRemaining > 0 ? ` across the remaining ${daysRemaining} ${daysRemaining === 1 ? 'day' : 'days'} of this month` : ' scheduled for later today'}.
                  </Text>
                  <View style={styles.expectedRow}>
                    <View style={[styles.expectedCard, { backgroundColor: tokens.bgElevated }]}>
                      <Text style={[styles.eyebrow, { color: tokens.textMuted }]}>EXPECTED IN</Text>
                      <Text style={[styles.expectedAmount, { color: tokens.statusIncome }]}>+{money(expectedIncome)}</Text>
                    </View>
                    <View style={[styles.expectedCard, { backgroundColor: tokens.bgElevated }]}>
                      <Text style={[styles.eyebrow, { color: tokens.textMuted }]}>EXPECTED OUT</Text>
                      <Text style={[styles.expectedAmount, { color: tokens.statusExpense }]}>-{money(expectedOut)}</Text>
                    </View>
                  </View>
                </View>
              </ScrollView>
            </View>
          </View>
        ) : null}

        {archiveConfirm ? (
          <View style={styles.confirmOverlay}>
            <Pressable style={styles.confirmBackdrop} onPress={() => setArchiveConfirm(false)} />
            <View style={[styles.confirmCard, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
              <View style={[styles.confirmIcon, { backgroundColor: `${tokens.statusWarning}20` }]}>
                <SymbolView name={{ ios: 'archivebox', android: 'inventory_2', web: 'inventory_2' }} tintColor={tokens.statusWarning} size={22} />
              </View>
              <Text style={[styles.sheetTitle, { color: tokens.textPrimary }]}>Archive {account.name}?</Text>
              <Text style={[styles.sectionSubtitle, { color: tokens.textMuted }]}>
                This account will be hidden from your active wallet list. Your balance and transaction history will be kept, and you can restore it later.
              </Text>
              {actionError ? <Text accessibilityRole="alert" style={[styles.emptyCopy, { color: tokens.statusExpense }]}>{actionError}</Text> : null}
              <Pressable
                accessibilityRole="button"
                disabled={busyAction !== null}
                onPress={() => void runAction('archive')}
                style={[styles.confirmDeleteButton, { backgroundColor: tokens.accentPrimary }]}>
                <Text style={[styles.actionText, { color: tokens.bgApp }]}>
                  {busyAction === 'archive' ? 'Archiving…' : 'Archive account'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busyAction !== null}
                onPress={() => setArchiveConfirm(false)}
                style={[styles.cancelButton, { backgroundColor: tokens.bgElevated }]}>
                <Text style={[styles.actionText, { color: tokens.textPrimary }]}>Keep active</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {deleteConfirm ? (
          <View style={styles.confirmOverlay}>
            <Pressable style={styles.confirmBackdrop} onPress={() => setDeleteConfirm(false)} />
            <View style={[styles.confirmCard, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
              <View style={[styles.confirmIcon, { backgroundColor: `${tokens.statusExpense}20` }]}>
                <SymbolView name={{ ios: 'trash', android: 'delete', web: 'delete' }} tintColor={tokens.statusExpense} size={22} />
              </View>
              <Text style={[styles.sheetTitle, { color: tokens.textPrimary }]}>Delete {account.name}?</Text>
              <Text style={[styles.sectionSubtitle, { color: tokens.textMuted }]}>
                This permanently deletes the account and all transactions linked to it, including transfers to or from this account. This cannot be undone.
              </Text>
              {actionError ? <Text accessibilityRole="alert" style={[styles.emptyCopy, { color: tokens.statusExpense }]}>{actionError}</Text> : null}
              <Pressable
                accessibilityRole="button"
                disabled={busyAction !== null}
                onPress={() => void runAction('delete')}
                style={[styles.confirmDeleteButton, { backgroundColor: tokens.statusExpense }]}>
                <Text style={[styles.actionText, { color: tokens.bgApp }]}>
                  {busyAction === 'delete' ? 'Deleting…' : 'Delete account'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busyAction !== null}
                onPress={() => setDeleteConfirm(false)}
                style={[styles.cancelButton, { backgroundColor: tokens.bgElevated }]}>
                <Text style={[styles.actionText, { color: tokens.textPrimary }]}>Keep account</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
        {transactionEditor ? (
          <QuickTransactionModal
            key={`${transactionEditor.transaction.id}-${transactionEditor.mode}`}
            visible
            initialTransaction={transactionEditor.transaction}
            mode={transactionEditor.mode}
            onClose={() => setTransactionEditor(null)}
          />
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

function SwipeableTransactionRow({
  transaction,
  account,
  money,
  onDelete,
  onMore,
  onPress,
}: {
  transaction: AccountTransaction;
  account: AccountSummary;
  money: (cents: number) => string;
  onDelete: () => void;
  onMore: () => void;
  onPress: () => void;
}) {
  const { tokens } = useDesignSystem();
  const isIn = transaction.direction === 'in';
  const translateX = useSharedValue(0);
  const rowAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));
  /* eslint-disable react-hooks/immutability */
  const swipeGesture = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-10, 10])
    .onUpdate((event) => {
      translateX.value = Math.max(-92, Math.min(0, event.translationX));
    })
    .onEnd(() => {
      translateX.value = withSpring(translateX.value < -42 ? -92 : 0, {
        damping: 22,
        stiffness: 220,
      });
    });
  /* eslint-enable react-hooks/immutability */
  const icon: ComponentProps<typeof SymbolView>['name'] = transaction.type === 'beginning_balance'
    ? { ios: 'flag.fill', android: 'flag', web: 'flag' }
    : transaction.type === 'transfer'
      ? { ios: 'arrow.left.arrow.right', android: 'swap_horiz', web: 'swap_horiz' }
      : transaction.categoryIcon
        ? getCategoryIconSymbol(transaction.categoryIcon)
        : isIn
          ? { ios: 'arrow.down.left', android: 'south_west', web: 'south_west' }
          : { ios: 'arrow.up.right', android: 'north_east', web: 'north_east' };
  const typeLabel = transaction.type === 'beginning_balance'
    ? 'Opening balance'
    : transaction.type === 'income'
      ? 'Income'
      : transaction.type === 'expense'
        ? 'Expense'
        : 'Transfer';
  const detail = transaction.type === 'transfer'
    ? `Transfer ${isIn ? 'from' : 'to'} ${transaction.transferAccountName ?? 'another account'}`
    : transaction.type === 'beginning_balance'
      ? `${money(0)} → ${money(transaction.amountCents)}`
      : transaction.categoryName ?? typeLabel;
  const valueColor = transaction.type === 'beginning_balance'
    ? tokens.statusIncome
    : transaction.type === 'transfer'
      ? tokens.accentPrimary
      : isIn ? tokens.statusIncome : tokens.statusExpense;
  const iconColor = transaction.categoryColor ?? valueColor;

  return (
    <View style={styles.swipeContainer}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Delete ${typeLabel.toLowerCase()} ${transaction.title}`}
        onPress={onDelete}
        style={[styles.swipeDelete, { backgroundColor: tokens.statusExpense }]}>
        <SymbolView name={{ ios: 'trash', android: 'delete', web: 'delete' }} tintColor="#FFFFFF" size={20} />
        <Text style={styles.swipeDeleteLabel}>Delete</Text>
      </Pressable>
      <GestureDetector gesture={swipeGesture}>
        <Animated.View style={[styles.transactionCard, { backgroundColor: tokens.bgCard }, rowAnimatedStyle]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`View details for ${transaction.title}`}
            onPress={onPress}
            style={styles.transactionInner}>
            <View style={[styles.transactionIcon, { backgroundColor: `${iconColor}18` }]}>
              <SymbolView name={icon} tintColor={iconColor} size={18} />
            </View>
            <View style={styles.transactionCopy}>
              <Text numberOfLines={1} style={[styles.transactionTitle, { color: tokens.textPrimary }]}>{transaction.title}</Text>
              <Text numberOfLines={1} style={[styles.transactionSubtitle, { color: tokens.textMuted }]}>
                {transaction.type === 'beginning_balance' ? detail : `${timeLabel(transaction.timestamp)} · ${detail}`}
              </Text>
            </View>
            <View style={styles.transactionRight}>
              <View style={styles.transactionAmountRow}>
                <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.transactionAmount, { color: valueColor }]}>
                  {isIn ? '+' : transaction.type === 'transfer' ? '' : '-'}{money(transaction.amountCents)}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Options for ${transaction.title}`}
                  hitSlop={7}
                  onPress={(event) => {
                    event.stopPropagation();
                    onMore();
                  }}
                  style={styles.transactionMoreButton}>
                  <SymbolView name={{ ios: 'ellipsis', android: 'more_vert', web: 'more_vert' }} tintColor={tokens.textMuted} size={18} />
                </Pressable>
              </View>
              <Text style={[styles.transactionTypeLabel, { color: valueColor }]}>{typeLabel}</Text>
              <View style={[styles.accountChip, { backgroundColor: tokens.bgElevated, borderColor: tokens.border }]}>
                <SymbolView name={getAccountIconSymbol(account.icon)} tintColor={tokens.textMuted} size={12} />
                <Text numberOfLines={1} style={[styles.accountChipLabel, { color: tokens.textMuted }]}>{account.name}</Text>
              </View>
            </View>
          </Pressable>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

function Legend({ color, label, textColor }: { color: string; label: string; textColor: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.categoryDot, { backgroundColor: color }]} />
      <Text style={[styles.chartLegendText, { color: textColor }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 36, gap: 18 },
  header: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerActions: { flexDirection: 'row', gap: 10 },
  headerButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 17, position: 'relative' },
  qrSavedDot: { position: 'absolute', top: 9, right: 9, width: 8, height: 8, borderRadius: 4, borderWidth: 1.5 },
  accountCard: { minHeight: 220, justifyContent: 'space-between', borderRadius: 28, padding: 22, overflow: 'hidden', position: 'relative' },
  accountWatermark: { position: 'absolute', width: 220, height: 220, top: -105, left: -85, borderRadius: 110, backgroundColor: 'rgba(255,255,255,0.07)' },
  accountSheen: { ...StyleSheet.absoluteFill },
  accountCardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  accountIcon: { width: 52, height: 52, borderRadius: 17, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  accountLogo: { width: '78%', height: '78%', borderRadius: 9 },
  accountName: { flex: 1, fontSize: 19, fontWeight: '800' },
  accountKind: { fontSize: 14, fontWeight: '700' },
  cardLabel: { fontSize: 12, fontWeight: '700', letterSpacing: 1.2, opacity: 0.8 },
  cardBalance: { marginTop: 6, fontSize: 26, fontWeight: '800' },
  balancePanel: { padding: 22, borderRadius: 26, gap: 20 },
  balanceMetrics: { flexDirection: 'row', gap: 18 },
  metric: { flex: 1, gap: 8 },
  eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  metricValue: { fontSize: 23, fontWeight: '800' },
  statisticsButton: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderRadius: 19 },
  actionText: { fontSize: 15, fontWeight: '800' },
  transactionsHeading: { marginTop: 3 },
  sectionTitle: { fontSize: 21, fontWeight: '800' },
  sectionSubtitle: { marginTop: 4, fontSize: 12 },
  transactionGroup: { gap: 9 },
  dateHeading: { minHeight: 29, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 3 },
  dateLabel: { flex: 1 },
  dayTotals: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dayTotal: { fontSize: 11, fontWeight: '800' },
  swipeContainer: { minHeight: 88, justifyContent: 'center', borderRadius: 21, overflow: 'hidden' },
  swipeDelete: { position: 'absolute', top: 0, right: 0, bottom: 0, width: 92, alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: 19 },
  swipeDeleteLabel: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  transactionCard: { minHeight: 88, width: '100%', flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 21, paddingHorizontal: 12, paddingVertical: 10 },
  transactionInner: { flex: 1, minHeight: 88, flexDirection: 'row', alignItems: 'center', gap: 10 },
  transactionIcon: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
  transactionCopy: { flex: 1, minWidth: 0, gap: 5 },
  transactionTitle: { fontSize: 15, fontWeight: '700' },
  transactionSubtitle: { fontSize: 10 },
  transactionRight: { minWidth: 114, maxWidth: 148, alignItems: 'flex-end', gap: 3 },
  transactionAmountRow: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 3 },
  transactionAmount: { flexShrink: 1, fontSize: 13, fontWeight: '800', textAlign: 'right' },
  transactionMoreButton: { width: 22, height: 24, alignItems: 'center', justifyContent: 'center' },
  transactionTypeLabel: { fontSize: 10, fontWeight: '700' },
  accountChip: { maxWidth: 130, minHeight: 22, flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, paddingHorizontal: 6 },
  accountChipLabel: { flexShrink: 1, fontSize: 9, fontWeight: '700' },
  emptyCard: { minHeight: 120, alignItems: 'center', justifyContent: 'center', borderRadius: 22, padding: 20, gap: 7 },
  emptyTitle: { fontSize: 15, fontWeight: '700', textAlign: 'center' },
  emptyCopy: { fontSize: 12, lineHeight: 18, textAlign: 'center' },
  statisticsOverlay: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end' },
  sheetBackdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.68)' },
  statisticsSheet: { maxHeight: '84%', minHeight: '62%', borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 20 },
  handle: { width: 40, height: 4, alignSelf: 'center', borderRadius: 2, marginBottom: 18 },
  sheetHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 18 },
  sheetTitle: { fontSize: 23, fontWeight: '800' },
  statisticsContent: { gap: 15, paddingBottom: 20 },
  statCard: { borderRadius: 23, padding: 16, gap: 16 },
  statCardHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  statTitle: { fontSize: 15, fontWeight: '800' },
  statTotal: { fontSize: 14, fontWeight: '800' },
  stackedTrack: { height: 13, flexDirection: 'row', borderRadius: 999, overflow: 'hidden' },
  categoryRow: { minHeight: 25, flexDirection: 'row', alignItems: 'center', gap: 7 },
  categoryDot: { width: 9, height: 9, borderRadius: 5 },
  categoryName: { flex: 1, fontSize: 12, fontWeight: '700' },
  categoryPercent: { width: 36, fontSize: 11, fontWeight: '700', textAlign: 'right' },
  categoryAmount: { minWidth: 70, fontSize: 12, fontWeight: '700', textAlign: 'right' },
  chart: { height: 145, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 9 },
  chartColumn: { flex: 1, alignItems: 'center', gap: 8 },
  barArea: { width: '100%', height: 112, justifyContent: 'flex-end', borderRadius: 8, overflow: 'hidden' },
  barStack: { width: '100%', justifyContent: 'flex-end' },
  chartLabel: { fontSize: 11, fontWeight: '700' },
  chartLegend: { flexDirection: 'row', justifyContent: 'center', gap: 20 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chartLegendText: { fontSize: 11, fontWeight: '700' },
  expectedRow: { flexDirection: 'row', gap: 10 },
  expectedCard: { flex: 1, gap: 8, borderRadius: 17, padding: 13 },
  expectedAmount: { fontSize: 16, fontWeight: '800' },
  projectionNote: { fontSize: 11, lineHeight: 16, marginTop: -7 },
  transactionActions: { width: '100%', maxWidth: 400, gap: 9, borderWidth: 1, borderRadius: 25, padding: 18 },
  actionSheetTitle: { fontSize: 16, fontWeight: '800', marginBottom: 4 },
  transactionActionButton: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 11, borderRadius: 15, paddingHorizontal: 14 },
  confirmOverlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', padding: 24 },
  confirmBackdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.72)' },
  confirmCard: { width: '100%', maxWidth: 400, alignItems: 'center', gap: 13, borderWidth: 1, borderRadius: 26, padding: 22 },
  confirmIcon: { width: 54, height: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  confirmDeleteButton: { width: '100%', minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 16, marginTop: 6 },
  cancelButton: { width: '100%', minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 16 },
});
