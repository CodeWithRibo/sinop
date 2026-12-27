import { SymbolView } from 'expo-symbols';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSQLiteContext } from 'expo-sqlite';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutRectangle,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  FadeInDown,
  Layout,
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccountOptionsModal } from '@/components/account-options-modal';
import { AccountDetailsModal } from '@/components/account-details-modal';
import { AddAccountModal } from '@/components/add-account-modal';
import { AppButton } from '@/components/app-button';
import { QuickTransactionModal } from '@/components/quick-transaction-modal';
import { TransactionDetailsModal } from '@/components/transaction-details-modal';
import { useToast } from '@/components/toast-provider';
import { useDesignSystem } from '@/components/design-system-provider';
import { SegmentedControl } from '@/components/segmented-control';
import { getAccountIconImageUri, getAccountIconSymbol } from '@/constants/account-icons';
import { getCategoryIconSymbol } from '@/constants/category-icons';
import { accountTemplateLogos } from '@/constants/account-template-logos';
import {
  saveWalletAccountOrder,
  setAccountArchived,
  setAccountExcludedFromNetWorth,
  deleteAccount,
  deleteTransaction,
  useAccountsWithBalances,
  useDailyBalanceTrend,
  useNetWorth,
  useRecentIncome,
  type AccountSummary,
  type DailyBalance,
  type RecentTransaction,
  type AccountTransaction,
  type WalletIncomePeriod,
} from '@/db';

const incomePeriodOptions = [
  { label: '7 days', value: 'week' },
  { label: 'This month', value: 'month' },
  { label: 'All time', value: 'all' },
] as const;

const MASKED_BALANCE = '••••••';

