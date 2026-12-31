import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { SymbolView } from 'expo-symbols';
import * as ImagePicker from 'expo-image-picker';
import { useState, type ComponentProps } from 'react';
import { useSQLiteContext } from 'expo-sqlite';
import {
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppButton } from '@/components/app-button';
import { useDesignSystem } from '@/components/design-system-provider';
import { NumericCalculatorPad } from '@/components/numeric-calculator-pad';
import { SegmentedControl } from '@/components/segmented-control';
import { useToast } from '@/components/toast-provider';
import { getAccountIconImageUri, getAccountIconSymbol } from '@/constants/account-icons';
import { accountTemplateLogos } from '@/constants/account-template-logos';
import {
  createTransaction,
  updateTransaction,
  useAccountsWithBalances,
  useCategories,
  type AccountSummary,
  type AccountTransaction,
  type TransactionType,
} from '@/db';
import { persistTransactionImage } from '@/utils/transaction-image-storage';

type QuickTransactionMode = TransactionType | 'adjust';

const transactionTypes = [
  { label: 'Expense', value: 'expense' },
  { label: 'Income', value: 'income' },
  { label: 'Transfer', value: 'transfer' },
  { label: 'Adjust', value: 'adjust' },
] as const;

const INCOME_PRESET_NOTES = ['TIP', 'Delivery Fee', 'Commission', 'Bonus'] as const;

function formatAmountInput(value: string): string {
  const sanitized = value.replace(/[^\d.]/g, '');
  const decimalIndex = sanitized.indexOf('.');
  const integerPart = (decimalIndex === -1 ? sanitized : sanitized.slice(0, decimalIndex))
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  if (decimalIndex === -1) return integerPart;
  const fraction = sanitized.slice(decimalIndex + 1).replace(/\./g, '').slice(0, 2);
  return `${integerPart || '0'}.${fraction}`;
}

function formatMoney(cents: number): string {
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 2,
  }).format(cents / 100);
}

