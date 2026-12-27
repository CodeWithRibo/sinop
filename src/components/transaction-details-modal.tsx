import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';
import { useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useDesignSystem } from '@/components/design-system-provider';
import { useToast } from '@/components/toast-provider';
import { useAccountsWithBalances, type TransactionType } from '@/db';

type SymbolName = NonNullable<ComponentProps<typeof SymbolView>['name']>;

export type TransactionDetailRecord = {
  id: string;
  title: string;
  type: TransactionType;
  amountCents: number;
  timestamp: number;
  accountId?: string;
  accountName: string;
  accountBgColor?: string;
  accountTextColor?: string;
  accountIcon?: string;
  categoryName: string | null;
  transferAccountName: string | null;
  imageUri: string | null;
};

type TransactionDetailsModalProps = {
  transaction: TransactionDetailRecord | null;
  visible: boolean;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => Promise<void>;
};

function formatMoney(cents: number, type: TransactionType): string {
  const amount = new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 2,
  }).format(cents / 100);
  if (type === 'income') return `+${amount}`;
  if (type === 'expense') return `−${amount}`;
  return amount;
}

function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(timestamp);
}

function formatDateTime(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(timestamp);
}

function formatSignedBalance(cents: number): string {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 2,
  }).format(cents / 100);
}

