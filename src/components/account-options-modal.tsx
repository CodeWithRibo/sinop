import { useState } from 'react';
import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDesignSystem } from '@/components/design-system-provider';
import { useToast } from '@/components/toast-provider';
import { getAccountIconImageUri, getAccountIconSymbol } from '@/constants/account-icons';
import { accountTemplateLogos } from '@/constants/account-template-logos';
import type { AccountSummary } from '@/db';

type AccountOptionsModalProps = {
  visible: boolean;
  account: AccountSummary | null;
  onClose: () => void;
  onEdit: () => void;
  onArchive: () => Promise<void>;
  onToggleNetWorth: () => Promise<void>;
  onDelete: () => Promise<void>;
};

export function AccountOptionsModal({
  visible,
  account,
  onClose,
  onEdit,
  onArchive,
  onToggleNetWorth,
  onDelete,
}: AccountOptionsModalProps) {
  const { tokens } = useDesignSystem();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runAction = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      setConfirmDelete(false);
      onClose();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : String(actionError));
      showToast(actionError instanceof Error ? actionError.message : 'Action could not be completed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    if (busy) return;
    setConfirmDelete(false);
    setError(null);
    onClose();
  };

  if (!account) return null;

  return (
    <Modal
      animationType="slide"
      onRequestClose={close}
      transparent
      visible={visible}
      statusBarTranslucent>
      <View style={styles.overlay}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close account options"
          onPress={close}
          style={styles.backdrop}
        />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: tokens.bgCard,
              borderColor: tokens.border,
              paddingBottom: Math.max(insets.bottom, 20),
            },
          ]}>
          <View style={[styles.handle, { backgroundColor: tokens.border }]} />
          {confirmDelete ? (
            <View style={styles.confirmContent}>
              <View style={[styles.deleteIcon, { backgroundColor: `${tokens.statusExpense}18` }]}>
                <SymbolView
                  name={{ ios: 'trash', android: 'delete', web: 'delete' }}
                  tintColor={tokens.statusExpense}
                  size={22}
                />
              </View>
              <Text style={[styles.heading, { color: tokens.textPrimary }]}>Delete {account.name}?</Text>
              <Text style={[styles.description, { color: tokens.textMuted }]}>
                This permanently deletes the account and all transactions linked to it, including transfers to or from this account. This cannot be undone.
              </Text>
              {error ? (
                <Text accessibilityRole="alert" style={[styles.error, { color: tokens.statusExpense }]}>
                  {error}
                </Text>
              ) : null}
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => void runAction(onDelete)}
                style={({ pressed }) => [
                  styles.deleteButton,
                  { backgroundColor: tokens.statusExpense, opacity: pressed || busy ? 0.75 : 1 },
                ]}>
                <Text style={[styles.deleteButtonText, { color: tokens.bgApp }]}>
                  {busy ? 'Deleting…' : 'Delete account'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => {
                  setConfirmDelete(false);
                  setError(null);
                }}
                style={[styles.cancelButton, { backgroundColor: tokens.bgElevated }]}>
                <Text style={[styles.cancelText, { color: tokens.textPrimary }]}>Go back</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <View style={styles.headingRow}>
                <View style={styles.headingCopy}>
                  <Text style={[styles.eyebrow, { color: tokens.textMuted }]}>ACCOUNT OPTIONS</Text>
                  <Text numberOfLines={1} style={[styles.heading, { color: tokens.textPrimary }]}>
                    {account.name}
                  </Text>
                </View>
                <View style={[styles.accountMark, { backgroundColor: account.bgColor }]}>
                  {getAccountIconImageUri(account.icon) ? (
                    <Image
                      source={{ uri: getAccountIconImageUri(account.icon) ?? undefined }}
                      style={styles.accountCustomIcon}
                    />
                  ) : accountTemplateLogos[account.templateId ?? ''] ? (
                    <Image
                      source={accountTemplateLogos[account.templateId ?? '']}
                      resizeMode="contain"
                      style={styles.accountCustomIcon}
                    />
                  ) : (
                    <SymbolView
                      name={getAccountIconSymbol(account.icon)}
                      tintColor={account.textColor}
                      size={19}
                    />
                  )}
                </View>
              </View>
              <View style={[styles.optionsGroup, { backgroundColor: tokens.bgElevated }]}>
                <OptionButton
                  label="Edit account"
                  detail="Change name, type, color, or opening balance"
                  icon={{ ios: 'pencil', android: 'edit', web: 'edit' }}
                  color={tokens.accentPrimary}
                  disabled={busy}
                  onPress={onEdit}
                />
                <View style={[styles.divider, { backgroundColor: tokens.border }]} />
                <OptionButton
                  label={account.excludeFromNetWorth ? 'Include in total wallet' : 'Hide from total wallet'}
                  detail={
                    account.excludeFromNetWorth
                      ? 'This balance will count toward net worth'
                      : 'Exclude this account balance from net worth'
                  }
                  icon={{ ios: 'eye.slash', android: 'visibility_off', web: 'visibility_off' }}
                  color={tokens.accentPrimary}
                  disabled={busy}
                  onPress={() => void runAction(onToggleNetWorth)}
                />
                <View style={[styles.divider, { backgroundColor: tokens.border }]} />
                <OptionButton
                  label={account.isArchived ? 'Restore account' : 'Archive account'}
                  detail={
                    account.isArchived
                      ? 'Move this account back to your active cards'
                      : 'Hide this account from your active cards'
                  }
                  icon={{ ios: 'archivebox', android: 'inventory_2', web: 'inventory_2' }}
                  color={tokens.statusWarning}
                  disabled={busy}
                  onPress={() => void runAction(onArchive)}
                />
                <View style={[styles.divider, { backgroundColor: tokens.border }]} />
                <OptionButton
                  label="Delete account"
                  detail="Permanently remove this account and its linked transactions"
                  icon={{ ios: 'trash', android: 'delete', web: 'delete' }}
                  color={tokens.statusExpense}
                  disabled={busy}
                  onPress={() => {
                    setConfirmDelete(true);
                    setError(null);
                  }}
                />
              </View>
              {error ? (
                <Text accessibilityRole="alert" style={[styles.error, { color: tokens.statusExpense }]}>
                  {error}
                </Text>
              ) : null}
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={close}
                style={[styles.cancelButton, { backgroundColor: tokens.bgElevated }]}>
                <Text style={[styles.cancelText, { color: tokens.textPrimary }]}>Cancel</Text>
              </Pressable>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

function OptionButton({
  label,
  detail,
  icon,
  color,
  disabled,
  onPress,
}: {
  label: string;
  detail: string;
  icon: ComponentProps<typeof SymbolView>['name'];
  color: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const { tokens } = useDesignSystem();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.option, { opacity: pressed || disabled ? 0.65 : 1 }]}>
      <View style={[styles.optionIcon, { backgroundColor: `${color}18` }]}>
        <SymbolView name={icon} tintColor={color} size={18} />
      </View>
      <View style={styles.optionCopy}>
        <Text style={[styles.optionLabel, { color: tokens.textPrimary }]}>{label}</Text>
        <Text style={[styles.optionDetail, { color: tokens.textMuted }]}>{detail}</Text>
      </View>
      <SymbolView
        name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
        tintColor={tokens.textMuted}
        size={14}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.52)',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 20,
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 16,
  },
  headingCopy: {
    flex: 1,
    gap: 4,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  heading: {
    fontSize: 21,
    fontWeight: '700',
  },
  accountMark: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    overflow: 'hidden',
  },
  accountCustomIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
  },
  optionsGroup: {
    borderRadius: 19,
    paddingHorizontal: 12,
  },
  option: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 9,
  },
  optionIcon: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
  },
  optionCopy: {
    flex: 1,
    gap: 3,
  },
  optionLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  optionDetail: {
    fontSize: 10,
    lineHeight: 14,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 49,
  },
  cancelButton: {
    minHeight: 48,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    marginTop: 12,
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  confirmContent: {
    alignItems: 'center',
    paddingTop: 10,
  },
  deleteIcon: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    marginBottom: 14,
  },
  description: {
    maxWidth: 320,
    marginTop: 8,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
  error: {
    alignSelf: 'stretch',
    marginTop: 12,
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
  },
  deleteButton: {
    minHeight: 48,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    marginTop: 18,
  },
  deleteButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
