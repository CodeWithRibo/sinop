import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { SymbolView } from 'expo-symbols';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppButton } from '@/components/app-button';
import { useDesignSystem } from '@/components/design-system-provider';
import { useToast } from '@/components/toast-provider';
import { getAccountIconImageUri, getAccountIconSymbol } from '@/constants/account-icons';
import { accountTemplateLogos } from '@/constants/account-template-logos';
import { setAccountReceiveQr, type AccountSummary } from '@/db';
import { deleteReceiveQrFile, persistReceiveQrImage } from '@/utils/receive-qr-storage';

export function ReceiveQrModal({
  visible,
  account,
  onClose,
}: {
  visible: boolean;
  account: AccountSummary | null;
  onClose: () => void;
}) {
  const db = useSQLiteContext();
  const { tokens } = useDesignSystem();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  if (!account) return null;

  const qrUri = account.receiveQrUri ?? null;
  const accountImageUri = getAccountIconImageUri(account.icon);
  const templateLogo = account.templateId ? accountTemplateLogos[account.templateId] : null;

  const handlePickQr = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 1,
      });
      if (result.canceled) return;
      const selected = result.assets[0];
      if (!selected?.uri) {
        throw new Error('Could not open the selected image.');
      }
      const persistedUri = await persistReceiveQrImage(account.id, selected.uri, qrUri);
      await setAccountReceiveQr(db, account.id, persistedUri);
      showToast(qrUri ? 'Receive QR updated.' : 'Receive QR saved.');
    } catch (pickerError) {
      const message = pickerError instanceof Error ? pickerError.message : String(pickerError);
      setError(message);
      showToast('Could not save QR image.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveQr = async () => {
    if (!qrUri) return;
    setBusy(true);
    setError(null);
    try {
      await setAccountReceiveQr(db, account.id, null);
      await deleteReceiveQrFile(qrUri);
      setConfirmRemove(false);
      showToast('Receive QR removed.');
    } catch (removeError) {
      const message = removeError instanceof Error ? removeError.message : String(removeError);
      setError(message);
      showToast('Could not remove QR image.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleShareQr = async () => {
    if (!qrUri) return;
    try {
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        showToast('Sharing is not available on this device.', 'error');
        return;
      }
      await Sharing.shareAsync(qrUri, {
        dialogTitle: `${account.name} Receive QR`,
      });
    } catch {
      showToast('Could not share QR image.', 'error');
    }
  };

  return (
    <Modal
      animationType="slide"
      onRequestClose={() => {
        setConfirmRemove(false);
        onClose();
      }}
      statusBarTranslucent
      transparent
      visible={visible}>
      <View style={styles.overlay}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close Receive QR"
          onPress={() => {
            setConfirmRemove(false);
            onClose();
          }}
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

          <View style={styles.headerRow}>
            <View style={styles.accountIdentity}>
              <View style={[styles.accountIcon, { backgroundColor: account.bgColor }]}>
                {accountImageUri ? (
                  <Image
                    source={{ uri: accountImageUri }}
                    style={styles.accountLogo}
                    resizeMode="contain"
                  />
                ) : templateLogo ? (
                  <Image
                    source={templateLogo}
                    style={styles.accountLogo}
                    resizeMode="contain"
                  />
                ) : (
                  <SymbolView
                    name={getAccountIconSymbol(account.icon)}
                    tintColor={account.textColor}
                    size={18}
                  />
                )}
              </View>
              <View style={styles.accountCopy}>
                <Text numberOfLines={1} style={[styles.accountName, { color: tokens.textPrimary }]}>
                  {account.name}
                </Text>
                <View style={[styles.typePill, { backgroundColor: tokens.bgElevated, borderColor: tokens.border }]}>
                  <Text style={[styles.typePillText, { color: tokens.textMuted }]}>{account.type}</Text>
                </View>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={() => {
                setConfirmRemove(false);
                onClose();
              }}
              hitSlop={8}
              style={[styles.closeButton, { backgroundColor: tokens.bgElevated }]}>
              <SymbolView
                name={{ ios: 'xmark', android: 'close', web: 'close' }}
                tintColor={tokens.textMuted}
                size={16}
              />
            </Pressable>
          </View>

          {qrUri ? (
            <View style={styles.populatedBody}>
              <View style={styles.qrFrame}>
                <Image
                  source={{ uri: qrUri }}
                  style={styles.qrImage}
                  resizeMode="contain"
                  accessibilityLabel={`${account.name} receive QR code`}
                />
              </View>
              <Text style={[styles.scanHint, { color: tokens.textMuted }]}>
                Show this code to receive transfers to {account.name}
              </Text>

              {confirmRemove ? (
                <View style={[styles.confirmStrip, { backgroundColor: tokens.bgElevated, borderColor: tokens.border }]}>
                  <Text style={[styles.confirmText, { color: tokens.textPrimary }]}>
                    Remove this QR image?
                  </Text>
                  <View style={styles.confirmActions}>
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy}
                      onPress={() => setConfirmRemove(false)}
                      style={[styles.confirmChip, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
                      <Text style={[styles.confirmChipText, { color: tokens.textMuted }]}>Cancel</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy}
                      onPress={() => void handleRemoveQr()}
                      style={[styles.confirmChip, { backgroundColor: `${tokens.statusExpense}20`, borderColor: `${tokens.statusExpense}40` }]}>
                      <Text style={[styles.confirmChipText, { color: tokens.statusExpense }]}>Remove</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <View style={styles.actionDock}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Replace QR image"
                    disabled={busy}
                    onPress={() => void handlePickQr()}
                    style={({ pressed }) => [
                      styles.dockButton,
                      {
                        backgroundColor: tokens.bgElevated,
                        borderColor: tokens.border,
                        opacity: pressed || busy ? 0.72 : 1,
                      },
                    ]}>
                    <SymbolView
                      name={{ ios: 'arrow.triangle.2.circlepath', android: 'sync', web: 'sync' }}
                      tintColor={tokens.textPrimary}
                      size={17}
                    />
                    <Text style={[styles.dockLabel, { color: tokens.textPrimary }]}>Replace</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Share QR image"
                    disabled={busy}
                    onPress={() => void handleShareQr()}
                    style={({ pressed }) => [
                      styles.dockButton,
                      {
                        backgroundColor: tokens.bgElevated,
                        borderColor: tokens.border,
                        opacity: pressed || busy ? 0.72 : 1,
                      },
                    ]}>
                    <SymbolView
                      name={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }}
                      tintColor={tokens.accentPrimary}
                      size={17}
                    />
                    <Text style={[styles.dockLabel, { color: tokens.textPrimary }]}>Share</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Remove QR image"
                    disabled={busy}
                    onPress={() => setConfirmRemove(true)}
                    style={({ pressed }) => [
                      styles.dockButton,
                      {
                        backgroundColor: `${tokens.statusExpense}16`,
                        borderColor: `${tokens.statusExpense}32`,
                        opacity: pressed || busy ? 0.72 : 1,
                      },
                    ]}>
                    <SymbolView
                      name={{ ios: 'trash', android: 'delete', web: 'delete' }}
                      tintColor={tokens.statusExpense}
                      size={17}
                    />
                    <Text style={[styles.dockLabel, { color: tokens.statusExpense }]}>Remove</Text>
                  </Pressable>
                </View>
              )}
            </View>
          ) : (
            <View style={styles.emptyBody}>
              <View
                style={[
                  styles.uploadCard,
                  {
                    backgroundColor: tokens.bgElevated,
                    borderColor: tokens.border,
                  },
                ]}>
                <View style={[styles.emptyIconCircle, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
                  <SymbolView
                    name={{ ios: 'qrcode', android: 'qr_code_2', web: 'qr_code_2' }}
                    tintColor={tokens.accentPrimary}
                    size={30}
                  />
                </View>
                <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                  Add your Receive QR
                </Text>
                <Text style={[styles.emptySubtitle, { color: tokens.textMuted }]}>
                  Upload your {account.name} / QR Ph screenshot for quick scanning
                </Text>
                <View style={styles.ctaWrap}>
                  <AppButton
                    accessibilityLabel="Upload QR image"
                    disabled={busy}
                    onPress={() => void handlePickQr()}>
                    <Text style={[styles.ctaText, { color: tokens.bgApp }]}>
                      {busy ? 'Uploading…' : 'Upload QR image'}
                    </Text>
                  </AppButton>
                </View>
              </View>
            </View>
          )}

          {error ? (
            <Text accessibilityRole="alert" style={[styles.errorText, { color: tokens.statusExpense }]}>
              {error}
            </Text>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 22,
    paddingTop: 10,
    gap: 18,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 999,
    alignSelf: 'center',
    marginBottom: 4,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  accountIdentity: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minWidth: 0,
  },
  accountIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  accountLogo: {
    width: 28,
    height: 28,
    borderRadius: 8,
  },
  accountCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
    alignItems: 'flex-start',
  },
  accountName: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  typePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  typePillText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  populatedBody: {
    alignItems: 'center',
    gap: 14,
  },
  qrFrame: {
    width: '100%',
    maxWidth: 320,
    aspectRatio: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.08)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 4,
  },
  qrImage: {
    width: '100%',
    height: '100%',
  },
  scanHint: {
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'center',
  },
  actionDock: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
    paddingTop: 2,
  },
  dockButton: {
    flex: 1,
    minHeight: 46,
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  dockLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  confirmStrip: {
    width: '100%',
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  confirmText: {
    fontSize: 13,
    fontWeight: '700',
  },
  confirmActions: {
    flexDirection: 'row',
    gap: 8,
  },
  confirmChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  confirmChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  emptyBody: {
    width: '100%',
  },
  uploadCard: {
    width: '100%',
    borderRadius: 24,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    paddingHorizontal: 22,
    paddingVertical: 30,
    alignItems: 'center',
    gap: 10,
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    maxWidth: 260,
  },
  ctaWrap: {
    width: '100%',
    marginTop: 8,
  },
  ctaText: {
    fontSize: 14,
    fontWeight: '800',
  },
  errorText: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
});