export function TransactionDetailsModal({
  transaction,
  visible,
  onClose,
  onEdit,
  onDelete,
}: TransactionDetailsModalProps) {
  const { tokens, hideBalances } = useDesignSystem();
  const { showToast } = useToast();
  const accountsState = useAccountsWithBalances();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  if (!transaction) return null;

  const matchedAccount = (accountsState.data ?? []).find((account) =>
    transaction.accountId
      ? account.id === transaction.accountId
      : account.name === transaction.accountName
  );
  const showBalanceDelta =
    Boolean(matchedAccount) &&
    (transaction.type === 'income' || transaction.type === 'expense');
  const newBalanceCents = matchedAccount ? matchedAccount.balanceCents : 0;
  const previousBalanceCents =
    transaction.type === 'income'
      ? newBalanceCents - transaction.amountCents
      : newBalanceCents + transaction.amountCents;

  const typeLabel =
    transaction.type === 'income'
      ? 'Income'
      : transaction.type === 'expense'
        ? 'Expense'
        : 'Transfer';
  const typeColor =
    transaction.type === 'income'
      ? tokens.statusIncome
      : transaction.type === 'expense'
        ? tokens.statusExpense
        : tokens.accentPrimary;
  const icon: SymbolName =
    transaction.type === 'income'
      ? { ios: 'plus', android: 'add', web: 'add' }
      : transaction.type === 'expense'
        ? { ios: 'minus', android: 'remove', web: 'remove' }
        : { ios: 'arrow.left.arrow.right', android: 'swap_horiz', web: 'swap_horiz' };
  const accountDetail =
    transaction.type === 'transfer' && transaction.transferAccountName
      ? `${transaction.accountName} → ${transaction.transferAccountName}`
      : transaction.accountName;

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
      visible={visible}>
      <SafeAreaView style={[styles.safeArea, { backgroundColor: tokens.bgApp }]}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to transactions"
            onPress={onClose}
            style={styles.headerButton}>
            <SymbolView
              name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }}
              tintColor={tokens.textPrimary}
              size={20}
            />
          </Pressable>
          <Text style={[styles.headerTitle, { color: tokens.textPrimary }]}>Transaction</Text>
          <View style={styles.headerActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Edit transaction"
              onPress={onEdit}
              style={styles.headerButton}>
              <SymbolView
                name={{ ios: 'pencil', android: 'edit', web: 'edit' }}
                tintColor={tokens.accentPrimary}
                size={20}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Delete transaction"
              onPress={() => {
                setDeleteError(null);
                setConfirmDelete(true);
              }}
              style={styles.headerButton}>
              <SymbolView
                name={{ ios: 'trash', android: 'delete', web: 'delete' }}
                tintColor={tokens.statusExpense}
                size={20}
              />
            </Pressable>
          </View>
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          <View style={[styles.summaryCard, { backgroundColor: tokens.bgCard }]}>
            <View style={[styles.typeIcon, { backgroundColor: `${typeColor}28` }]}>
              <SymbolView name={icon} tintColor={typeColor} size={27} />
            </View>
            <Text style={[styles.typeLabel, { color: tokens.textPrimary }]}>{typeLabel}</Text>
            <Text style={[styles.amount, { color: typeColor }]}>
              {formatMoney(transaction.amountCents, transaction.type)}
            </Text>
            <Text numberOfLines={2} style={[styles.note, { color: tokens.textMuted }]}>
              {transaction.title}
            </Text>
          </View>

          {transaction.imageUri ? (
            <View style={[styles.photoCard, { backgroundColor: tokens.bgCard }]}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>Photo</Text>
              <Image
                accessibilityLabel="Attached transaction photo"
                resizeMode="cover"
                source={{ uri: transaction.imageUri }}
                style={styles.photo}
              />
            </View>
          ) : null}

          <View style={[styles.detailsCard, { backgroundColor: tokens.bgCard }]}>
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>Details</Text>
            <DetailRow label="Type" value={typeLabel} />
            <DetailRow
              label="Amount"
              value={formatMoney(transaction.amountCents, transaction.type)}
              valueColor={typeColor}
            />
            <DetailRow label="Purchase date" value={formatDate(transaction.timestamp)} />
            <DetailRow label="Logged at" value={formatDateTime(transaction.timestamp)} />
            <DetailRow label="Account" value={accountDetail} />
            {showBalanceDelta ? (
              <>
                <DetailRow
                  label="Current balance"
                  value={hideBalances ? '••••••' : formatSignedBalance(previousBalanceCents)}
                />
                <DetailRow
                  label="New balance"
                  value={hideBalances ? '••••••' : formatSignedBalance(newBalanceCents)}
                  valueColor={typeColor}
                />
              </>
            ) : null}
            <DetailRow label="Category" value={transaction.categoryName ?? 'No category'} last />
          </View>
        </ScrollView>
        {confirmDelete ? (
          <View style={styles.confirmOverlay}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel delete"
              onPress={() => setConfirmDelete(false)}
              style={[StyleSheet.absoluteFill, styles.confirmBackdrop]}
            />
            <View style={[styles.confirmCard, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
              <View style={[styles.confirmIcon, { backgroundColor: `${tokens.statusExpense}20` }]}>
                <SymbolView
                  name={{ ios: 'trash', android: 'delete', web: 'delete' }}
                  tintColor={tokens.statusExpense}
                  size={21}
                />
              </View>
              <Text style={[styles.confirmTitle, { color: tokens.textPrimary }]}>Delete transaction?</Text>
              <Text style={[styles.confirmMessage, { color: tokens.textMuted }]}>
                This transaction will be permanently removed from your local records.
              </Text>
              {deleteError ? (
                <Text accessibilityRole="alert" style={[styles.confirmMessage, { color: tokens.statusExpense }]}>
                  {deleteError}
                </Text>
              ) : null}
              <Pressable
                accessibilityRole="button"
                disabled={deleting}
                onPress={async () => {
                  setDeleting(true);
                  setDeleteError(null);
                  try {
                    await onDelete();
                    setConfirmDelete(false);
                    onClose();
                    showToast('Transaction deleted.');
                  } catch (error) {
                    setDeleteError(error instanceof Error ? error.message : String(error));
                    showToast('Could not delete transaction.', 'error');
                  } finally {
                    setDeleting(false);
                  }
                }}
                style={[styles.confirmDeleteButton, { backgroundColor: tokens.statusExpense, opacity: deleting ? 0.6 : 1 }]}>
                <Text style={[styles.confirmButtonText, { color: '#FFFFFF' }]}>
                  {deleting ? 'Deleting...' : 'Delete'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={deleting}
                onPress={() => setConfirmDelete(false)}
                style={[styles.confirmCancelButton, { backgroundColor: tokens.bgElevated }]}>
                <Text style={[styles.confirmButtonText, { color: tokens.textPrimary }]}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

function DetailRow({
  label,
  value,
  valueColor,
  last = false,
}: {
  label: string;
  value: string;
  valueColor?: string;
  last?: boolean;
}) {
  const { tokens } = useDesignSystem();
  return (
    <View style={[styles.detailRow, !last && { borderBottomColor: tokens.border, borderBottomWidth: StyleSheet.hairlineWidth }]}>
      <Text style={[styles.detailLabel, { color: tokens.textMuted }]}>{label.toUpperCase()}</Text>
      <Text style={[styles.detailValue, { color: valueColor ?? tokens.textPrimary }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  headerTitle: { fontSize: 18, fontWeight: '800' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  headerButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  content: { padding: 20, paddingTop: 16, paddingBottom: 36, gap: 18 },
  summaryCard: {
    minHeight: 230,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 26,
    padding: 24,
    gap: 10,
  },
  typeIcon: { width: 60, height: 60, alignItems: 'center', justifyContent: 'center', borderRadius: 30 },
  typeLabel: { fontSize: 23, fontWeight: '800' },
  amount: { fontSize: 29, fontWeight: '800' },
  note: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
  photoCard: { borderRadius: 24, padding: 18, gap: 14 },
  photo: { width: '100%', height: 300, borderRadius: 18, backgroundColor: '#0B110D' },
  detailsCard: { borderRadius: 24, paddingHorizontal: 18, paddingTop: 22, paddingBottom: 4 },
  sectionTitle: { fontSize: 18, fontWeight: '800', marginBottom: 12 },
  detailRow: { minHeight: 82, justifyContent: 'center', gap: 8, paddingVertical: 12 },
  detailLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1.1 },
  detailValue: { fontSize: 16, fontWeight: '500' },
  confirmOverlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', padding: 24 },
  confirmBackdrop: { backgroundColor: 'rgba(0,0,0,0.72)' },
  confirmCard: { width: '100%', maxWidth: 380, alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 24, padding: 22 },
  confirmIcon: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  confirmTitle: { fontSize: 18, fontWeight: '800', textAlign: 'center' },
  confirmMessage: { fontSize: 13, lineHeight: 19, textAlign: 'center' },
  confirmDeleteButton: { width: '100%', minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 15, marginTop: 4 },
  confirmCancelButton: { width: '100%', minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
  confirmButtonText: { fontSize: 14, fontWeight: '800' },
});