export default function WalletScreen() {
  const db = useSQLiteContext();
  const { tokens, hideBalances, setHideBalances } = useDesignSystem();
  const { showToast } = useToast();
  const accounts = useAccountsWithBalances();
  const netWorth = useNetWorth();
  const [incomePeriod, setIncomePeriod] = useState<WalletIncomePeriod>('week');
  const [now, setNow] = useState(() => new Date());
  const balanceTrend = useDailyBalanceTrend(now);
  const recentIncome = useRecentIncome(incomePeriod, now, 5);
  const [addAccountVisible, setAddAccountVisible] = useState(false);
  const [editingAccount, setEditingAccount] = useState<AccountSummary | null>(null);
  const [detailAccount, setDetailAccount] = useState<AccountSummary | null>(null);
  const [selectedIncome, setSelectedIncome] = useState<RecentTransaction | null>(null);
  const [incomeToEdit, setIncomeToEdit] = useState<AccountTransaction | null>(null);
  const [optionsAccount, setOptionsAccount] = useState<AccountSummary | null>(null);
  const [optionsVisible, setOptionsVisible] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [draggingAccountId, setDraggingAccountId] = useState<string | null>(null);
  const [previewOrder, setPreviewOrder] = useState<string[] | null>(null);
  const [dragOrigin, setDragOrigin] = useState<LayoutRectangle | null>(null);
  const [orderSaving, setOrderSaving] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [dropTargetIndex, setDropTargetIndex] = useState<number | null>(null);
  const [slotLayouts, setSlotLayouts] = useState<Record<string, LayoutRectangle>>({});
  const accountLayouts = useRef(new Map<string, LayoutRectangle>());
  const dragOriginLayout = useRef<LayoutRectangle | null>(null);
  const dragSlotsRef = useRef<LayoutRectangle[]>([]);
  const dragStartOrderRef = useRef<string[]>([]);
  const targetSlotIndexRef = useRef<number | null>(null);
  const previewOrderRef = useRef<string[] | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const accountList = useMemo(() => accounts.data ?? [], [accounts.data]);
  const visibleAccounts = accountList.filter((account) => account.isArchived === showArchived);
  const visibleAccountById = new Map(visibleAccounts.map((account) => [account.id, account]));
  const gridAccounts = previewOrder
    ? previewOrder.flatMap((id) => {
        const account = visibleAccountById.get(id);
        return account ? [account] : [];
      })
    : visibleAccounts;
  const incomeList = recentIncome.data ?? [];
  const displayAmount = (cents: number) => (hideBalances ? MASKED_BALANCE : formatMoney(cents));
  const onAccountLayout = (id: string, layout: LayoutRectangle) => {
    const previous = accountLayouts.current.get(id);
    if (!previous || previous.x !== layout.x || previous.y !== layout.y) {
      setSlotLayouts((current) => ({ ...current, [id]: layout }));
    }
    accountLayouts.current.set(id, layout);
  };
  const startAccountDrag = (id: string) => {
    const origin = accountLayouts.current.get(id) ?? null;
    const slots = visibleAccounts
      .map((account) => accountLayouts.current.get(account.id))
      .filter((layout): layout is LayoutRectangle => layout !== undefined);
    if (!origin || slots.length !== visibleAccounts.length) return;
    const ids = visibleAccounts.map((account) => account.id);
    dragOriginLayout.current = origin;
    dragSlotsRef.current = slots;
    dragStartOrderRef.current = ids;
    targetSlotIndexRef.current = ids.indexOf(id);
    previewOrderRef.current = ids;
    setDragOrigin(origin);
    setDropTargetIndex(ids.indexOf(id));
    setPreviewOrder(ids);
    setDraggingAccountId(id);
  };
  const updateAccountDrag = (id: string, translationX: number, translationY: number) => {
    const origin = dragOriginLayout.current;
    const slots = dragSlotsRef.current;
    const startOrder = dragStartOrderRef.current;
    if (!origin || !slots.length || !startOrder.length) return;
    const centerX = origin.x + origin.width / 2 + translationX;
    const centerY = origin.y + origin.height / 2 + translationY;
    const targetSlotIndex = slots.findIndex(
      (layout) =>
        centerX >= layout.x &&
        centerX <= layout.x + layout.width &&
        centerY >= layout.y &&
        centerY <= layout.y + layout.height
    );
    if (targetSlotIndex < 0) return;
    setDropTargetIndex(targetSlotIndex);
    if (targetSlotIndexRef.current === targetSlotIndex) return;
    const fromIndex = startOrder.indexOf(id);
    if (fromIndex < 0) return;
    targetSlotIndexRef.current = targetSlotIndex;
    const nextOrder = [...startOrder];
    nextOrder.splice(fromIndex, 1);
    nextOrder.splice(targetSlotIndex, 0, id);
    previewOrderRef.current = nextOrder;
    setPreviewOrder(nextOrder);
  };
  const dropAccount = async (id: string, translationX: number, translationY: number) => {
    updateAccountDrag(id, translationX, translationY);
    const nextOrder = previewOrderRef.current;
    const originalOrder = dragStartOrderRef.current;
    if (
      !nextOrder ||
      targetSlotIndexRef.current === null ||
      nextOrder.length !== originalOrder.length ||
      nextOrder.every((accountId, index) => accountId === originalOrder[index])
    ) {
      setPreviewOrder(null);
      previewOrderRef.current = null;
      setDragOrigin(null);
      setDropTargetIndex(null);
      dragOriginLayout.current = null;
      dragSlotsRef.current = [];
      dragStartOrderRef.current = [];
      targetSlotIndexRef.current = null;
      setDraggingAccountId(null);
      return;
    }
    const otherAccounts = accountList.filter((account) => account.isArchived !== showArchived);
    setOrderSaving(true);
    setOrderError(null);
    try {
      await saveWalletAccountOrder(db, [
        ...nextOrder,
        ...otherAccounts.map((account) => account.id),
      ]);
      showToast('Account order updated.');
    } catch (error) {
      setOrderError(error instanceof Error ? error.message : String(error));
    } finally {
      setOrderSaving(false);
      setDraggingAccountId(null);
      setPreviewOrder(null);
      previewOrderRef.current = null;
      setDragOrigin(null);
      setDropTargetIndex(null);
      dragOriginLayout.current = null;
      dragSlotsRef.current = [];
      dragStartOrderRef.current = [];
      targetSlotIndexRef.current = null;
    }
  };
  const cancelAccountDrag = () => {
    setDraggingAccountId(null);
    setPreviewOrder(null);
    previewOrderRef.current = null;
    setDragOrigin(null);
    setDropTargetIndex(null);
    dragOriginLayout.current = null;
    dragSlotsRef.current = [];
    dragStartOrderRef.current = [];
    targetSlotIndexRef.current = null;
  };

  const archiveSelectedAccount = async () => {
    if (optionsAccount) {
      await setAccountArchived(db, optionsAccount.id, !optionsAccount.isArchived);
      showToast(optionsAccount.isArchived ? 'Account restored.' : 'Account archived.');
    }
  };
  const toggleSelectedAccountNetWorth = async () => {
    if (optionsAccount) {
      await setAccountExcludedFromNetWorth(
        db,
        optionsAccount.id,
        !optionsAccount.excludeFromNetWorth
      );
      showToast(
        optionsAccount.excludeFromNetWorth
          ? 'Account included in net worth.'
          : 'Account hidden from net worth.'
      );
    }
  };
  const deleteSelectedAccount = async () => {
    if (optionsAccount) {
      await deleteAccount(db, optionsAccount.id);
      showToast('Account deleted.');
    }
  };
  const editSelectedAccount = () => {
    setEditingAccount(optionsAccount);
    setOptionsVisible(false);
    setAddAccountVisible(true);
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: tokens.bgApp }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <View style={styles.page}>
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text style={[styles.title, { color: tokens.textPrimary }]}>Accounts</Text>
              <Text style={[styles.subtitle, { color: tokens.textMuted }]}>
                Manage your wallets and balances
              </Text>
            </View>
            <AppButton
              accessibilityLabel="Add account"
              onPress={() => setAddAccountVisible(true)}
              style={styles.addButton}>
              <SymbolView
                name={{ ios: 'plus', android: 'add', web: 'add' }}
                tintColor={tokens.bgApp}
                size={18}
              />
              <Text style={[styles.addButtonText, { color: tokens.bgApp }]}>Add Account</Text>
            </AppButton>
          </View>

          <Animated.View entering={FadeInDown.duration(300).delay(60)} style={[styles.netWorthCard, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={hideBalances ? 'Show net worth balance' : 'Hide net worth balance'}
              onPress={() => void setHideBalances(!hideBalances)}
              style={styles.netWorthCopy}>
              <Text style={[styles.eyebrow, { color: tokens.textMuted }]}>TOTAL NET WORTH</Text>
              {netWorth.error ? (
                <Text accessibilityRole="alert" style={[styles.errorText, { color: tokens.statusExpense }]}>
                  Could not load net worth: {netWorth.error.message}
                </Text>
              ) : (
                <Text style={[styles.netWorthAmount, { color: tokens.textPrimary }]}>
                  {displayAmount(netWorth.data?.amountCents ?? 0)}
                </Text>
              )}
              <Text style={[styles.netWorthCaption, { color: tokens.textMuted }]}>
                Across {netWorth.data?.accountCount ?? 0} {netWorth.data?.accountCount === 1 ? 'account' : 'accounts'}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={hideBalances ? 'Show balances' : 'Hide balances'}
              onPress={() => void setHideBalances(!hideBalances)}
              hitSlop={8}
              style={[styles.netWorthIcon, { backgroundColor: tokens.bgElevated }]}>
              <SymbolView
                name={{
                  ios: hideBalances ? 'eye.slash.fill' : 'eye.fill',
                  android: hideBalances ? 'visibility_off' : 'visibility',
                  web: hideBalances ? 'visibility_off' : 'visibility',
                }}
                tintColor={tokens.accentPrimary}
                size={22}
              />
            </Pressable>
          </Animated.View>

          <Animated.View entering={FadeInDown.duration(300).delay(120)} style={[styles.balanceCard, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
            <View style={styles.sectionHeading}>
              <View>
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>Daily balances</Text>
                <Text style={[styles.sectionSubtitle, { color: tokens.textMuted }]}>End-of-day · last 7 days</Text>
              </View>
              <Text style={[styles.latestBalance, { color: tokens.accentPrimary }]}>
                {displayAmount(balanceTrend.data?.at(-1)?.balanceCents ?? netWorth.data?.amountCents ?? 0)}
              </Text>
            </View>
            {balanceTrend.error ? (
              <Text accessibilityRole="alert" style={[styles.errorText, { color: tokens.statusExpense }]}>
                Could not load daily balances: {balanceTrend.error.message}
              </Text>
            ) : (
              <DailyBalanceChart
                data={balanceTrend.data ?? []}
                hideBalances={hideBalances}
                tokens={tokens}
                displayAmount={displayAmount}
              />
            )}
          </Animated.View>

          <View style={styles.accountHeading}>
            <View style={styles.accountHeadingCopy}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>Your accounts</Text>
              <Text style={[styles.sectionSubtitle, { color: tokens.textMuted }]}>
                {draggingAccountId
                  ? 'Release over another card to place it'
                  : orderSaving
                    ? 'Saving card order…'
                    : 'Drag to organize your accounts'}
              </Text>
            </View>
          </View>
          <SegmentedControl
            options={[
              { label: 'Active', value: 'active' },
              { label: 'Archived', value: 'archived' },
            ]}
            value={showArchived ? 'archived' : 'active'}
            onValueChange={(value) => setShowArchived(value === 'archived')}
          />

          {accounts.error ? (
            <Text accessibilityRole="alert" style={[styles.errorText, { color: tokens.statusExpense }]}>
              Could not load accounts: {accounts.error.message}
            </Text>
          ) : visibleAccounts.length ? (
            <View style={styles.accountGrid}>
              {gridAccounts.map((account, index) => {
                const dragging = draggingAccountId === account.id;
                const currentLayout = slotLayouts[account.id];
                const floatingOffset =
                  dragging && dragOrigin && currentLayout
                    ? {
                        left: dragOrigin.x - currentLayout.x,
                        top: dragOrigin.y - currentLayout.y,
                        width: dragOrigin.width,
                        height: dragOrigin.height,
                      }
                    : undefined;
                return (
                  <View
                    key={account.id}
                    onLayout={(event) => onAccountLayout(account.id, event.nativeEvent.layout)}
                    style={styles.accountSlot}>
                    {dragging ? (
                      <View
                        pointerEvents="none"
                        style={[
                          styles.dragPlaceholder,
                          {
                            backgroundColor: tokens.bgElevated,
                            borderColor:
                              dropTargetIndex === index ? tokens.accentPrimary : tokens.border,
                          },
                        ]}>
                        {dropTargetIndex === index ? (
                          <Text style={[styles.dropTargetText, { color: tokens.accentPrimary }]}>
                            DROP HERE
                          </Text>
                        ) : null}
                      </View>
                    ) : null}
                    <AccountCard
                      account={account}
                      dragging={dragging}
                      dropTarget={dropTargetIndex === index && !dragging}
                      floatingOffset={floatingOffset}
                      orderSaving={orderSaving}
                      hideBalances={hideBalances}
                      onDragStart={() => startAccountDrag(account.id)}
                      onDragHover={updateAccountDrag}
                      onDrop={(translationX, translationY) =>
                        void dropAccount(account.id, translationX, translationY)
                      }
                      onCancelDrag={cancelAccountDrag}
                      onPress={() => setDetailAccount(account)}
                      onMore={() => {
                        setOptionsAccount(account);
                        setOptionsVisible(true);
                      }}
                    />
                  </View>
                );
              })}
            </View>
          ) : accounts.loading ? (
            <Text style={[styles.emptyCopy, { color: tokens.textMuted }]}>Loading accounts…</Text>
          ) : (
            <View style={[styles.emptyCard, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
              <View style={[styles.emptyIcon, { backgroundColor: tokens.bgElevated }]}>
                <SymbolView
                  name={{ ios: 'wallet.bifold', android: 'account_balance_wallet', web: 'account_balance_wallet' }}
                  tintColor={tokens.accentPrimary}
                  size={22}
                />
              </View>
              <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>No accounts yet</Text>
              <Text style={[styles.emptyCopy, { color: tokens.textMuted }]}>
                Add a wallet or bank account to start tracking your balances.
              </Text>
              <AppButton onPress={() => setAddAccountVisible(true)} style={styles.emptyButton}>
                Add your first account
              </AppButton>
            </View>
          )}
          {orderError ? (
            <Text accessibilityRole="alert" style={[styles.errorText, { color: tokens.statusExpense }]}>
              Could not save card order: {orderError}
            </Text>
          ) : null}

          <View style={styles.incomeHeading}>
            <View>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>Recent income</Text>
              <Text style={[styles.sectionSubtitle, { color: tokens.textMuted }]}>
                Deposits to your accounts
              </Text>
            </View>
          </View>
          <SegmentedControl
            options={incomePeriodOptions}
            value={incomePeriod}
            onValueChange={setIncomePeriod}
          />
          {recentIncome.error ? (
            <Text accessibilityRole="alert" style={[styles.errorText, { color: tokens.statusExpense }]}>
              Could not load income: {recentIncome.error.message}
            </Text>
          ) : incomeList.length ? (
            <View style={[styles.incomeList, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
              {incomeList.map((transaction, index) => (
                <IncomeRow
                  key={transaction.id}
                  transaction={transaction}
                  hideBalances={hideBalances}
                  isLast={index === incomeList.length - 1}
                  onPress={() => setSelectedIncome(transaction)}
                />
              ))}
            </View>
          ) : (
            <View style={[styles.incomeEmpty, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
              <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                {recentIncome.loading ? 'Loading income…' : 'No income in this time frame'}
              </Text>
              {!recentIncome.loading ? (
                <Text style={[styles.emptyCopy, { color: tokens.textMuted }]}>
                  Income transactions you record will appear here.
                </Text>
              ) : null}
            </View>
          )}

          <Text style={[styles.footerNote, { color: tokens.textMuted }]}>Your data stays on this device.</Text>
        </View>
      </ScrollView>
      <AccountOptionsModal
        visible={optionsVisible}
        account={optionsAccount}
        onClose={() => {
          setOptionsVisible(false);
          setOptionsAccount(null);
        }}
        onEdit={editSelectedAccount}
        onArchive={archiveSelectedAccount}
        onToggleNetWorth={toggleSelectedAccountNetWorth}
        onDelete={deleteSelectedAccount}
      />
      <AccountDetailsModal
        visible={detailAccount !== null}
        account={detailAccount}
        onClose={() => setDetailAccount(null)}
        onEdit={() => {
          if (!detailAccount) return;
          setEditingAccount(detailAccount);
          setDetailAccount(null);
          setAddAccountVisible(true);
        }}
        onArchive={async () => {
          if (!detailAccount) return;
          await setAccountArchived(db, detailAccount.id, !detailAccount.isArchived);
          setDetailAccount(null);
        }}
        onDelete={async () => {
          if (!detailAccount) return;
          await deleteAccount(db, detailAccount.id);
        }}
      />
      <TransactionDetailsModal
        transaction={selectedIncome}
        visible={selectedIncome !== null}
        onClose={() => setSelectedIncome(null)}
        onEdit={() => {
          if (!selectedIncome) return;
          setIncomeToEdit({
            id: selectedIncome.id,
            title: selectedIncome.title,
            type: selectedIncome.type,
            amountCents: selectedIncome.amountCents,
            timestamp: selectedIncome.timestamp,
            direction: 'in',
            accountId: selectedIncome.accountId,
            transferAccountId: selectedIncome.transferAccountId,
            categoryId: selectedIncome.categoryId,
            categoryName: selectedIncome.categoryName,
            categoryColor: selectedIncome.categoryColor,
            categoryIcon: selectedIncome.categoryIcon,
            transferAccountName: selectedIncome.transferAccountName,
            imageUri: selectedIncome.imageUri,
          });
          setSelectedIncome(null);
        }}
        onDelete={() =>
          selectedIncome
            ? deleteTransaction(db, selectedIncome.id)
            : Promise.resolve()
        }
      />
      <QuickTransactionModal
        visible={incomeToEdit !== null}
        initialTransaction={incomeToEdit}
        mode="edit"
        onClose={() => setIncomeToEdit(null)}
      />
      {addAccountVisible ? (
        <AddAccountModal
          key={editingAccount?.id ?? 'new-account'}
          visible
          account={editingAccount}
          onClose={() => {
            setAddAccountVisible(false);
            setEditingAccount(null);
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

function AccountCard({
  account,
  dragging,
  dropTarget,
  floatingOffset,
  orderSaving,
  hideBalances,
  onDragStart,
  onDragHover,
  onDrop,
  onCancelDrag,
  onPress,
  onMore,
}: {
  account: AccountSummary;
  dragging: boolean;
  dropTarget: boolean;
  floatingOffset?: { left: number; top: number; width: number; height: number };
  orderSaving: boolean;
  hideBalances: boolean;
  onDragStart: () => void;
  onDragHover: (id: string, translationX: number, translationY: number) => void;
  onDrop: (translationX: number, translationY: number) => void;
  onCancelDrag: () => void;
  onPress: () => void;
  onMore: () => void;
}) {
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const raised = useSharedValue(false);
  const scale = useSharedValue(1);
  const rotation = useSharedValue(0);
  const didDrop = useSharedValue(false);
  const templateLogo = account.templateId
    ? accountTemplateLogos[account.templateId]
    : undefined;
  const animatedStyle = useAnimatedStyle(() => ({
    zIndex: raised.value ? 10 : 0,
    elevation: raised.value ? 8 : 0,
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
      { rotate: `${rotation.value}deg` },
    ],
  }));
  // Reanimated shared values are intentionally mutated by these UI-thread gesture worklets.
  /* eslint-disable react-hooks/immutability */
  const dragGesture = Gesture.Pan()
    .enabled(!orderSaving)
    .activateAfterLongPress(250)
    .onStart(() => {
      didDrop.value = false;
      raised.value = true;
      scale.value = withSpring(1.03);
      rotation.value = withRepeat(
        withSequence(
          withTiming(-0.6, { duration: 70 }),
          withTiming(0.6, { duration: 70 })
        ),
        -1,
        true
      );
      runOnJS(onDragStart)();
    })
    .onUpdate((event) => {
      translateX.value = event.translationX;
      translateY.value = event.translationY;
      runOnJS(onDragHover)(account.id, event.translationX, event.translationY);
    })
    .onEnd((event) => {
      didDrop.value = true;
      runOnJS(onDrop)(event.translationX, event.translationY);
    })
    .onFinalize(() => {
      raised.value = false;
      cancelAnimation(rotation);
      rotation.value = withSpring(0);
      scale.value = withSpring(1);
      translateX.value = withSpring(0);
      translateY.value = withSpring(0);
      if (!didDrop.value) runOnJS(onCancelDrag)();
    });
  /* eslint-enable react-hooks/immutability */
  return (
    <GestureDetector gesture={dragGesture}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`View ${account.name} account details`}
        disabled={dragging}
        onPress={onPress}
        style={styles.accountPressable}>
      <Animated.View
        layout={dragging ? undefined : Layout.springify().damping(30).stiffness(180)}
        style={[
          styles.accountCard,
          floatingOffset && {
            position: 'absolute',
            left: floatingOffset.left,
            top: floatingOffset.top,
            width: floatingOffset.width,
            height: floatingOffset.height,
          },
          {
            backgroundColor: account.bgColor,
            opacity: dragging ? 0.98 : 1,
            borderColor: dropTarget ? '#FFFFFF' : 'transparent',
            borderWidth: dropTarget ? 2 : 0,
            shadowColor: '#000000',
            shadowOffset: { width: 0, height: dragging ? 12 : 0 },
            shadowOpacity: dragging ? 0.28 : 0,
            shadowRadius: dragging ? 16 : 0,
          },
          animatedStyle,
        ]}>
        <View pointerEvents="none" style={styles.cardGlowOne} />
        <View pointerEvents="none" style={styles.cardGlowTwo} />
        <View style={styles.accountCardTop}>
          <View style={[styles.accountIcon, { backgroundColor: `${account.textColor}20` }]}>
            {getAccountIconImageUri(account.icon) ? (
              <Image
                source={{ uri: getAccountIconImageUri(account.icon) ?? undefined }}
                style={styles.accountCustomIcon}
              />
            ) : templateLogo ? (
              <Image
                source={templateLogo}
                resizeMode="contain"
                style={styles.accountCustomIcon}
              />
            ) : (
              <SymbolView
                name={getAccountIconSymbol(account.icon)}
                tintColor={account.textColor}
                size={17}
              />
            )}
          </View>
          <View style={styles.accountNameWrap}>
            <Text numberOfLines={1} style={[styles.accountName, { color: account.textColor }]}>
              {account.name}
            </Text>
            <Text numberOfLines={1} style={[styles.accountType, { color: account.textColor }]}>
              {account.type} · {account.currency}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`More options for ${account.name}`}
            hitSlop={8}
            onPress={onMore}
            style={({ pressed }) => [
              styles.moreButton,
              { backgroundColor: `${account.textColor}18`, opacity: pressed ? 0.65 : 1 },
            ]}>
            <SymbolView
              name={{ ios: 'ellipsis', android: 'more_horiz', web: 'more_horiz' }}
              tintColor={account.textColor}
              size={17}
            />
          </Pressable>
        </View>
        <View style={styles.accountBalanceBlock}>
          <Text style={[styles.accountBalanceLabel, { color: account.textColor }]}>BALANCE</Text>
          <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.accountBalance, { color: account.textColor }]}>
            {hideBalances ? MASKED_BALANCE : formatMoney(account.balanceCents)}
          </Text>
        </View>
        {account.isArchived || account.excludeFromNetWorth ? (
          <View style={styles.accountBadges}>
            {account.isArchived ? <Text style={[styles.accountBadge, { color: account.textColor }]}>ARCHIVED</Text> : null}
            {account.excludeFromNetWorth ? <Text style={[styles.accountBadge, { color: account.textColor }]}>HIDDEN FROM TOTAL</Text> : null}
          </View>
        ) : null}
        {dropTarget ? (
          <View pointerEvents="none" style={styles.dropTargetLabel}>
            <Text style={styles.dropTargetText}>DROP HERE</Text>
          </View>
        ) : null}
        <View pointerEvents="none" style={[styles.cardOutline, { borderColor: `${account.textColor}25` }]} />
      </Animated.View>
      </Pressable>
    </GestureDetector>
  );
}

function DailyBalanceChart({
  data,
  hideBalances,
  tokens,
  displayAmount,
}: {
  data: DailyBalance[];
  hideBalances: boolean;
  tokens: ReturnType<typeof useDesignSystem>['tokens'];
  displayAmount: (cents: number) => string;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  if (!data.length) {
    return <Text style={[styles.emptyCopy, { color: tokens.textMuted }]}>No daily balance history yet.</Text>;
  }
  const amounts = data.map((item) => item.balanceCents);
  const min = Math.min(...amounts);
  const max = Math.max(...amounts);
  const range = max - min;
  const activeItem = activeIndex !== null ? data[activeIndex] ?? null : null;
  const todayItem = data.at(-1);
  const yesterdayItem = data.length >= 2 ? data.at(-2) : undefined;
  const todayIncome = todayItem?.incomingCents ?? 0;
  const yesterdayIncome = yesterdayItem?.incomingCents ?? 0;
  const incomeDelta = todayIncome - yesterdayIncome;
  const incomeDeltaColor =
    incomeDelta > 0
      ? tokens.statusIncome
      : incomeDelta < 0
        ? tokens.statusExpense
        : tokens.textMuted;

  return (
    <View
      accessibilityLabel={hideBalances ? 'Daily balances hidden' : 'Daily balance trend for the last seven days'}
      style={styles.balanceChart}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: tokens.bgElevated,
          borderRadius: 12,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: tokens.border,
          paddingHorizontal: 12,
          paddingVertical: 10,
          gap: 8,
        }}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.flowColumnLabel, { color: tokens.textMuted, textAlign: 'left' }]}>
            INCOME TODAY
          </Text>
          <Text style={{ fontSize: 13, fontWeight: '700', color: tokens.statusIncome, marginTop: 2 }}>
            {hideBalances ? MASKED_BALANCE : `+${displayAmount(todayIncome)}`}
          </Text>
        </View>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={[styles.flowColumnLabel, { color: tokens.textMuted, textAlign: 'center' }]}>
            YESTERDAY
          </Text>
          <Text style={{ fontSize: 13, fontWeight: '700', color: tokens.textPrimary, marginTop: 2 }}>
            {hideBalances ? MASKED_BALANCE : displayAmount(yesterdayIncome)}
          </Text>
        </View>
        <View style={{ flex: 1, alignItems: 'flex-end' }}>
          <Text style={[styles.flowColumnLabel, { color: tokens.textMuted, textAlign: 'right' }]}>
            VS YESTERDAY
          </Text>
          <Text style={{ fontSize: 12, fontWeight: '700', color: incomeDeltaColor, marginTop: 2 }}>
            {hideBalances
              ? MASKED_BALANCE
              : `${incomeDelta >= 0 ? '+' : '−'}${displayAmount(Math.abs(incomeDelta))}`}
          </Text>
        </View>
      </View>

      {activeItem ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: tokens.bgApp,
            borderRadius: 10,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: tokens.border,
            paddingHorizontal: 12,
            paddingVertical: 7,
          }}>
          <Text style={{ fontSize: 11, fontWeight: '700', color: tokens.textPrimary }}>
            {activeIndex === data.length - 1 ? 'Today' : fullDayLabel(activeItem.dateKey)}
          </Text>
          <Text style={{ fontSize: 11, fontWeight: '700', color: tokens.statusIncome }}>
            Income: {hideBalances ? MASKED_BALANCE : `+${displayAmount(activeItem.incomingCents)}`}
          </Text>
          <Text style={{ fontSize: 11, fontWeight: '600', color: tokens.textMuted }}>
            Bal: {hideBalances ? MASKED_BALANCE : displayAmount(activeItem.balanceCents)}
          </Text>
        </View>
      ) : null}

      <View style={styles.balanceBars}>
        {data.map((item, index) => {
          const height = hideBalances ? 27 : 14 + (range === 0 ? 0.6 : (item.balanceCents - min) / range) * 36;
          const isToday = index === data.length - 1;
          const isSelected = activeIndex === index;
          return (
            <Pressable
              key={item.dateKey}
              accessibilityRole="button"
              accessibilityLabel={`${isToday ? 'Today' : fullDayLabel(item.dateKey)} income ${displayAmount(item.incomingCents)}`}
              onPress={() => setActiveIndex((current) => (current === index ? null : index))}
              onHoverIn={() => setActiveIndex(index)}
              onHoverOut={() => setActiveIndex(null)}
              style={styles.balanceColumn}>
              <View
                style={[
                  styles.balanceBarTrack,
                  {
                    backgroundColor: tokens.bgElevated,
                    borderWidth: isSelected ? 1 : 0,
                    borderColor: isSelected ? tokens.accentPrimary : 'transparent',
                  },
                ]}>
                <View
                  style={[
                    styles.balanceBar,
                    {
                      height,
                      backgroundColor: hideBalances
                        ? tokens.border
                        : isSelected || isToday
                          ? tokens.accentPrimary
                          : `${tokens.accentPrimary}80`,
                    },
                  ]}
                />
              </View>
              <Text style={[styles.balanceDay, { color: isSelected || isToday ? tokens.textPrimary : tokens.textMuted }]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={[styles.flowBreakdown, { borderTopColor: tokens.border }]}>
        <View style={styles.flowLabels}>
          <Text style={[styles.flowColumnLabel, { color: tokens.textMuted, textAlign: 'left' }]}>DAY</Text>
          <Text style={[styles.flowColumnLabel, { color: tokens.statusIncome }]}>INCOMING</Text>
          <Text style={[styles.flowColumnLabel, { color: tokens.statusExpense }]}>SPENT</Text>
          <Text style={[styles.flowColumnLabel, { color: tokens.textPrimary }]}>BALANCE</Text>
        </View>
        {data.map((item, index) => (
          <View
            key={`flow-${item.dateKey}`}
            style={[
              styles.flowRow,
              index < data.length - 1 && {
                borderBottomColor: tokens.border,
                borderBottomWidth: StyleSheet.hairlineWidth,
              },
            ]}>
            <Text style={[styles.flowDay, { color: index === data.length - 1 ? tokens.textPrimary : tokens.textMuted }]}>
              {index === data.length - 1 ? 'Today' : fullDayLabel(item.dateKey)}
            </Text>
            <Text style={[styles.flowAmount, { color: tokens.statusIncome }]}>
              {hideBalances ? MASKED_BALANCE : displayAmount(item.incomingCents)}
            </Text>
            <Text style={[styles.flowAmount, { color: tokens.statusExpense }]}>
              {hideBalances ? MASKED_BALANCE : displayAmount(item.spentCents)}
            </Text>
            <Text style={[styles.flowAmount, { color: tokens.textPrimary }]}>
              {hideBalances ? MASKED_BALANCE : displayAmount(item.balanceCents)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function IncomeRow({
  transaction,
  hideBalances,
  isLast,
  onPress,
}: {
  transaction: RecentTransaction;
  hideBalances: boolean;
  isLast: boolean;
  onPress: () => void;
}) {
  const { tokens } = useDesignSystem();
  const date = new Date(transaction.timestamp);
  const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date);
  const dateLabel =
    date.toDateString() === new Date().toDateString()
      ? `Today · ${time}`
      : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`View details for ${transaction.title}`}
      onPress={onPress}
      style={[
        styles.incomeRow,
        !isLast && { borderBottomColor: tokens.border, borderBottomWidth: StyleSheet.hairlineWidth },
      ]}>
      <View style={[styles.incomeIcon, { backgroundColor: `${transaction.categoryColor ?? tokens.statusIncome}20` }]}>
        <SymbolView
          name={transaction.categoryIcon
            ? getCategoryIconSymbol(transaction.categoryIcon)
            : { ios: 'arrow.down.left', android: 'south_west', web: 'south_west' }}
          tintColor={transaction.categoryColor ?? tokens.statusIncome}
          size={17}
        />
      </View>
      <View style={styles.incomeCopy}>
        <Text numberOfLines={1} style={[styles.incomeTitle, { color: tokens.textPrimary }]}>
          {transaction.title}
        </Text>
        <Text numberOfLines={1} style={[styles.incomeDetail, { color: tokens.textMuted }]}>
          {transaction.categoryName ?? transaction.accountName} · {dateLabel}
        </Text>
      </View>
      <Text
        adjustsFontSizeToFit
        numberOfLines={1}
        style={[styles.incomeAmount, { color: tokens.statusIncome }]}>
        {hideBalances ? MASKED_BALANCE : `+${formatMoney(transaction.amountCents)}`}
      </Text>
    </Pressable>
  );
}

function formatMoney(cents: number): string {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

function fullDayLabel(dateKey: string): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(
    new Date(year, month - 1, day)
  );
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
    paddingTop: 16,
    paddingBottom: 30,
    gap: 16,
  },
  header: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerCopy: {
    flex: 1,
    gap: 3,
  },
  title: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 12,
  },
  addButton: {
    minHeight: 43,
    paddingHorizontal: 16,
  },
  addButtonText: {
    fontSize: 13,
    fontWeight: '700',
  },
  netWorthCard: {
    minHeight: 142,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 22,
    paddingHorizontal: 20,
    paddingVertical: 18,
  },
  netWorthCopy: {
    flex: 1,
    gap: 6,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  netWorthAmount: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
  },
  netWorthCaption: {
    fontSize: 11,
  },
  netWorthIcon: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
  },
  balanceCard: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 16,
    gap: 15,
  },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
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
  latestBalance: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '700',
  },
  balanceChart: {
    gap: 12,
  },
  balanceBars: {
    minHeight: 88,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 8,
  },
  balanceColumn: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  balanceBarTrack: {
    width: '100%',
    height: 52,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    borderRadius: 7,
  },
  balanceBar: {
    width: '100%',
    minHeight: 8,
    borderRadius: 7,
  },
  balanceDay: {
    fontSize: 10,
    fontWeight: '600',
  },
  flowBreakdown: {
    width: '100%',
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 4,
    paddingTop: 10,
  },
  flowLabels: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 6,
  },
  flowColumnLabel: {
    flex: 1,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.45,
    textAlign: 'right',
  },
  flowRow: {
    minHeight: 30,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
  },
  flowDay: {
    flex: 1,
    fontSize: 10,
    fontWeight: '600',
  },
  flowAmount: {
    flex: 1,
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'right',
  },
  accountHeading: {
    minHeight: 44,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  accountHeadingCopy: {
    flex: 1,
  },
  dragGuide: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  dragGuideIcon: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  dragGuideText: {
    flex: 1,
    fontSize: 10,
    lineHeight: 15,
  },
  doneButton: {
    minHeight: 34,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 999,
  },
  doneText: {
    fontSize: 12,
    fontWeight: '700',
  },
  accountGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  accountSlot: {
    width: '48%',
    minHeight: 146,
    position: 'relative',
  },
  dragPlaceholder: {
    width: '100%',
    minHeight: 146,
    borderRadius: 22,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dropTargetLabel: {
    position: 'absolute',
    bottom: 8,
    right: 10,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 4,
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
  dropTargetText: {
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  accountCard: {
    width: '100%',
    minHeight: 146,
    justifyContent: 'space-between',
    borderRadius: 22,
    padding: 12,
    gap: 12,
    overflow: 'hidden',
  },
  accountPressable: { width: '100%' },
  accountCardTop: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  accountIcon: {
    width: 32,
    height: 32,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  accountCustomIcon: {
    width: 23,
    height: 23,
    borderRadius: 6,
  },
  accountNameWrap: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  accountName: {
    fontSize: 12,
    fontWeight: '700',
  },
  accountType: {
    fontSize: 9,
    opacity: 0.82,
  },
  moreButton: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  accountBalanceBlock: {
    gap: 4,
  },
  accountBalanceLabel: {
    fontSize: 9,
    fontWeight: '600',
    letterSpacing: 0.6,
    opacity: 0.78,
  },
  accountBalance: {
    fontSize: 18,
    fontWeight: '700',
  },
  accountBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  accountBadge: {
    fontSize: 7,
    fontWeight: '700',
    letterSpacing: 0.3,
    opacity: 0.85,
  },
  cardGlowOne: {
    position: 'absolute',
    width: 96,
    height: 96,
    top: -50,
    right: -24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 48,
  },
  cardGlowTwo: {
    position: 'absolute',
    width: 140,
    height: 140,
    bottom: -96,
    right: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 70,
  },
  cardOutline: {
    ...StyleSheet.absoluteFill,
    borderWidth: 1,
    borderRadius: 22,
  },
  emptyCard: {
    minHeight: 210,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 20,
    padding: 20,
  },
  emptyIcon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    marginBottom: 10,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  emptyCopy: {
    maxWidth: 280,
    marginTop: 5,
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
  },
  emptyButton: {
    minHeight: 42,
    marginTop: 14,
  },
  incomeHeading: {
    marginTop: 2,
  },
  incomeList: {
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 13,
  },
  incomeRow: {
    minHeight: 70,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  incomeIcon: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
  },
  incomeCopy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  incomeTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  incomeDetail: {
    fontSize: 10,
  },
  incomeAmount: {
    maxWidth: 115,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'right',
  },
  incomeEmpty: {
    minHeight: 92,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 16,
  },
  footerNote: {
    fontSize: 10,
    textAlign: 'center',
    marginTop: 2,
  },
  errorText: {
    fontSize: 12,
    lineHeight: 17,
  },
});