function formatLoggedDate(date: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function formatLoggedTime(date: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

type SymbolName = NonNullable<ComponentProps<typeof SymbolView>['name']>;

const categorySymbols: Record<string, SymbolName> = {
  account_balance_wallet: { ios: 'wallet.bifold.fill', android: 'account_balance_wallet', web: 'account_balance_wallet' },
  account_balance: { ios: 'building.columns.fill', android: 'account_balance', web: 'account_balance' },
  bar_chart: { ios: 'chart.bar.fill', android: 'bar_chart', web: 'bar_chart' },
  bolt: { ios: 'bolt.fill', android: 'bolt', web: 'bolt' },
  business: { ios: 'building.2.fill', android: 'business', web: 'business' },
  credit_card: { ios: 'creditcard.fill', android: 'credit_card', web: 'credit_card' },
  directions_bus: { ios: 'bus.fill', android: 'directions_bus', web: 'directions_bus' },
  directions_car: { ios: 'car.fill', android: 'directions_car', web: 'directions_car' },
  fitness_center: { ios: 'dumbbell.fill', android: 'fitness_center', web: 'fitness_center' },
  favorite: { ios: 'heart.fill', android: 'favorite', web: 'favorite' },
  flight: { ios: 'airplane', android: 'flight', web: 'flight' },
  home: { ios: 'house.fill', android: 'home', web: 'home' },
  laptop: { ios: 'laptopcomputer', android: 'laptop', web: 'laptop' },
  more_horiz: { ios: 'ellipsis', android: 'more_horiz', web: 'more_horiz' },
  paid: { ios: 'percent', android: 'paid', web: 'paid' },
  payments: { ios: 'banknote.fill', android: 'payments', web: 'payments' },
  pie_chart: { ios: 'chart.pie.fill', android: 'pie_chart', web: 'pie_chart' },
  receipt_long: { ios: 'receipt', android: 'receipt_long', web: 'receipt_long' },
  redeem: { ios: 'gift.fill', android: 'redeem', web: 'redeem' },
  refresh: { ios: 'arrow.uturn.backward', android: 'refresh', web: 'refresh' },
  restaurant: { ios: 'fork.knife', android: 'restaurant', web: 'restaurant' },
  savings: { ios: 'dollarsign.circle.fill', android: 'savings', web: 'savings' },
  school: { ios: 'graduationcap.fill', android: 'school', web: 'school' },
  shopping_bag: { ios: 'bag.fill', android: 'shopping_bag', web: 'shopping_bag' },
  smartphone: { ios: 'iphone', android: 'smartphone', web: 'smartphone' },
  sports_esports: { ios: 'gamecontroller.fill', android: 'sports_esports', web: 'sports_esports' },
  work: { ios: 'briefcase.fill', android: 'work', web: 'work' },
  apps: { ios: 'circle.grid.2x2.fill', android: 'apps', web: 'apps' },
};

function categoryIconName(icon: string): SymbolName {
  return categorySymbols[icon] ?? categorySymbols.apps;
}

type QuickTransactionModalProps = {
  visible: boolean;
  onClose: () => void;
  initialTransaction?: AccountTransaction | null;
  mode?: 'create' | 'edit' | 'duplicate';
};

export function QuickTransactionModal({
  visible,
  onClose,
  initialTransaction = null,
  mode = 'create',
}: QuickTransactionModalProps) {
  return (
    <QuickTransactionForm
      key={`${visible ? 'open' : 'closed'}-${mode}-${initialTransaction?.id ?? 'new'}`}
      visible={visible}
      onClose={onClose}
      initialTransaction={initialTransaction}
      mode={mode}
    />
  );
}

function QuickTransactionForm({
  visible,
  onClose,
  initialTransaction,
  mode,
}: QuickTransactionModalProps) {
  const db = useSQLiteContext();
  const { tokens, hideBalances } = useDesignSystem();
  const { showToast } = useToast();
  const accounts = useAccountsWithBalances();
  const [type, setType] = useState<QuickTransactionMode>(
    initialTransaction?.isAdjustment
      ? 'adjust'
      : initialTransaction?.type === 'beginning_balance'
        ? 'income'
        : initialTransaction?.type ?? 'expense'
  );
  const categories = useCategories(type === 'income' ? 'income' : 'expense');
  const [note, setNote] = useState(
    initialTransaction
      ? mode === 'duplicate'
        ? `Copy of ${initialTransaction.title}`
        : initialTransaction.title
      : ''
  );
  const [amount, setAmount] = useState(
    initialTransaction ? (initialTransaction.amountCents / 100).toFixed(2) : ''
  );
  const [loggedAt, setLoggedAt] = useState(
    () => new Date(initialTransaction?.timestamp ?? Date.now())
  );
  const [webDate, setWebDate] = useState(
    () => formatLocalDateInput(new Date(initialTransaction?.timestamp ?? Date.now()))
  );
  const [webTime, setWebTime] = useState(
    () => formatLocalTimeInput(new Date(initialTransaction?.timestamp ?? Date.now()))
  );
  const [imageUri, setImageUri] = useState(initialTransaction?.imageUri ?? null);
  const [accountId, setAccountId] = useState<string | null>(
    initialTransaction?.accountId ?? null
  );
  const [transferAccountId, setTransferAccountId] = useState<string | null>(
    initialTransaction?.transferAccountId ?? null
  );
  const [categoryId, setCategoryId] = useState<string | null>(
    initialTransaction?.categoryId ?? null
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pickingImage, setPickingImage] = useState(false);
  const [accountPickerVisible, setAccountPickerVisible] = useState(false);
  const [categoryExpanded, setCategoryExpanded] = useState(false);
  const [datePickerMode, setDatePickerMode] = useState<'date' | 'time' | null>(null);
  const [keypadVisible, setKeypadVisible] = useState(false);
  const insets = useSafeAreaInsets();

  const availableAccounts = (accounts.data ?? []).filter((account) => !account.isArchived);
  const selectedAccountId = availableAccounts.some((account) => account.id === accountId)
    ? accountId
    : (availableAccounts[0]?.id ?? null);
  const selectedAccount = availableAccounts.find((account) => account.id === selectedAccountId);
  const selectedCategoryId = categories.data?.some((category) => category.id === categoryId)
    ? categoryId
    : null;
  const selectedCategory = categories.data?.find((category) => category.id === selectedCategoryId);
  const selectedTransferAccountId = availableAccounts.some(
    (account) => account.id === transferAccountId
  )
    ? transferAccountId
    : null;
  const transactionSegmentTheme = {
    ...tokens,
    textPrimary: '#FFFFFF',
    bgElevated:
      type === 'expense'
        ? tokens.statusExpense
        : type === 'income'
          ? tokens.statusIncome
          : tokens.accentPrimary,
  };
  const amountValue = Number(amount.trim().replace(/,/g, ''));
  const amountCents = Math.round(amountValue * 100);
  const adjustDiffCents =
    type === 'adjust' && selectedAccount ? amountCents - selectedAccount.balanceCents : 0;
  const effectiveBalanceCents = selectedAccount
    ? selectedAccount.balanceCents +
      (mode === 'edit' &&
      initialTransaction &&
      initialTransaction.type === 'expense' &&
      initialTransaction.accountId === selectedAccount.id
        ? initialTransaction.amountCents
        : 0)
    : 0;
  const exceedsBalance =
    type === 'expense' &&
    Boolean(selectedAccount) &&
    Number.isFinite(amountValue) &&
    amountValue > 0 &&
    Number.isSafeInteger(amountCents) &&
    amountCents > effectiveBalanceCents;
  const projectedBalanceCents = effectiveBalanceCents - amountCents;
  const canSave =
    Boolean(selectedAccountId) &&
    (type !== 'transfer' ||
      Boolean(selectedTransferAccountId && selectedTransferAccountId !== selectedAccountId)) &&
    (type === 'adjust'
      ? Number.isFinite(amountValue) &&
        amountValue >= 0 &&
        Number.isSafeInteger(amountCents) &&
        adjustDiffCents !== 0
      : Number.isFinite(amountValue) &&
        amountValue > 0 &&
        Number.isSafeInteger(amountCents)) &&
    !saving;

  const save = async () => {
    if (!selectedAccountId || !canSave) return;
    setSaving(true);
    setError(null);
    try {
      const effectiveType: TransactionType =
        type === 'adjust' ? (adjustDiffCents >= 0 ? 'income' : 'expense') : type;
      const effectiveAmountCents =
        type === 'adjust' ? Math.abs(adjustDiffCents) : amountCents;
      const transactionData = {
        accountId: selectedAccountId,
        transferAccountId: effectiveType === 'transfer' ? selectedTransferAccountId : null,
        categoryId: type === 'adjust' || effectiveType === 'transfer' ? null : selectedCategoryId,
        title:
          note.trim() ||
          (type === 'adjust'
            ? 'Balance Adjustment'
            : selectedCategory?.name ||
              (effectiveType === 'transfer'
                ? 'Transfer'
                : effectiveType === 'income'
                  ? 'Income'
                  : 'Expense')),
        amountCents: effectiveAmountCents,
        type: effectiveType,
        timestamp: loggedAt.getTime(),
        imageUri,
        isAdjustment: type === 'adjust',
        previousBalanceCents:
          type === 'adjust' && selectedAccount ? selectedAccount.balanceCents : null,
        newBalanceCents: type === 'adjust' ? amountCents : null,
      };
      if (mode === 'edit' && initialTransaction && initialTransaction.type !== 'beginning_balance') {
        await updateTransaction(db, initialTransaction.id, transactionData);
        showToast(
          'Transaction updated.',
          effectiveType === 'income' ? 'income' : effectiveType === 'expense' ? 'expense' : 'success'
        );
      } else {
        await createTransaction(db, transactionData);
        showToast(
          mode === 'duplicate'
            ? 'Transaction duplicated.'
            : type === 'adjust'
              ? 'Balance adjusted.'
              : `${effectiveType === 'income' ? 'Income' : effectiveType === 'expense' ? 'Expense' : 'Transfer'} added.`,
          effectiveType === 'income' ? 'income' : effectiveType === 'expense' ? 'expense' : 'success'
        );
      }
      onClose();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : String(saveError));
      showToast('Could not save transaction.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const chooseImage = async () => {
    setPickingImage(true);
    setError(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.85,
      });
      if (result.canceled) return;
      const selectedImage = result.assets[0];
      if (!selectedImage?.uri) throw new Error('The selected photo could not be opened.');
      setImageUri(await persistTransactionImage(selectedImage.uri));
    } catch (pickerError) {
      setError(pickerError instanceof Error ? pickerError.message : String(pickerError));
    } finally {
      setPickingImage(false);
    }
  };

  const openDatePicker = (pickerMode: 'date' | 'time') => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: loggedAt,
        mode: pickerMode,
        is24Hour: false,
        onValueChange: (_event, date) => {
          setLoggedAt(date);
          setWebDate(formatLocalDateInput(date));
          setWebTime(formatLocalTimeInput(date));
        },
      });
      return;
    }
    setDatePickerMode(pickerMode);
  };

  const updateWebDate = (value: string) => {
    setWebDate(value);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return;
    const [, year, month, day] = match;
    const next = new Date(loggedAt);
    next.setFullYear(Number(year), Number(month) - 1, Number(day));
    if (next.getMonth() === Number(month) - 1 && next.getDate() === Number(day)) {
      setLoggedAt(next);
    }
  };

  const updateWebTime = (value: string) => {
    setWebTime(value);
    const match = /^(\d{2}):(\d{2})$/.exec(value);
    if (!match) return;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (hours > 23 || minutes > 59) return;
    const next = new Date(loggedAt);
    next.setHours(hours, minutes, 0, 0);
    setLoggedAt(next);
  };

  return (
    <>
      <Modal
        animationType="slide"
        onRequestClose={onClose}
        transparent
        visible={visible}
        statusBarTranslucent>
        <View style={styles.overlay}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close transaction form"
            onPress={onClose}
            style={styles.backdrop}
          />
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: tokens.bgCard,
                borderColor: tokens.border,
                paddingBottom: Math.max(insets.bottom, 14),
              },
            ]}>
            <View style={[styles.handle, { backgroundColor: tokens.border }]} />
            <View style={styles.headingRow}>
              <View>
                <Text style={[styles.eyebrow, { color: tokens.textMuted }]}>
                  {mode === 'edit'
                    ? 'UPDATE ACTIVITY'
                    : mode === 'duplicate'
                      ? 'DUPLICATE ACTIVITY'
                      : 'QUICK ENTRY'}
                </Text>
                <Text style={[styles.heading, { color: tokens.textPrimary }]}>
                  {mode === 'edit'
                    ? 'Edit transaction'
                    : mode === 'duplicate'
                      ? 'Review duplicate'
                      : 'New transaction'}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close"
                onPress={onClose}
                style={[styles.closeButton, { backgroundColor: tokens.bgElevated }]}>
                <SymbolView
                  name={{ ios: 'xmark', android: 'close', web: 'close' }}
                  tintColor={tokens.textMuted}
                  size={18}
                />
              </Pressable>
            </View>

            <SegmentedControl
              options={transactionTypes}
              value={type}
              theme={transactionSegmentTheme}
              onValueChange={(nextType) => {
                setType(nextType);
                setCategoryId(null);
              }}
            />

            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              style={styles.formScroll}
              contentContainerStyle={styles.formContent}>
              <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>
                {type === 'adjust' ? 'NEW BALANCE' : 'AMOUNT'}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Amount in Philippine pesos"
                onPress={() => setKeypadVisible(true)}
                style={[styles.amountInputWrap, { backgroundColor: tokens.bgCard }]}>
                <View style={styles.currencySelector}>
                  <Text style={[styles.currencyPrefix, { color: tokens.textMuted }]}>₱</Text>
                  <SymbolView
                    name={{ ios: 'chevron.down', android: 'arrow_drop_down', web: 'arrow_drop_down' }}
                    tintColor={tokens.textMuted}
                    size={14}
                  />
                </View>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.amountInput,
                    { color: amount ? tokens.textPrimary : tokens.textMuted },
                  ]}>
                  {amount || '0'}
                </Text>
              </Pressable>

              {exceedsBalance && selectedAccount ? (
                <View
                  accessibilityLiveRegion="polite"
                  style={{
                    flexDirection: 'row',
                    alignItems: 'flex-start',
                    gap: 8,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    borderRadius: 12,
                    borderWidth: 1,
                    backgroundColor: `${tokens.statusWarning}18`,
                    borderColor: `${tokens.statusWarning}45`,
                  }}>
                  <SymbolView
                    name={{ ios: 'exclamationmark.triangle.fill', android: 'warning', web: 'warning' }}
                    tintColor={tokens.statusWarning}
                    size={15}
                  />
                  <Text
                    style={{
                      flex: 1,
                      fontSize: 12,
                      lineHeight: 17,
                      fontWeight: '600',
                      color: tokens.textPrimary,
                    }}>
                    {`This will bring ${selectedAccount.name} to ${
                      hideBalances ? '••••••' : `−${formatMoney(Math.abs(projectedBalanceCents))}`
                    }. You can still save and update your balance later.`}
                  </Text>
                </View>
              ) : null}


              <TextInput
                accessibilityLabel="Transaction note"
                maxLength={140}
                multiline
                onChangeText={setNote}
                onFocus={() => setKeypadVisible(false)}
                placeholder={type === 'adjust' ? 'Reason for adjustment (optional)...' : 'Add a note...'}
                placeholderTextColor={tokens.textMuted}
                style={[
                  styles.noteInput,
                  { backgroundColor: tokens.bgElevated, color: tokens.textPrimary },
                ]}
                value={note}
              />

              {type === 'income' ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {INCOME_PRESET_NOTES.map((preset) => {
                    const active = note.trim().toLowerCase() === preset.toLowerCase();
                    return (
                      <Pressable
                        key={preset}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => setNote(active ? '' : preset)}
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 7,
                          borderRadius: 999,
                          borderWidth: 1,
                          borderColor: active ? tokens.statusIncome : tokens.border,
                          backgroundColor: active ? `${tokens.statusIncome}20` : tokens.bgElevated,
                        }}>
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '700',
                            color: active ? tokens.statusIncome : tokens.textPrimary,
                          }}>
                          {preset}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              {accounts.error ? (
                <Text accessibilityRole="alert" style={[styles.error, { color: tokens.statusExpense }]}>
                  {accounts.error.message}
                </Text>
              ) : null}
              {accounts.loading && !accounts.data ? (
                <Text style={[styles.helperText, { color: tokens.textMuted }]}>Loading accounts...</Text>
              ) : null}
              {!accounts.loading && !availableAccounts.length ? (
                <Text style={[styles.helperText, { color: tokens.textMuted }]}>
                  No accounts yet. Add an account in Wallet before recording a transaction.
                </Text>
              ) : null}

              {type === 'adjust' ? null : type === 'transfer' ? (
                <>
                  <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>TRANSFER TO</Text>
                  <View style={styles.categoryGrid}>
                    {availableAccounts
                      .filter((account) => account.id !== selectedAccountId)
                      .map((account) => {
                        const selected = account.id === selectedTransferAccountId;
                        return (
                          <Pressable
                            key={account.id}
                            accessibilityRole="button"
                            accessibilityState={{ selected }}
                            onPress={() => setTransferAccountId(account.id)}
                            style={[
                              styles.categoryChip,
                              {
                                backgroundColor: tokens.bgCard,
                                borderColor: selected ? tokens.accentPrimary : tokens.border,
                              },
                            ]}>
                            <AccountIcon account={account} />
                            <View>
                              <Text numberOfLines={1} style={[styles.categoryText, { color: tokens.textPrimary }]}>
                                {account.name}
                              </Text>
                              <Text numberOfLines={1} style={[styles.transferAccountBalance, { color: tokens.textMuted }]}>
                                {hideBalances ? '••••••' : formatMoney(account.balanceCents)}
                              </Text>
                            </View>
                          </Pressable>
                        );
                      })}
                  </View>
                </>
              ) : categories.error ? (
                <Text accessibilityRole="alert" style={[styles.error, { color: tokens.statusExpense }]}>
                  {categories.error.message}
                </Text>
              ) : categories.data?.length ? (
                <>
                  <View style={styles.sectionHeading}>
                    <Text style={[styles.fieldLabel, styles.sectionTitle, { color: tokens.textMuted }]}>
                      CATEGORY
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected: categoryExpanded }}
                      onPress={() => setCategoryExpanded((expanded) => !expanded)}
                      style={styles.viewAllButton}>
                      <Text style={[styles.viewAllText, { color: tokens.accentPrimary }]}>
                        {categoryExpanded ? 'Grid view' : 'List view'}
                      </Text>
                      <SymbolView
                        name={{
                          ios: categoryExpanded ? 'square.grid.2x2' : 'list.bullet',
                          android: categoryExpanded ? 'grid_view' : 'view_list',
                          web: categoryExpanded ? 'grid_view' : 'view_list',
                        }}
                        tintColor={tokens.accentPrimary}
                        size={17}
                      />
                    </Pressable>
                  </View>
                  <View style={[styles.categoryGrid, categoryExpanded && styles.categoryColumn]}>
                    {categories.data.map((category) => {
                        const selected = category.id === selectedCategoryId;
                        return (
                          <Pressable
                            key={category.id}
                            accessibilityRole="button"
                            accessibilityState={{ selected }}
                            onPress={() => setCategoryId(selected ? null : category.id)}
                            style={[
                              styles.categoryChip,
                              categoryExpanded && styles.categoryChipColumn,
                              {
                                backgroundColor: tokens.bgCard,
                                borderColor: selected ? category.color : tokens.border,
                              },
                            ]}>
                            <View
                              style={[
                                styles.categoryIconWrap,
                                { backgroundColor: tokens.bgElevated },
                              ]}>
                              <SymbolView
                                name={categoryIconName(category.icon)}
                                tintColor={category.color}
                                size={18}
                              />
                            </View>
                            <Text
                              numberOfLines={1}
                              style={[styles.categoryText, { color: tokens.textPrimary }]}>
                              {category.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                  </View>
                </>
              ) : null}

              <View style={[styles.loggedAtCard, { backgroundColor: tokens.bgElevated }]}>
                <Text style={[styles.fieldLabel, styles.sectionTitle, { color: tokens.textMuted }]}>
                  LOGGED AT
                </Text>
                {Platform.OS === 'web' ? (
                  <View style={styles.loggedAtRow}>
                    <View style={[styles.loggedAtButton, { backgroundColor: tokens.bgCard }]}>
                      <CalendarDateIcon date={loggedAt} color={tokens.accentPrimary} />
                      <TextInput
                        accessibilityLabel="Transaction date, YYYY-MM-DD"
                        onChangeText={updateWebDate}
                        style={[styles.loggedAtText, { color: tokens.textPrimary }]}
                        value={webDate}
                      />
                    </View>
                    <View style={[styles.loggedAtButton, { backgroundColor: tokens.bgCard }]}>
                      <SymbolView
                        name={{ ios: 'clock', android: 'schedule', web: 'schedule' }}
                        tintColor={tokens.textMuted}
                        size={19}
                      />
                      <TextInput
                        accessibilityLabel="Transaction time, 24-hour format"
                        onChangeText={updateWebTime}
                        style={[styles.loggedAtText, { color: tokens.textPrimary }]}
                        value={webTime}
                      />
                    </View>
                  </View>
                ) : (
                  <View style={styles.loggedAtRow}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => openDatePicker('date')}
                      style={[styles.loggedAtButton, { backgroundColor: tokens.bgCard }]}>
                      <CalendarDateIcon date={loggedAt} color={tokens.accentPrimary} />
                      <Text numberOfLines={1} style={[styles.loggedAtText, { color: tokens.textPrimary }]}>
                        {formatLoggedDate(loggedAt)}
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => openDatePicker('time')}
                      style={[styles.loggedAtButton, { backgroundColor: tokens.bgCard }]}>
                      <SymbolView
                        name={{ ios: 'clock', android: 'schedule', web: 'schedule' }}
                        tintColor={tokens.textMuted}
                        size={19}
                      />
                      <Text style={[styles.loggedAtText, { color: tokens.textPrimary }]}>
                        {formatLoggedTime(loggedAt)}
                      </Text>
                    </Pressable>
                  </View>
                )}
                {Platform.OS === 'ios' && datePickerMode ? (
                  <View style={[styles.nativePicker, { borderTopColor: tokens.border }]}>
                    <DateTimePicker
                      accentColor={tokens.accentPrimary}
                      display="spinner"
                      mode={datePickerMode}
                      onValueChange={(_event, date) => {
                        setLoggedAt(date);
                        setWebDate(formatLocalDateInput(date));
                        setWebTime(formatLocalTimeInput(date));
                      }}
                      value={loggedAt}
                    />
                    <Pressable onPress={() => setDatePickerMode(null)} style={styles.pickerDone}>
                      <Text style={[styles.viewAllText, { color: tokens.accentPrimary }]}>Done</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>

              <View style={styles.imageSection}>
                <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>IMAGE</Text>
                <View style={styles.imageRow}>
                  {imageUri ? (
                    <View style={styles.imagePreviewWrap}>
                      <Image source={{ uri: imageUri }} style={styles.imagePreview} />
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Remove attached image"
                        onPress={() => setImageUri(null)}
                        style={[styles.removeImageButton, { backgroundColor: tokens.bgCard }]}>
                        <SymbolView
                          name={{ ios: 'xmark', android: 'close', web: 'close' }}
                          tintColor={tokens.textPrimary}
                          size={14}
                        />
                      </Pressable>
                    </View>
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    disabled={pickingImage}
                    onPress={chooseImage}
                    style={[styles.chooseImageButton, { backgroundColor: tokens.bgElevated }]}>
                    <View style={[styles.photoIcon, { backgroundColor: tokens.bgCard }]}>
                      <SymbolView
                        name={{ ios: 'photo.fill', android: 'image', web: 'image' }}
                        tintColor={tokens.accentPrimary}
                        size={19}
                      />
                    </View>
                    <Text style={[styles.imageButtonText, { color: tokens.textPrimary }]}>
                      {pickingImage
                        ? 'Opening photos...'
                        : imageUri
                          ? 'Change photo'
                          : 'Choose from photos'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            </ScrollView>

            {error ? (
              <Text accessibilityRole="alert" style={[styles.error, { color: tokens.statusExpense }]}>
                {error}
              </Text>
            ) : null}
            {keypadVisible ? (
              <NumericCalculatorPad
                value={amount}
                onChangeValue={(next) => setAmount(formatAmountInput(next))}
                onDone={() => setKeypadVisible(false)}
              />
            ) : null}

            <View style={[styles.footer, { borderTopColor: tokens.border }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  selectedAccount
                    ? `Selected account ${selectedAccount.name}. Change account`
                    : 'Select account'
                }
                disabled={!availableAccounts.length}
                onPress={() => setAccountPickerVisible(true)}
                style={[
                  styles.selectedAccountButton,
                  { backgroundColor: tokens.bgElevated, borderColor: tokens.border },
                ]}>
                {selectedAccount ? <AccountIcon account={selectedAccount} /> : null}
                <View style={styles.selectedAccountCopy}>
                  <Text style={[styles.accountLabel, { color: tokens.textMuted }]}>ACCOUNT</Text>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.selectedAccountName,
                      { color: selectedAccount ? tokens.textPrimary : tokens.textMuted },
                    ]}>
                    {selectedAccount?.name ?? 'Select account'}
                  </Text>
                  {selectedAccount ? (
                    <Text
                      numberOfLines={1}
                      style={[styles.selectedAccountBalance, { color: tokens.textMuted }]}>
                      {hideBalances ? '••••••' : formatMoney(selectedAccount.balanceCents)}
                    </Text>
                  ) : null}
                </View>
                <SymbolView
                  name={{ ios: 'chevron.down', android: 'arrow_drop_down', web: 'arrow_drop_down' }}
                  tintColor={tokens.textMuted}
                  size={18}
                />
              </Pressable>
              <AppButton
                disabled={!canSave}
                onPress={save}
                style={styles.saveButton}
                testID="save-transaction">
                {saving
                  ? 'Saving...'
                  : mode === 'edit'
                    ? 'Save changes'
                    : mode === 'duplicate'
                      ? 'Create duplicate'
                      : type === 'adjust'
                        ? 'Save adjustment'
                        : `Save ${type}`}
              </AppButton>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        animationType="slide"
        onRequestClose={() => setAccountPickerVisible(false)}
        transparent
        visible={accountPickerVisible}>
        <View style={styles.accountPickerOverlay}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close account selector"
            onPress={() => setAccountPickerVisible(false)}
            style={styles.accountPickerBackdrop}
          />
          <View
            style={[
              styles.accountPickerSheet,
              {
                backgroundColor: tokens.bgCard,
                borderColor: tokens.border,
                paddingBottom: Math.max(insets.bottom, 20),
              },
            ]}>
            <View style={[styles.handle, { backgroundColor: tokens.border }]} />
            <View style={styles.pickerHeadingRow}>
              <View style={styles.pickerHeadingCopy}>
                <Text style={[styles.heading, { color: tokens.textPrimary }]}>Select account</Text>
                <Text style={[styles.helperText, { color: tokens.textMuted }]}>
                  Choose where this {type} should be recorded.
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close"
                onPress={() => setAccountPickerVisible(false)}
                style={[styles.closeButton, { backgroundColor: tokens.bgElevated }]}>
                <SymbolView
                  name={{ ios: 'xmark', android: 'close', web: 'close' }}
                  tintColor={tokens.textMuted}
                  size={18}
                />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.accountList} showsVerticalScrollIndicator={false}>
              {availableAccounts.map((account) => {
                const selected = account.id === selectedAccountId;
                return (
                  <Pressable
                    key={account.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      setAccountId(account.id);
                      setAccountPickerVisible(false);
                    }}
                    style={[
                      styles.accountOption,
                      {
                        backgroundColor: selected ? tokens.bgElevated : 'transparent',
                        borderColor: selected ? tokens.accentPrimary : tokens.border,
                      },
                    ]}>
                    <AccountIcon account={account} />
                    <View style={styles.accountOptionCopy}>
                      <Text
                        numberOfLines={1}
                        style={[styles.accountOptionName, { color: tokens.textPrimary }]}>
                        {account.name}
                      </Text>
                      <Text style={[styles.accountOptionBalance, { color: tokens.textMuted }]}>
                        {hideBalances ? '••••••' : formatMoney(account.balanceCents)} · {account.type} · PHP
                      </Text>
                    </View>
                    {selected ? (
                      <SymbolView
                        name={{
                          ios: 'checkmark.circle.fill',
                          android: 'check_circle',
                          web: 'check_circle',
                        }}
                        tintColor={tokens.accentPrimary}
                        size={21}
                      />
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
            <AppButton onPress={() => setAccountPickerVisible(false)} variant="secondary">
              Cancel
            </AppButton>
          </View>
        </View>
      </Modal>
    </>
  );
}

function AccountIcon({ account }: { account: AccountSummary }) {
  const logo = account.templateId ? accountTemplateLogos[account.templateId] : undefined;
  const customImage = getAccountIconImageUri(account.icon);
  return (
    <View style={[styles.accountIconWrap, { backgroundColor: account.bgColor }]}>
      {customImage ? (
        <Image source={{ uri: customImage }} style={styles.accountIconImage} />
      ) : logo ? (
        <Image source={logo} style={styles.accountIconImage} />
      ) : (
        <SymbolView
          name={getAccountIconSymbol(account.icon)}
          tintColor={account.textColor}
          size={21}
        />
      )}
    </View>
  );
}

function formatLocalDateInput(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

function formatLocalTimeInput(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function CalendarDateIcon({ date, color }: { date: Date; color: string }) {
  const { tokens } = useDesignSystem();
  return (
    <View style={[styles.calendarDateIcon, { borderColor: `${color}70` }]}>
      <View style={[styles.calendarDateHeader, { backgroundColor: color }]} />
      <Text style={[styles.calendarDateNumber, { color: tokens.textPrimary }]}>
        {date.getDate()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.56)',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  sheet: {
    maxHeight: '96%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 9,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  headingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.4,
    marginBottom: 4,
  },
  heading: {
    fontSize: 22,
    fontWeight: '700',
  },
  closeButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formScroll: {
    flexGrow: 0,
    marginTop: 15,
  },
  formContent: {
    gap: 12,
    paddingBottom: 16,
  },
  fieldLabel: {
    marginTop: 5,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  amountInputWrap: {
    minHeight: 88,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    paddingHorizontal: 8,
  },
  currencySelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 10,
  },
  currencyPrefix: {
    fontSize: 22,
    fontWeight: '700',
  },
  amountInput: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 44,
    fontWeight: '800',
    textAlign: 'center',
  },
  noteInput: {
    minHeight: 62,
    borderRadius: 17,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    textAlignVertical: 'center',
  },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  sectionTitle: {
    marginTop: 0,
  },
  viewAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  viewAllText: {
    fontSize: 14,
    fontWeight: '700',
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  categoryColumn: {
    flexDirection: 'column',
    flexWrap: 'nowrap',
  },
  categoryChip: {
    minHeight: 47,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 15,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  categoryChipColumn: {
    width: '100%',
  },
  categoryIconWrap: {
    width: 31,
    height: 31,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryText: {
    fontSize: 13,
    fontWeight: '600',
  },
  loggedAtCard: {
    borderRadius: 18,
    padding: 14,
    gap: 12,
    marginTop: 3,
  },
  loggedAtRow: {
    flexDirection: 'row',
    gap: 10,
  },
  loggedAtButton: {
    flex: 1,
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderRadius: 14,
    paddingHorizontal: 11,
  },
  calendarDateIcon: {
    width: 23,
    height: 24,
    borderWidth: 1,
    borderRadius: 6,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarDateHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 6,
  },
  calendarDateNumber: {
    marginTop: 4,
    fontSize: 10,
    fontWeight: '800',
    lineHeight: 12,
  },
  loggedAtText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    paddingVertical: 8,
  },
  nativePicker: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
  },
  pickerDone: {
    alignSelf: 'flex-end',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  imageSection: {
    gap: 10,
    marginTop: 3,
  },
  imageRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  chooseImageButton: {
    flex: 1,
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    paddingHorizontal: 12,
  },
  photoIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  imagePreviewWrap: {
    position: 'relative',
  },
  imagePreview: {
    width: 60,
    height: 60,
    borderRadius: 14,
  },
  removeImageButton: {
    position: 'absolute',
    right: -5,
    top: -5,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
  },
  selectedAccountButton: {
    flex: 1.12,
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 9,
  },
  accountIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  accountIconImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  selectedAccountCopy: {
    flex: 1,
  },
  accountLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  selectedAccountName: {
    fontSize: 14,
    fontWeight: '700',
  },
  selectedAccountBalance: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
  transferAccountBalance: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
  saveButton: {
    flex: 0.88,
    minHeight: 60,
    borderRadius: 16,
  },
  accountPickerOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.56)',
  },
  accountPickerBackdrop: {
    ...StyleSheet.absoluteFill,
  },
  accountPickerSheet: {
    maxHeight: '72%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  pickerHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  pickerHeadingCopy: {
    flex: 1,
  },
  helperText: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
  },
  accountList: {
    gap: 9,
    paddingBottom: 16,
  },
  accountOption: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 17,
    padding: 10,
  },
  accountOptionCopy: {
    flex: 1,
  },
  accountOptionName: {
    fontSize: 15,
    fontWeight: '700',
  },
  accountOptionBalance: {
    fontSize: 12,
    marginTop: 4,
  },
  error: {
    fontSize: 13,
    paddingHorizontal: 4,
    paddingVertical: 8,
  },
});
